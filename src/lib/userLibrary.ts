import type { BriefClaim, PresetBrief } from './caseData';

export const USER_LIBRARY_KEY = 'qian-ti:user-library:v1';

export type SearchHistoryItem = {
  id: string;
  question: string;
  searchedAt: string;
};

export type FavoriteItem = {
  id: string;
  caseId: string;
  claimId: string;
  question: string;
  title: string;
  author: string;
  status: BriefClaim['status'];
  savedAt: string;
};

export type KnownSource = {
  id: string;
  title: string;
  version: string;
};

export type FollowedAuthor = {
  id: string;
  author: string;
  provider: string;
  followedAt: string;
  knownSources: KnownSource[];
};

export type UserLibrary = {
  history: SearchHistoryItem[];
  favorites: FavoriteItem[];
  follows: FollowedAuthor[];
};

export type AuthorUpdate = {
  authorId: string;
  author: string;
  sources: KnownSource[];
};

export const emptyUserLibrary: UserLibrary = { history: [], favorites: [], follows: [] };

export function normalizeQuestion(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[？?。！!，“”'\"、：:；;（）()\s]/g, '');
}

export function isBundledCaseQuestion(question: string, cases: PresetBrief[]) {
  const fingerprint = normalizeQuestion(question);
  return cases.some(item => [item.question, item.title, ...item.relatedQuestions.map(entry => entry.question)]
    .some(candidate => normalizeQuestion(candidate) === fingerprint));
}

export function recordSearch(library: UserLibrary, question: string, cases: PresetBrief[], now = new Date()) {
  const trimmed = question.trim();
  if (!trimmed || isBundledCaseQuestion(trimmed, cases)) return library;
  const fingerprint = normalizeQuestion(trimmed);
  const history = library.history.filter(item => normalizeQuestion(item.question) !== fingerprint);
  return {
    ...library,
    history: [{ id: `search:${fingerprint}`, question: trimmed, searchedAt: now.toISOString() }, ...history].slice(0, 30)
  };
}

export function toggleFavorite(library: UserLibrary, brief: PresetBrief, claim: BriefClaim, now = new Date()) {
  const id = `favorite:${brief.id}:${claim.id}`;
  const exists = library.favorites.some(item => item.id === id);
  if (exists) return { ...library, favorites: library.favorites.filter(item => item.id !== id) };
  const favorite: FavoriteItem = {
    id,
    caseId: brief.id,
    claimId: claim.id,
    question: brief.question,
    title: claim.title,
    author: claim.author,
    status: claim.status,
    savedAt: now.toISOString()
  };
  return { ...library, favorites: [favorite, ...library.favorites] };
}

export function sourcesForAuthor(author: string, cases: PresetBrief[]): KnownSource[] {
  const seen = new Set<string>();
  return cases.flatMap(item => item.sources)
    .filter(source => source.author === author && !seen.has(source.id) && seen.add(source.id))
    .map(source => ({ id: source.id, title: source.title, version: source.version }));
}

export function toggleFollow(library: UserLibrary, author: string, provider: string, cases: PresetBrief[], now = new Date()) {
  const id = `author:${provider}:${author}`;
  const exists = library.follows.some(item => item.id === id);
  if (exists) return { ...library, follows: library.follows.filter(item => item.id !== id) };
  const follow: FollowedAuthor = {
    id,
    author,
    provider,
    followedAt: now.toISOString(),
    knownSources: sourcesForAuthor(author, cases)
  };
  return { ...library, follows: [follow, ...library.follows] };
}

export function detectAuthorUpdates(library: UserLibrary, cases: PresetBrief[]): AuthorUpdate[] {
  return library.follows.flatMap(follow => {
    const current = sourcesForAuthor(follow.author, cases);
    const known = new Map(follow.knownSources.map(source => [source.id, source.version]));
    const changed = current.filter(source => !known.has(source.id) || known.get(source.id) !== source.version);
    return changed.length ? [{ authorId: follow.id, author: follow.author, sources: changed }] : [];
  });
}

export function markAuthorUpdatesSeen(library: UserLibrary, cases: PresetBrief[]) {
  return {
    ...library,
    follows: library.follows.map(follow => ({
      ...follow,
      knownSources: sourcesForAuthor(follow.author, cases)
    }))
  };
}

export function loadUserLibrary(storage: Pick<Storage, 'getItem'> = window.localStorage): UserLibrary {
  try {
    const raw = storage.getItem(USER_LIBRARY_KEY);
    if (!raw) return emptyUserLibrary;
    const parsed = JSON.parse(raw) as Partial<UserLibrary>;
    return {
      history: Array.isArray(parsed.history) ? parsed.history : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      follows: Array.isArray(parsed.follows) ? parsed.follows : []
    };
  } catch {
    return emptyUserLibrary;
  }
}

export function saveUserLibrary(library: UserLibrary, storage: Pick<Storage, 'setItem'> = window.localStorage) {
  storage.setItem(USER_LIBRARY_KEY, JSON.stringify(library));
}
