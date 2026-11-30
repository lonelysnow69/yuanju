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
  activeNodeId?: string;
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

const recommendationRules: Array<{ pattern: RegExp; labels: string[] }> = [
  { pattern: /护理|照护|保养/u, labels: ['基础步骤', '用品选择', '日常频率', '风险信号', '特殊需求'] },
  { pattern: /方法|步骤|流程|操作/u, labels: ['准备工作', '操作顺序', '频率安排', '注意事项', '效果判断'] },
  { pattern: /场景|环境|情境/u, labels: ['典型情境', '对象差异', '环境限制', '准备事项', '应对策略'] },
  { pattern: /误区|风险|问题/u, labels: ['常见表现', '形成原因', '识别信号', '纠正策略', '专业建议'] },
  { pattern: /原理|机制/u, labels: ['作用过程', '关键变量', '影响条件', '适用边界', '验证方式'] },
  { pattern: /选择|对比|方案/u, labels: ['判断标准', '适用对象', '优缺点', '使用成本', '决策建议'] },
  { pattern: /健康|睡眠|听力/u, labels: ['生理因素', '生活习惯', '环境影响', '个体差异', '异常信号'] }
];

const defaultRecommendations = ['核心原理', '适用条件', '实践步骤', '常见问题', '延伸方向'];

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
  return recommendationRules.find(rule => rule.pattern.test(keyword.trim()))?.labels ?? defaultRecommendations;
}

function createNode(label: string, origin: KeywordNode['origin'] = 'recommended'): KeywordNode {
  return { id: createId('node'), label: label.trim(), children: [], childrenHidden: false, origin };
}

export function createKeywordTree(rootLabel: string, now = new Date().toISOString()): KeywordTree {
  const root = createNode(rootLabel, 'root');
  root.children = recommendKeywords(root.label).map(label => createNode(label, 'recommended'));
  return { id: createId('tree'), name: root.label, root, activeNodeId: root.id, createdAt: now, updatedAt: now };
}

function cleanLegacyGeneratedLabel(label: string, ancestors: string[], siblingIndex: number) {
  const original = label.trim();
  const parent = ancestors.at(-1);
  const isKnownRecommendation = parent
    ? recommendKeywords(parent).some(recommendation => normalized(recommendation) === normalized(original))
    : true;
  if (isKnownRecommendation) return original;

  let clean = original;
  ancestors.forEach(ancestor => {
    const prefix = ancestor.trim();
    while (prefix && clean.startsWith(prefix)) clean = clean.slice(prefix.length).trim();
  });
  return clean || `延伸方向 ${siblingIndex + 1}`;
}

function sanitizeStoredNode(node: KeywordNode, ancestors: string[] = [], siblingIndex = 0): KeywordNode {
  const label = ancestors.length ? cleanLegacyGeneratedLabel(node.label, ancestors, siblingIndex) : node.label.trim();
  const nextAncestors = [...ancestors, label];
  return {
    ...node,
    label,
    children: Array.isArray(node.children)
      ? node.children.map((child, index) => sanitizeStoredNode(child, nextAncestors, index))
      : []
  };
}

function updateNode(node: KeywordNode, nodeId: string, updater: (node: KeywordNode) => KeywordNode): KeywordNode {
  if (node.id === nodeId) return updater(node);
  return { ...node, children: node.children.map(child => updateNode(child, nodeId, updater)) };
}

export function addRecommendedChildren(tree: KeywordTree, nodeId: string, now = new Date().toISOString()) {
  const ancestorLabels = (findNodePath(tree.root, nodeId) || []).map(node => node.label);
  const ancestorFingerprints = new Set(ancestorLabels.map(normalized));
  const root = updateNode(tree.root, nodeId, node => {
    const existing = new Set(node.children.map(child => normalized(child.label)));
    const additions = recommendKeywords(node.label)
      .filter(label => !existing.has(normalized(label)) && !ancestorFingerprints.has(normalized(label)))
      .map(label => createNode(label, 'recommended'));
    return { ...node, children: [...node.children, ...additions] };
  });
  return { ...tree, root, updatedAt: now };
}

export function addCustomChild(tree: KeywordTree, nodeId: string, label: string, now = new Date().toISOString()) {
  const clean = label.trim();
  if (!clean) return tree;
  let addedNodeId = '';
  const root = updateNode(tree.root, nodeId, node => {
    if (node.children.some(child => normalized(child.label) === normalized(clean))) return node;
    const child = createNode(clean, 'custom');
    addedNodeId = child.id;
    return { ...node, children: [...node.children, child] };
  });
  return { ...tree, root, activeNodeId: addedNodeId || tree.activeNodeId, updatedAt: now };
}

function cloneBranchNode(source: KeywordNode, children: KeywordNode[], origin = source.origin): KeywordNode {
  return {
    id: createId('node'),
    label: source.label,
    children,
    childrenHidden: false,
    origin
  };
}

function recommendedChildrenFor(node: KeywordNode, ancestors: KeywordNode[]) {
  const ancestorFingerprints = new Set(ancestors.map(ancestor => normalized(ancestor.label)));
  const existing = new Set(node.children.map(child => normalized(child.label)));
  return recommendKeywords(node.label)
    .filter(label => !existing.has(normalized(label)) && !ancestorFingerprints.has(normalized(label)))
    .map(label => createNode(label, 'recommended'));
}

