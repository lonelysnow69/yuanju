import lensCase from '../../data/cases/lens-selection.json';
import batteryCase from '../../data/cases/battery-charging.json';
import caffeineCase from '../../data/cases/caffeine-sleep.json';
import listeningCase from '../../data/cases/safe-listening.json';

export type BriefStatus = 'QUOTE' | 'SUMMARY' | 'UNSTATED' | 'UNVERIFIED';

export type Condition = { label: string; value: string };
export type BriefSource = {
  id: string;
  author: string;
  provider: string;
  title: string;
  url: string;
  version: string;
};
export type ClaimMetricInput = {
  score: number;
  basis?: string;
  mode?: 'DEMO' | 'ZHIHU_AI';
  factors?: Partial<CredibilityFactors>;
  signals?: CredibilitySignals;
  factorMeta?: Partial<Record<CredibilityFactorKey, CredibilityFactorMeta>>;
};
export type CredibilityFactorKey = 'ai' | 'comments' | 'favorites' | 'shares';
export type CredibilityFactors = Record<CredibilityFactorKey, number>;
export type CredibilityFactorMeta = {
  label?: string;
  available?: boolean;
  rawLabel?: string;
};
export type CredibilitySignals = {
  aiScore: number;
  positiveComments: number;
  negativeComments: number;
  favorites: number;
  shares: number | null;
  favoriteBenchmark: number;
  shareBenchmark: number | null;
};
export type ResolvedCredibilityFactor = {
  key: CredibilityFactorKey;
  label: string;
  score: number;
  baseWeight: number;
  weight: number;
  contribution: number;
  available: boolean;
  rawLabel?: string;
};
export type BriefClaim = {
  id: string;
  focusId: string;
  author: string;
  sourceId: string | null;
  type: string;
  evidenceForm: string;
  status: BriefStatus;
  statusLabel: string;
  title: string;
  conditions: Condition[];
  quote: string;
  context: string;
  digestSource?: string;
  location: string;
  sourceVersion: string;
  metrics?: {
    fit?: ClaimMetricInput;
    credibility?: ClaimMetricInput;
  };
};
export type ResolvedClaimMetric = {
  score: number;
  level: '高' | '中' | '待核验';
  basis: string;
  mode: 'DEMO' | 'ZHIHU_AI';
  factors?: ResolvedCredibilityFactor[];
};
export type PresetBrief = {
  id: string;
  title: string;
  shortTitle: string;
  category: string;
  mode: string;
  modeLabel: string;
  updatedAt: string;
  question: string;
  sourceCount: number;
  sources: BriefSource[];
  focuses: { id: string; label: string }[];
  relatedQuestions: { question: string; note: string }[];
  claims: BriefClaim[];
};

export const bundledCases = [lensCase, batteryCase, caffeineCase, listeningCase] as PresetBrief[];

const metricDefaults: Record<BriefStatus, { fit: number; credibility: number }> = {
  QUOTE: { fit: 91, credibility: 84 },
  SUMMARY: { fit: 86, credibility: 77 },
  UNSTATED: { fit: 74, credibility: 62 },
  UNVERIFIED: { fit: 67, credibility: 48 }
};

export const CREDIBILITY_WEIGHTS = {
  ai: 0.4,
  comments: 0.3,
  favorites: 0.2,
  shares: 0.1
} satisfies Record<CredibilityFactorKey, number>;

const credibilityFactorLabels: Record<CredibilityFactorKey, string> = {
  ai: 'AI 判断',
  comments: '评论反馈',
  favorites: '收藏指标',
  shares: '分享指标'
};

const credibilityFactorDefaults: Record<BriefStatus, CredibilityFactors> = {
  QUOTE: { ai: 88, comments: 84, favorites: 86, shares: 76 },
  SUMMARY: { ai: 82, comments: 76, favorites: 78, shares: 68 },
  UNSTATED: { ai: 66, comments: 55, favorites: 58, shares: 48 },
  UNVERIFIED: { ai: 54, comments: 42, favorites: 45, shares: 38 }
};

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function metricLevel(score: number): ResolvedClaimMetric['level'] {
  if (score >= 85) return '高';
  if (score >= 70) return '中';
  return '待核验';
}

function stableVariation(id: string, offset: number) {
  return ((Array.from(id).reduce((total, character) => total + character.charCodeAt(0), offset) % 5) - 2);
}

export function calculateCredibility(factors: CredibilityFactors) {
  return clampScore((Object.keys(CREDIBILITY_WEIGHTS) as CredibilityFactorKey[])
    .reduce((total, key) => total + clampScore(factors[key]) * CREDIBILITY_WEIGHTS[key], 0));
}

export function scoreCommentFeedback(positiveComments: number, negativeComments: number) {
  const positive = Math.max(0, positiveComments);
  const negative = Math.max(0, negativeComments);
  // Add a small 3:2 prior so a handful of comments cannot push credibility to 0 or 100.
  return clampScore(((positive + 3) / (positive + negative + 5)) * 100);
}

export function scoreEngagementCount(count: number, benchmark: number) {
  const safeCount = Math.max(0, count);
  const safeBenchmark = Math.max(1, benchmark);
  return clampScore((Math.log1p(safeCount) / Math.log1p(safeBenchmark)) * 100);
}

