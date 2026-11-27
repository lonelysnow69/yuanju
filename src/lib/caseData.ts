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

export function resolveClaimMetrics(claim: BriefClaim) {
  const defaults = metricDefaults[claim.status];
  const fallbackFit = defaults.fit + stableVariation(claim.id, 0);
  const fallbackCredibility = defaults.credibility + stableVariation(claim.id, 3) + (claim.sourceId ? 2 : -2);
  const fitScore = clampScore(claim.metrics?.fit?.score ?? fallbackFit);
  const credibilityScore = clampScore(claim.metrics?.credibility?.score ?? fallbackCredibility);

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
      basis: claim.metrics?.credibility?.basis ?? 'AI 初评 · 待接知乎反馈',
      mode: claim.metrics?.credibility?.mode ?? 'DEMO'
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

export async function generatePresetBrief(question: string) {
  const matched = findPresetBrief(question);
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
