import exploreSeed from '../../data/explore-seed.json';
import { isDirectFileMode } from './caseData';

export type ExploreItem = {
  rank: number;
  id: string;
  question: string;
  categoryId: string;
  categoryLabel: string;
};

export type ExploreBoard = {
  id: string;
  label: string;
  items: ExploreItem[];
};

export type ExploreData = {
  mode: 'DEMO_SEED' | 'MIXED';
  updatedAt: string;
  boards: ExploreBoard[];
};

function ranked(items: typeof exploreSeed.questions, categoryLabels: Map<string, string>): ExploreItem[] {
  return [...items]
    .sort((left, right) => left.seedOrder - right.seedOrder)
    .slice(0, 15)
    .map((item, index) => ({
      rank: index + 1,
      id: item.id,
      question: item.question,
      categoryId: item.categoryId,
      categoryLabel: categoryLabels.get(item.categoryId) || '日常生活'
    }));
}

export function createSeedExploreData(): ExploreData {
  const categoryLabels = new Map(exploreSeed.categories.map(category => [category.id, category.label]));
  return {
    mode: 'DEMO_SEED',
    updatedAt: new Date(0).toISOString(),
    boards: [
      { id: 'all', label: '综合', items: ranked(exploreSeed.questions, categoryLabels) },
      ...exploreSeed.categories.map(category => ({
        id: category.id,
        label: category.label,
        items: ranked(exploreSeed.questions.filter(item => item.categoryId === category.id), categoryLabels)
      }))
    ]
  };
}

export function isExploreData(value: unknown): value is ExploreData {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ExploreData>;
  return (candidate.mode === 'DEMO_SEED' || candidate.mode === 'MIXED')
    && Array.isArray(candidate.boards)
    && candidate.boards.every(board => board && typeof board.id === 'string' && Array.isArray(board.items));
}

export async function loadExploreData(): Promise<ExploreData> {
  if (isDirectFileMode()) return createSeedExploreData();
  try {
    const response = await fetch('/api/explore');
    const result: unknown = await response.json();
    return response.ok && isExploreData(result) ? result : createSeedExploreData();
  } catch {
    return createSeedExploreData();
  }
}

export async function recordExploreSearch(question: string): Promise<ExploreData | null> {
  if (isDirectFileMode()) return null;
  try {
    const response = await fetch('/api/explore/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question })
    });
    const result: unknown = await response.json();
    return response.ok && isExploreData(result) ? result : null;
  } catch {
    return null;
  }
}