export function factorsFromCredibilitySignals(signals: CredibilitySignals): CredibilityFactors {
  return {
    ai: clampScore(signals.aiScore),
    comments: scoreCommentFeedback(signals.positiveComments, signals.negativeComments),
    favorites: scoreEngagementCount(signals.favorites, signals.favoriteBenchmark),
    shares: scoreEngagementCount(signals.shares ?? 0, signals.shareBenchmark ?? 1)
  };
}

function resolveCredibilityFactors(claim: BriefClaim, explicitScore?: number) {
  const keys = Object.keys(CREDIBILITY_WEIGHTS) as CredibilityFactorKey[];
  const sourceFactors = claim.metrics?.credibility?.factors;
  const sourceSignals = claim.metrics?.credibility?.signals;
  if (sourceSignals) return factorsFromCredibilitySignals(sourceSignals);
  const fallback = explicitScore === undefined
    ? credibilityFactorDefaults[claim.status]
    : { ai: explicitScore, comments: explicitScore, favorites: explicitScore, shares: explicitScore };
  const factors = Object.fromEntries(keys.map((key, index) => {
    const isExplicit = Boolean(sourceFactors) || explicitScore !== undefined;
    const sourceAdjustment = isExplicit ? 0 : (claim.sourceId ? 1 : -2);
    const demoVariation = isExplicit ? 0 : stableVariation(claim.id, index + 5);
    return [key, clampScore(sourceFactors?.[key] ?? fallback[key] + sourceAdjustment + demoVariation)];
  })) as CredibilityFactors;
  return factors;
}

export function resolveClaimMetrics(claim: BriefClaim) {
  const defaults = metricDefaults[claim.status];
  const fallbackFit = defaults.fit + stableVariation(claim.id, 0);
  const fitScore = clampScore(claim.metrics?.fit?.score ?? fallbackFit);
  const credibilityFactors = resolveCredibilityFactors(claim, claim.metrics?.credibility?.score);
  const factorMeta = claim.metrics?.credibility?.factorMeta;
  const keys = Object.keys(CREDIBILITY_WEIGHTS) as CredibilityFactorKey[];
  const availableWeight = keys.reduce((total, key) => total + (factorMeta?.[key]?.available === false ? 0 : CREDIBILITY_WEIGHTS[key]), 0);
  const resolvedFactors = keys.map(key => {
    const available = factorMeta?.[key]?.available !== false;
    const weight = available && availableWeight > 0 ? CREDIBILITY_WEIGHTS[key] / availableWeight : 0;
    return {
      key,
      label: factorMeta?.[key]?.label ?? credibilityFactorLabels[key],
      score: credibilityFactors[key],
      baseWeight: CREDIBILITY_WEIGHTS[key],
      weight,
      contribution: Math.round(credibilityFactors[key] * weight * 10) / 10,
      available,
      rawLabel: factorMeta?.[key]?.rawLabel
    };
  });
  const credibilityScore = clampScore(resolvedFactors.reduce((total, factor) => total + factor.contribution, 0));

  return {
    fit: {
      score: fitScore,
      level: metricLevel(fitScore),
      basis: claim.metrics?.fit?.basis ?? '问题与回答语义匹配',
      mode: claim.metrics?.fit?.mode ?? 'DEMO'
    },
    credibility: {
      score: credibilityScore,
      level: metricLevel(credibilityScore),
      basis: claim.metrics?.credibility?.basis ?? '四项加权 · 演示估算（待接知乎反馈）',
      mode: claim.metrics?.credibility?.mode ?? 'DEMO',
      factors: resolvedFactors
    }
  } satisfies Record<'fit' | 'credibility', ResolvedClaimMetric>;
}

export function isDirectFileMode() {
  return typeof window !== 'undefined' && window.location.protocol === 'file:';
}

export async function loadPresetBriefs(): Promise<PresetBrief[]> {
  if (isDirectFileMode()) return bundledCases;
  const response = await fetch('/api/cases');
  if (!response.ok) throw new Error('案例读取失败');
  return response.json();
}

export function findPresetBrief(question: string, cases: PresetBrief[] = bundledCases) {
  const normalized = normalizeQuestion(question);
  return cases.find(item => [item.question, item.title, ...item.relatedQuestions.map(entry => entry.question)]
    .some(candidate => normalizeQuestion(candidate) === normalized));
}

export function findExactPresetBrief(question: string, cases: PresetBrief[] = bundledCases) {
  const normalized = normalizeQuestion(question);
  return cases.find(item => [item.question, item.title]
    .some(candidate => normalizeQuestion(candidate) === normalized));
}

export async function generatePresetBrief(question: string) {
  // 联想问题只是搜索入口，不能复用父案例，否则问题与简报会不一致。
  const matched = findExactPresetBrief(question);
  if (matched) return { ok: true, mode: 'PRESET', data: matched } as const;
  if (isDirectFileMode()) {
    throw new Error('当前只支持页面中的固定案例与关联问题；在线检索将在知乎授权后开放。');
  }
  const response = await fetch(`/api/brief?question=${encodeURIComponent(question)}`);
  const result = await response.json();
  if (!result.ok) throw new Error(result.message || '在线生成未完成');
  return result;
}

function normalizeQuestion(value: string) {
  return value.trim().replace(/[？?。！!，“”'\"、]/g, '').replace(/\s+/g, '');
}
