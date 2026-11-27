import { describe, expect, it } from 'vitest';
import {
  RECENT_SEARCHES_KEY,
  RecentSearchItem,
  attachRecentSearchCase,
  loadRecentSearches,
  recordRecentSearch,
  saveRecentSearches
} from './recentSearches';

describe('recent searches', () => {
  it('keeps the four newest unique questions', () => {
    let items: RecentSearchItem[] = [];
    for (let index = 1; index <= 5; index += 1) {
      items = recordRecentSearch(items, `问题 ${index}？`, null, new Date(`2026-11-27T0${index}:00:00.000Z`));
    }

    expect(items).toHaveLength(4);
    expect(items.map(item => item.question)).toEqual(['问题 5？', '问题 4？', '问题 3？', '问题 2？']);

    items = recordRecentSearch(items, '问题 3？', 'case-3');
    expect(items[0]).toMatchObject({ question: '问题 3？', caseId: 'case-3' });
    expect(items.filter(item => item.question === '问题 3？')).toHaveLength(1);
  });

  it('persists recent searches and attaches a generated case', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    };
    const recorded = recordRecentSearch([], '手机整夜充电会伤电池吗？');
    const attached = attachRecentSearchCase(recorded, recorded[0].question, 'battery-charging');
    saveRecentSearches(attached, storage);

    expect(values.has(RECENT_SEARCHES_KEY)).toBe(true);
    expect(loadRecentSearches(storage)).toEqual(attached);
  });
});
