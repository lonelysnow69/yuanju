import { normalizeQuestion } from './userLibrary';

export const RECENT_SEARCHES_KEY = 'qian-ti:recent-searches:v1';

export type RecentSearchItem = {
  id: string;
  question: string;
  searchedAt: string;
  caseId: string | null;
};

export function recentSearchId(question: string) {
  return `recent:${normalizeQuestion(question)}`;
}

export function recordRecentSearch(
  items: RecentSearchItem[],
  question: string,
  caseId: string | null = null,
  now = new Date()
) {
  const trimmed = question.trim();
  if (!trimmed) return items;
  const id = recentSearchId(trimmed);
  return [
    { id, question: trimmed, searchedAt: now.toISOString(), caseId },
    ...items.filter(item => item.id !== id)
  ].slice(0, 4);
}

export function attachRecentSearchCase(items: RecentSearchItem[], question: string, caseId: string) {
  const id = recentSearchId(question);
  return items.map(item => item.id === id ? { ...item, caseId } : item);
}

export function loadRecentSearches(storage: Pick<Storage, 'getItem'> = window.localStorage): RecentSearchItem[] {
  try {
    const raw = storage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is RecentSearchItem => Boolean(
      item
      && typeof item.id === 'string'
      && typeof item.question === 'string'
      && typeof item.searchedAt === 'string'
      && (typeof item.caseId === 'string' || item.caseId === null)
    )).slice(0, 4);
  } catch {
    return [];
  }
}

export function saveRecentSearches(items: RecentSearchItem[], storage: Pick<Storage, 'setItem'> = window.localStorage) {
  storage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, 4)));
}
