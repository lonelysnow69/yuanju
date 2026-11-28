import type { PresetBrief } from './caseData';

export const KEYWORD_TREES_KEY = 'qian-ti-keyword-trees-v1';
export const KEYWORD_VISITED_NODES_KEY = 'qian-ti-keyword-visited-nodes-v1';

export type KeywordNode = {
  id: string;
  label: string;
  children: KeywordNode[];
  childrenHidden?: boolean;
  origin?: 'root' | 'recommended' | 'custom';
};

export type KeywordTree = {
  id: string;
  name: string;
  root: KeywordNode;
  createdAt: string;
  updatedAt: string;
};

export type KeywordPost = {
  id: string;
  title: string;
  url: string;
  author: string;
  provider: string;
  caseTitle: string;
  score: number;
};

export type ZhihuKeywordSource = {
  contentId?: string;
  title?: string;
  url?: string;
  authorName?: string;
  contentType?: string;
  headline?: string;
  rankingScore?: number | null;
};

const recommendationMap: Record<string, string[]> = {
  '旅行摄影': ['旅行镜头', '城市漫步', '徒步负重', '风光构图', '轻量器材'],
  '旅行镜头': ['焦段覆盖', '镜头重量', '画质取舍', '单镜方案', '远摄需求'],
  '城市漫步': ['街头摄影', '便携器材', '夜景拍摄', '路线规划', '人文纪实'],
  '徒步负重': ['器材重量', '背负系统', '体力分配', '天气防护', '补给计划'],
  '摄影': ['镜头选择', '构图方法', '光线控制', '后期处理', '摄影器材'],
  '手机充电': ['充电上限', '电池温度', '快充影响', '循环寿命', '优化充电'],
  '电池': ['充电习惯', '温度管理', '电池健康', '快充协议', '循环次数'],
  '咖啡': ['咖啡因', '睡眠质量', '摄入时间', '饮用剂量', '个体差异'],
  '咖啡与睡眠': ['咖啡因半衰期', '睡前摄入', '敏感度', '睡眠节律', '剂量控制'],
  '耳机': ['主动降噪', '听力保护', '安全音量', '佩戴时长', '耳道健康'],
  '降噪耳机': ['环境噪声', '播放音量', '听力风险', '降噪原理', '佩戴体验']
};

function createId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, '').toLowerCase();
}

function keywordFragments(value: string) {
  const term = normalized(value);
  if (term.length <= 2) return [term];
  const fragments = [term];
  for (let index = 0; index < term.length - 1; index += 1) fragments.push(term.slice(index, index + 2));
  return Array.from(new Set(fragments));
}

export function recommendKeywords(keyword: string) {
  const exact = recommendationMap[keyword.trim()];
  if (exact) return exact;
  const matched = Object.entries(recommendationMap).find(([key]) => normalized(keyword).includes(normalized(key)) || normalized(key).includes(normalized(keyword)));
  if (matched) return matched[1];
  const root = keyword.trim();
  return [`${root}原理`, `${root}场景`, `${root}方法`, `${root}误区`, `${root}进阶`];
}

function createNode(label: string, origin: KeywordNode['origin'] = 'recommended'): KeywordNode {
  return { id: createId('node'), label: label.trim(), children: [], childrenHidden: false, origin };
}

export function createKeywordTree(rootLabel: string, now = new Date().toISOString()): KeywordTree {
  const root = createNode(rootLabel, 'root');
  root.children = recommendKeywords(root.label).map(label => createNode(label, 'recommended'));
  return { id: createId('tree'), name: root.label, root, createdAt: now, updatedAt: now };
}

function updateNode(node: KeywordNode, nodeId: string, updater: (node: KeywordNode) => KeywordNode): KeywordNode {
  if (node.id === nodeId) return updater(node);
  return { ...node, children: node.children.map(child => updateNode(child, nodeId, updater)) };
}

export function addRecommendedChildren(tree: KeywordTree, nodeId: string, now = new Date().toISOString()) {
  const root = updateNode(tree.root, nodeId, node => {
    const existing = new Set(node.children.map(child => normalized(child.label)));
    const additions = recommendKeywords(node.label).filter(label => !existing.has(normalized(label))).map(label => createNode(label, 'recommended'));
    return { ...node, children: [...node.children, ...additions] };
  });
  return { ...tree, root, updatedAt: now };
}

export function addCustomChild(tree: KeywordTree, nodeId: string, label: string, now = new Date().toISOString()) {
  const clean = label.trim();
  if (!clean) return tree;
  const root = updateNode(tree.root, nodeId, node => {
    if (node.children.some(child => normalized(child.label) === normalized(clean))) return node;
    return { ...node, children: [...node.children, createNode(clean, 'custom')] };
  });
  return { ...tree, root, updatedAt: now };
}

export function setSubtreeVisibility(tree: KeywordTree, nodeId: string, visible: boolean, now = new Date().toISOString()) {
  const root = updateNode(tree.root, nodeId, node => {
    if (node.children.length === 0) return node;
    return { ...node, childrenHidden: !visible };
  });
  return { ...tree, root, updatedAt: now };
}

export function deleteSubtree(tree: KeywordTree, nodeId: string, now = new Date().toISOString()) {
  const root = updateNode(tree.root, nodeId, node => ({
    ...node,
    children: [],
    childrenHidden: false
  }));
  return { ...tree, root, updatedAt: now };
}