/**
 * Extends the currently active tower without creating a historical branch.
 * The child already belongs to the parent's recommendation set; selecting it
 * for the first time only marks that route as the constructed tower path.
 */
export function continueKeywordTree(
  tree: KeywordTree,
  parentId: string,
  childId: string,
  now = new Date().toISOString()
): KeywordTree | null {
  const parentPath = findNodePath(tree.root, parentId);
  const parent = parentPath?.at(-1);
  const child = parent?.children.find(node => node.id === childId);
  if (!parentPath || !child || parentPath.length >= 7) return null;

  const additions = recommendedChildrenFor(child, [...parentPath, child]);
  const root = updateNode(tree.root, child.id, node => ({
    ...node,
    children: [...node.children, ...additions],
    childrenHidden: false
  }));
  return { ...tree, root, activeNodeId: child.id, updatedAt: now };
}

export function continueKeywordTreeWithCustomChild(
  tree: KeywordTree,
  parentId: string,
  label: string,
  now = new Date().toISOString()
): KeywordTree | null {
  const clean = label.trim();
  const parentPath = findNodePath(tree.root, parentId);
  const parent = parentPath?.at(-1);
  if (!clean || !parentPath || !parent || parentPath.length >= 7) return null;

  const existing = parent.children.find(child => normalized(child.label) === normalized(clean));
  if (existing) return continueKeywordTree(tree, parentId, existing.id, now);

  const child = createNode(clean, 'custom');
  const temporaryTree = {
    ...tree,
    root: updateNode(tree.root, parentId, node => ({ ...node, children: [...node.children, child] }))
  };
  return continueKeywordTree(temporaryTree, parentId, child.id, now);
}

/**
 * Creates an independent tower for one chosen branch. The source tower is not
 * mutated, so it can immediately move into the historical tower field.
 */
export function forkKeywordTree(
  tree: KeywordTree,
  parentId: string,
  childId: string,
  now = new Date().toISOString()
): KeywordTree | null {
  const parentPath = findNodePath(tree.root, parentId);
  const parent = parentPath?.at(-1);
  const child = parent?.children.find(node => node.id === childId);
  if (!parentPath || !child || parentPath.length >= 7) return null;

  const leaf = cloneBranchNode(child, recommendKeywords(child.label)
    .filter(label => normalized(label) !== normalized(child.label))
    .map(label => createNode(label, 'recommended')));
  let branch = leaf;
  for (let index = parentPath.length - 1; index >= 0; index -= 1) {
    const sourceParent = parentPath[index];
    const selectedChildId = index === parentPath.length - 1 ? child.id : parentPath[index + 1].id;
    const siblings = sourceParent.children.map(sourceChild => sourceChild.id === selectedChildId
      ? branch
      : cloneBranchNode(sourceChild, [], sourceChild.origin));
    if (!sourceParent.children.some(sourceChild => sourceChild.id === selectedChildId)) siblings.push(branch);
    branch = cloneBranchNode(sourceParent, siblings, index === 0 ? 'root' : sourceParent.origin);
  }

  return {
    id: createId('tree'),
    name: `${tree.root.label}·${child.label}`,
    root: branch,
    activeNodeId: leaf.id,
    createdAt: now,
    updatedAt: now
  };
}

export function forkKeywordTreeWithCustomChild(
  tree: KeywordTree,
  parentId: string,
  label: string,
  now = new Date().toISOString()
): KeywordTree | null {
  const clean = label.trim();
  const parentPath = findNodePath(tree.root, parentId);
  if (!clean || !parentPath || parentPath.length >= 7) return null;
  const temporaryChild = createNode(clean, 'custom');
  const temporaryTree = {
    ...tree,
    root: updateNode(tree.root, parentId, node => ({ ...node, children: [...node.children, temporaryChild] }))
  };
  return forkKeywordTree(temporaryTree, parentId, temporaryChild.id, now);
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
    return Array.isArray(parsed)
      ? parsed
        .filter((tree): tree is KeywordTree => Boolean(tree?.root?.label))
        .map(tree => ({ ...tree, root: sanitizeStoredNode(tree.root), name: String(tree.name || tree.root.label).trim() }))
      : [];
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
  const leafTerms = terms.at(-1) || [];
  const posts = cases.flatMap(caseItem => caseItem.sources.map(source => {
    const searchable = normalized([
      source.title,
      source.author,
      caseItem.title,
      caseItem.question,
      caseItem.category,
      ...caseItem.claims.map(claim => claim.title)
    ].join(' '));
    const leafPartialMatches = leafTerms.slice(1).filter(term => searchable.includes(term)).length;
    const leafScore = leafTerms[0] && searchable.includes(leafTerms[0])
      ? 18
      : leafPartialMatches >= 2 ? leafPartialMatches * 4 : 0;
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
      score: leafScore > 0 ? score + leafScore : 0
    };
  }));

  const deduped = Array.from(new Map(posts.map(post => [post.url, post])).values());
  return deduped
    .filter(post => post.score > 0)
    .sort((left, right) => right.score - left.score || Number(right.provider === '知乎') - Number(left.provider === '知乎'));
}
