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

export type ExploreIntentSummary = {
  id: 'reason' | 'choice' | 'method' | 'judgement' | 'other';
  label: string;
  count: number;
};

const exploreIntents: Array<{ id: ExploreIntentSummary['id']; label: string; pattern: RegExp }> = [
  { id: 'reason', label: '追问原因', pattern: /为什么|原因|怎么回事/ },
  { id: 'choice', label: '比较选择', pattern: /选择|还是|哪个|哪种|该选/ },
  { id: 'method', label: '寻找方法', pattern: /怎么|如何|怎样|哪些|方法|攻略/ },
  { id: 'judgement', label: '判断真假', pattern: /吗|是否|是不是|真的|能不能|会不会|适合/ }
];

export function summarizeExploreIntents(items: ExploreItem[]): ExploreIntentSummary[] {
  const counts = new Map<ExploreIntentSummary['id'], number>();
  items.forEach(item => {
    const intent = exploreIntents.find(candidate => candidate.pattern.test(item.question));
    const id = intent?.id ?? 'other';
    counts.set(id, (counts.get(id) ?? 0) + 1);
  });
  return [
    ...exploreIntents.map(intent => ({ id: intent.id, label: intent.label, count: counts.get(intent.id) ?? 0 })),
    { id: 'other' as const, label: '开放讨论', count: counts.get('other') ?? 0 }
  ].sort((left, right) => right.count - left.count).slice(0, 4);
}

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