export function visibleKeywordLevels(root: KeywordNode) {
  const levels: KeywordNode[][] = [];
  const visit = (node: KeywordNode, depth: number) => {
    (levels[depth] ??= []).push(node);
    if (!node.childrenHidden) node.children.forEach(child => visit(child, depth + 1));
  };
  visit(root, 0);
  return levels;
}

export function keywordLevelFontSizes(root: KeywordNode, availableWidth: number) {
  const levels = visibleKeywordLevels(root);
  const rootFontSize = 16;
  const horizontalGap = 12;
  const sizes: number[] = [];

  levels.forEach((nodes, depth) => {
    if (depth === 0) {
      sizes.push(rootFontSize);
      return;
    }
    const naturalSize = rootFontSize - depth * 1.5;
    const widthPerNode = Math.max(48, (availableWidth - horizontalGap * Math.max(0, nodes.length - 1)) / Math.max(1, nodes.length));
    const fittedSize = (widthPerNode - 18) / 5.2;
    const parentLimit = (sizes[depth - 1] ?? rootFontSize) * .9;
    const minimumSize = Math.max(6, 8 - depth * .75);
    const preferredSize = Math.max(minimumSize, Math.min(naturalSize, fittedSize));
    sizes.push(Math.round(Math.min(preferredSize, parentLimit) * 10) / 10);
  });
  return sizes;
}

export function keywordTreeFitScale(contentWidth: number, contentHeight: number, frameWidth: number, frameHeight: number) {
  if (contentWidth <= 0 || contentHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) return 1;
  return Math.min(1, Math.round(Math.min(frameWidth / contentWidth, frameHeight / contentHeight) * 1000) / 1000);
}

export function zoomKeywordTreeAtPoint(offset: { x: number; y: number }, currentScale: number, nextScale: number, pointer: { x: number; y: number }) {
  if (currentScale <= 0 || nextScale <= 0) return offset;
  const ratio = nextScale / currentScale;
  return {
    x: pointer.x - (pointer.x - offset.x) * ratio,
    y: pointer.y - (pointer.y - offset.y) * ratio
  };
}

export function renameKeywordTree(tree: KeywordTree, name: string, now = new Date().toISOString()) {
  const clean = name.trim();
  return clean ? { ...tree, name: clean, updatedAt: now } : tree;
}

export function findNodePath(root: KeywordNode, nodeId: string): KeywordNode[] | null {
  if (root.id === nodeId) return [root];
  for (const child of root.children) {
    const path = findNodePath(child, nodeId);
    if (path) return [root, ...path];
  }
  return null;
}

export function loadKeywordTrees(): KeywordTree[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEYWORD_TREES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveKeywordTrees(trees: KeywordTree[]) {
  window.localStorage.setItem(KEYWORD_TREES_KEY, JSON.stringify(trees));
}

export function loadVisitedKeywordNodeIds() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEYWORD_VISITED_NODES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string' && value.length > 0) : [];
  } catch {
    return [];
  }
}

export function saveVisitedKeywordNodeIds(nodeIds: Iterable<string>) {
  window.localStorage.setItem(KEYWORD_VISITED_NODES_KEY, JSON.stringify(Array.from(new Set(nodeIds))));
}

export function keywordPathQuery(path: KeywordNode[]) {
  const labels = path.map(node => node.label.trim()).filter(Boolean);
  return Array.from(new Set(labels.map(label => normalized(label))))
    .map(fingerprint => labels.find(label => normalized(label) === fingerprint) || '')
    .filter(Boolean)
    .join(' ');
}

export function keywordPostsFromZhihuSources(sources: ZhihuKeywordSource[]): KeywordPost[] {
  return sources.flatMap((source, index) => {
    const title = source.title?.trim();
    const url = source.url?.trim();
    if (!title || !url) return [];
    return [{
      id: source.contentId || `zhihu-keyword-${index}`,
      title,
      url,
      author: source.authorName?.trim() || '知乎用户',
      provider: '知乎',
      caseTitle: source.contentType?.trim() || source.headline?.trim() || '路径检索',
      score: Number.isFinite(source.rankingScore) ? Number(source.rankingScore) : 0
    }];
  });
}

export function relatedPostsForPath(path: KeywordNode[], cases: PresetBrief[]): KeywordPost[] {
  const terms = path.map(node => keywordFragments(node.label)).filter(fragments => fragments.length > 0);
  const posts = cases.flatMap(caseItem => caseItem.sources.map(source => {
    const searchable = normalized([
      source.title,
      source.author,
      caseItem.title,
      caseItem.question,
      caseItem.category,
      ...caseItem.claims.map(claim => claim.title)
    ].join(' '));
    const score = terms.reduce((total, fragments, index) => {
      const [fullTerm, ...partialTerms] = fragments;
      if (searchable.includes(fullTerm)) return total + 10 + index * 3;
      const partialMatches = partialTerms.filter(term => searchable.includes(term)).length;
      return total + partialMatches * (3 + index);
    }, 0);
    return {
      id: source.id,
      title: source.title,
      url: source.url,
      author: source.author,
      provider: source.provider,
      caseTitle: caseItem.shortTitle,
      score
    };
  }));

  const deduped = Array.from(new Map(posts.map(post => [post.url, post])).values());
  return deduped
    .filter(post => post.score > 0)
    .sort((left, right) => right.score - left.score || Number(right.provider === '知乎') - Number(left.provider === '知乎'));
}
