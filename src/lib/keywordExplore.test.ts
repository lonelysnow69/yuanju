import { beforeEach, describe, expect, it } from 'vitest';
import { bundledCases } from './caseData';
import {
  type KeywordNode,
  KEYWORD_TREES_KEY,
  KEYWORD_VISITED_NODES_KEY,
  addCustomChild,
  addRecommendedChildren,
  continueKeywordTree,
  continueKeywordTreeWithCustomChild,
  createKeywordTree,
  deleteSubtree,
  findNodePath,
  forkKeywordTree,
  forkKeywordTreeWithCustomChild,
  keywordLevelFontSizes,
  keywordPathQuery,
  keywordPostsFromZhihuSources,
  keywordTreeFitScale,
  loadKeywordTrees,
  loadVisitedKeywordNodeIds,
  recommendKeywords,
  relatedPostsForPath,
  saveKeywordTrees,
  saveVisitedKeywordNodeIds,
  setSubtreeVisibility,
  visibleKeywordLevels,
  zoomKeywordTreeAtPoint
} from './keywordExplore';

describe('keyword exploration trees', () => {
  beforeEach(() => window.localStorage.clear());

  it('creates five recommendations and supports deeper custom branches', () => {
    const tree = createKeywordTree('旅行摄影');
    expect(tree.root.children).toHaveLength(5);

    const child = tree.root.children[0];
    const expanded = addRecommendedChildren(tree, child.id);
    expect(findNodePath(expanded.root, child.id)?.at(-1)?.children).toHaveLength(5);

    const customized = addCustomChild(expanded, child.id, '雨天拍摄');
    const path = findNodePath(customized.root, child.id);
    expect(path?.at(-1)?.children.some(node => node.label === '雨天拍摄')).toBe(true);
    expect(findNodePath(customized.root, customized.activeNodeId || '')?.at(-1)?.label).toBe('雨天拍摄');
  });

  it('generates semantic child terms without repeating the parent label', () => {
    const tree = createKeywordTree('护理');
    expect(tree.root.children.map(node => node.label)).toEqual(['基础步骤', '用品选择', '日常频率', '风险信号', '特殊需求']);
    expect(recommendKeywords('护理方法')).toEqual(['基础步骤', '用品选择', '日常频率', '风险信号', '特殊需求']);

    const steps = tree.root.children[0];
    const expanded = addRecommendedChildren(tree, steps.id);
    const path = findNodePath(expanded.root, steps.id) || [];
    const descendants = path.at(-1)?.children || [];
    expect(descendants).toHaveLength(5);
    expect(descendants.every(node => !node.label.includes('护理') && !node.label.includes('基础步骤'))).toBe(true);
  });

  it('cleans mechanically prefixed labels from previously saved trees', () => {
    const stored = createKeywordTree('护理');
    stored.root.children = [{
      id: 'legacy-method',
      label: '护理方法',
      origin: 'recommended',
      childrenHidden: false,
      children: [{
        id: 'legacy-scene',
        label: '护理方法场景',
        origin: 'recommended',
        childrenHidden: false,
        children: [{ id: 'legacy-risk', label: '护理方法场景误区', origin: 'recommended', childrenHidden: false, children: [] }]
      }]
    }];
    window.localStorage.setItem(KEYWORD_TREES_KEY, JSON.stringify([stored]));

    const restored = loadKeywordTrees()[0];
    expect(restored.root.children[0].label).toBe('方法');
    expect(restored.root.children[0].children[0].label).toBe('场景');
    expect(restored.root.children[0].children[0].children[0].label).toBe('误区');
  });

  it('ignores malformed saved trees while restoring valid keyword trees', () => {
    const stored = createKeywordTree('护理');
    window.localStorage.setItem(KEYWORD_TREES_KEY, JSON.stringify([null, { name: '损坏数据' }, stored]));

    expect(loadKeywordTrees()).toEqual([expect.objectContaining({ name: '护理' })]);
  });

  it('persists trees and finds posts using the full ancestor path', () => {
    const tree = createKeywordTree('旅行摄影');
    saveKeywordTrees([tree]);
    expect(loadKeywordTrees()[0].name).toBe('旅行摄影');
    expect(window.localStorage.getItem(KEYWORD_TREES_KEY)).toBeTruthy();

    const path = findNodePath(tree.root, tree.root.children[0].id) || [];
    const posts = relatedPostsForPath(path, bundledCases);
    expect(keywordPathQuery(path)).toBe('旅行摄影 旅行镜头');
    expect(posts.length).toBeGreaterThan(0);
    expect(posts.every(post => post.score > 0)).toBe(true);
    expect(posts[0].url).toMatch(/^https:\/\//);
  });

  it('forks a chosen child into a new independent tower capped at seven levels', () => {
    const source = createKeywordTree('旅行摄影', '2026-11-30T00:00:00.000Z');
    const child = source.root.children[0];
    const branch = forkKeywordTree(source, source.root.id, child.id, '2026-11-30T00:01:00.000Z');

    expect(branch?.id).not.toBe(source.id);
    expect(branch?.name).toBe('旅行摄影·旅行镜头');
    expect(findNodePath(branch!.root, branch!.activeNodeId || '')?.map(node => node.label)).toEqual(['旅行摄影', '旅行镜头']);
    expect(branch?.root.children.map(node => node.label)).toEqual(source.root.children.map(node => node.label));
    expect(source.root.children).toHaveLength(5);

    let deep = branch!;
    for (let level = 2; level < 7; level += 1) {
      const active = findNodePath(deep.root, deep.activeNodeId || '')?.at(-1);
      deep = forkKeywordTreeWithCustomChild(deep, active!.id, `第${level + 1}层`, `2026-11-30T00:0${level}:00.000Z`)!;
    }
    const deepest = findNodePath(deep.root, deep.activeNodeId || '') || [];
    expect(deepest).toHaveLength(7);
    expect(forkKeywordTreeWithCustomChild(deep, deepest.at(-1)!.id, '第八层')).toBeNull();
  });

  it('extends the same tower until an already constructed level is changed', () => {
    const source = createKeywordTree('旅行摄影', '2026-11-30T00:00:00.000Z');
    const firstChoice = source.root.children[0];
    const continued = continueKeywordTree(source, source.root.id, firstChoice.id, '2026-11-30T00:01:00.000Z');

    expect(continued?.id).toBe(source.id);
    expect(continued?.name).toBe('旅行摄影');
    expect(findNodePath(continued!.root, continued!.activeNodeId || '')?.map(node => node.label)).toEqual(['旅行摄影', '旅行镜头']);
    expect(findNodePath(continued!.root, firstChoice.id)?.at(-1)?.children.length).toBeGreaterThan(0);

    const customContinued = continueKeywordTreeWithCustomChild(continued!, firstChoice.id, '轻便优先', '2026-11-30T00:02:00.000Z');
    expect(customContinued?.id).toBe(source.id);
    expect(findNodePath(customContinued!.root, customContinued!.activeNodeId || '')?.map(node => node.label)).toEqual(['旅行摄影', '旅行镜头', '轻便优先']);

    const alternative = continued!.root.children[1];
    const branch = forkKeywordTree(continued!, continued!.root.id, alternative.id, '2026-11-30T00:03:00.000Z');
    expect(branch?.id).not.toBe(continued?.id);
    expect(findNodePath(branch!.root, branch!.activeNodeId || '')?.map(node => node.label)).toEqual(['旅行摄影', alternative.label]);
    expect(findNodePath(continued!.root, continued!.activeNodeId || '')?.map(node => node.label)).toEqual(['旅行摄影', '旅行镜头']);
  });

  it('does not fill a tower chamber with posts that only match an ancestor', () => {
    const tree = createKeywordTree('旅行摄影');
    const unrelatedLeaf: KeywordNode = { id: 'unrelated', label: '护理风险信号', origin: 'custom', children: [] };
    expect(relatedPostsForPath([tree.root, unrelatedLeaf], bundledCases)).toEqual([]);
  });

  it('persists which generated nodes have already been used', () => {
    const tree = createKeywordTree('旅行摄影');
    const usedIds = [tree.root.id, tree.root.children[0].id];

    saveVisitedKeywordNodeIds(usedIds);

    expect(loadVisitedKeywordNodeIds()).toEqual(usedIds);
    expect(window.localStorage.getItem(KEYWORD_VISITED_NODES_KEY)).toBeTruthy();
  });

  it('maps valid Zhihu path-search results and drops malformed sources', () => {
    const posts = keywordPostsFromZhihuSources([
      { contentId: '42', title: '旅行镜头怎么选', url: 'https://www.zhihu.com/question/42', authorName: '答主甲', contentType: '回答', rankingScore: 98 },
      { contentId: 'invalid', title: '', url: 'https://www.zhihu.com/question/invalid' }
    ]);

    expect(posts).toEqual([expect.objectContaining({
      id: '42',
      title: '旅行镜头怎么选',
      author: '答主甲',
      provider: '知乎',
      caseTitle: '回答',
      score: 98
    })]);
  });

  it('keeps sibling branches while independently hiding and showing subtrees', () => {
    const tree = createKeywordTree('旅行摄影');
    const first = tree.root.children[0];
    const second = tree.root.children[1];
    const expandedFirst = addRecommendedChildren(tree, first.id);
    const expandedBoth = addRecommendedChildren(expandedFirst, second.id);

    expect(findNodePath(expandedBoth.root, first.id)?.at(-1)?.children).toHaveLength(5);
    expect(findNodePath(expandedBoth.root, second.id)?.at(-1)?.children).toHaveLength(5);

    const hiddenFirst = setSubtreeVisibility(expandedBoth, first.id, false);
    expect(visibleKeywordLevels(hiddenFirst.root)[2]).toHaveLength(5);
    expect(findNodePath(hiddenFirst.root, first.id)?.at(-1)?.childrenHidden).toBe(true);

    const shownAgain = setSubtreeVisibility(hiddenFirst, first.id, true);
    expect(visibleKeywordLevels(shownAgain.root)[2]).toHaveLength(10);
    expect(findNodePath(shownAgain.root, first.id)?.at(-1)?.childrenHidden).toBe(false);
  });

  it('deletes every descendant while preserving the selected node for regeneration', () => {
    const tree = createKeywordTree('旅行摄影');
    const target = tree.root.children[0];
    const expanded = addRecommendedChildren(tree, target.id);
    expect(findNodePath(expanded.root, target.id)?.at(-1)?.children).toHaveLength(5);

    const deleted = deleteSubtree(expanded, target.id, '2026-11-28T06:00:00.000Z');
    const preserved = findNodePath(deleted.root, target.id)?.at(-1);
    expect(preserved?.label).toBe(target.label);
    expect(preserved?.children).toHaveLength(0);
    expect(preserved?.childrenHidden).toBe(false);
    expect(deleted.updatedAt).toBe('2026-11-28T06:00:00.000Z');

    const regenerated = addRecommendedChildren(deleted, target.id);
    expect(findNodePath(regenerated.root, target.id)?.at(-1)?.children).toHaveLength(5);
  });

  it('shrinks only crowded levels and keeps every child level smaller than its parent', () => {
    const tree = createKeywordTree('旅行摄影');
    const expandedFirst = addRecommendedChildren(tree, tree.root.children[0].id);
    const expanded = addRecommendedChildren(expandedFirst, tree.root.children[1].id);
    const crowded = keywordLevelFontSizes(expanded.root, 720);
    const roomy = keywordLevelFontSizes(setSubtreeVisibility(expanded, tree.root.children[0].id, false).root, 720);

    expect(crowded[0]).toBe(16);
    expect(crowded[1]).toBeLessThan(crowded[0]);
    expect(crowded[2]).toBeLessThan(crowded[1]);
    expect(roomy[2]).toBeGreaterThan(crowded[2]);
    expect(roomy[0]).toBe(crowded[0]);
  });

  it('fits the entire rendered tree inside its viewport without enlarging it', () => {
    expect(keywordTreeFitScale(1600, 1200, 800, 600)).toBe(.5);
    expect(keywordTreeFitScale(600, 400, 900, 700)).toBe(1);
    expect(keywordTreeFitScale(1000, 400, 750, 500)).toBe(.75);
  });

  it('keeps the content under the pointer fixed while zooming', () => {
    const next = zoomKeywordTreeAtPoint({ x: 100, y: 50 }, .5, 1, { x: 200, y: 100 });
    expect(next).toEqual({ x: 0, y: 0 });
    expect(next.x + 200 * 1).toBe(200);
    expect(next.y + 100 * 1).toBe(100);
  });
});
