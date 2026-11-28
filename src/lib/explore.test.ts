import { describe, expect, it } from 'vitest';
import { ExploreItem, summarizeExploreIntents } from './explore';

function item(rank: number, question: string): ExploreItem {
  return { rank, id: `item-${rank}`, question, categoryId: 'daily', categoryLabel: '日常生活' };
}

describe('explore question intents', () => {
  it('summarizes how people phrase questions without duplicating the category board', () => {
    const summary = summarizeExploreIntents([
      item(1, '为什么睡了很久还是很累？'),
      item(2, '应该如何提高睡眠质量？'),
      item(3, '充到 80% 和 100% 该选哪个？'),
      item(4, '整夜充电真的会伤电池吗？')
    ]);

    expect(summary).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'reason', count: 1 }),
      expect.objectContaining({ id: 'method', count: 1 }),
      expect.objectContaining({ id: 'choice', count: 1 }),
      expect.objectContaining({ id: 'judgement', count: 1 })
    ]));
  });
});
