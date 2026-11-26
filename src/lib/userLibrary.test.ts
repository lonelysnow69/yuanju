import { describe, expect, it } from 'vitest';
import { bundledCases, type PresetBrief } from './caseData';
import {
  detectAuthorUpdates,
  emptyUserLibrary,
  isBundledCaseQuestion,
  markAuthorUpdatesSeen,
  recordSearch,
  toggleFavorite,
  toggleFollow
} from './userLibrary';

describe('userLibrary', () => {
  it('excludes preset and related case questions from personal history', () => {
    expect(isBundledCaseQuestion(bundledCases[0].question, bundledCases)).toBe(true);
    expect(isBundledCaseQuestion(bundledCases[0].relatedQuestions[0].question, bundledCases)).toBe(true);

    const unchanged = recordSearch(emptyUserLibrary, bundledCases[0].question, bundledCases);
    expect(unchanged.history).toHaveLength(0);

    const recorded = recordSearch(emptyUserLibrary, '如何挑选适合夜景的镜头？', bundledCases, new Date('2026-11-26T12:00:00Z'));
    expect(recorded.history).toHaveLength(1);
    expect(recorded.history[0].question).toBe('如何挑选适合夜景的镜头？');
  });

  it('deduplicates searches and toggles answer favorites', () => {
    const first = recordSearch(emptyUserLibrary, '   如何选择夜景镜头？ ', bundledCases, new Date('2026-11-26T12:00:00Z'));
    const second = recordSearch(first, '如何选择夜景镜头?', bundledCases, new Date('2026-11-26T13:00:00Z'));
    expect(second.history).toHaveLength(1);
    expect(second.history[0].searchedAt).toBe('2026-11-26T13:00:00.000Z');

    const brief = bundledCases[0];
    const claim = brief.claims[0];
    const saved = toggleFavorite(second, brief, claim);
    expect(saved.favorites).toHaveLength(1);
    expect(toggleFavorite(saved, brief, claim).favorites).toHaveLength(0);
  });

  it('detects unseen author source versions on the next open', () => {
    const brief = bundledCases[0];
    const author = brief.sources[0].author;
    const followed = toggleFollow(emptyUserLibrary, author, '知乎', bundledCases);
    expect(detectAuthorUpdates(followed, bundledCases)).toHaveLength(0);

    const changedCases = structuredClone(bundledCases) as PresetBrief[];
    changedCases[0].sources[0].version = '新增文章 2026-11-27';
    const updates = detectAuthorUpdates(followed, changedCases);
    expect(updates).toHaveLength(1);
    expect(updates[0].author).toBe(author);

    const seen = markAuthorUpdatesSeen(followed, changedCases);
    expect(detectAuthorUpdates(seen, changedCases)).toHaveLength(0);
  });
});
