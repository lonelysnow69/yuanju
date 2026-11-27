import { beforeEach, describe, expect, it } from 'vitest';
import { bundledCases } from './caseData';
import {
  KEYWORD_TREES_KEY,
  addCustomChild,
  addRecommendedChildren,
  createKeywordTree,
  findNodePath,
  loadKeywordTrees,
  relatedPostsForPath,
  saveKeywordTrees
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
  });

  it('persists trees and ranks posts using the full ancestor path', () => {
    const tree = createKeywordTree('旅行摄影');
    saveKeywordTrees([tree]);
    expect(loadKeywordTrees()[0].name).toBe('旅行摄影');
    expect(window.localStorage.getItem(KEYWORD_TREES_KEY)).toBeTruthy();

    const path = findNodePath(tree.root, tree.root.children[0].id) || [];
    const posts = relatedPostsForPath(path, bundledCases);
    const uniqueSourceCount = new Set(bundledCases.flatMap(item => item.sources.map(source => source.url))).size;
    expect(posts).toHaveLength(uniqueSourceCount);
    expect(posts.length).toBeGreaterThan(5);
    expect(posts[0].url).toMatch(/^https:\/\//);
  });
});
