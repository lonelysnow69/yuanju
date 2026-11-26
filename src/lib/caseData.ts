import caseData from '../../data/cases/lens-selection.json';

export type PresetBrief = typeof caseData;

export function isDirectFileMode() {
  return typeof window !== 'undefined' && window.location.protocol === 'file:';
}

export async function loadPresetBrief(): Promise<PresetBrief> {
  if (isDirectFileMode()) return caseData;
  const response = await fetch('/api/cases/lens-selection');
  if (!response.ok) throw new Error('案例读取失败');
  return response.json();
}

export async function generatePresetBrief(question: string) {
  if (isDirectFileMode()) {
    const normalized = question.trim().replace(/[？?。！!]/g, '').replace(/\s+/g, '');
    const preset = caseData.question.replace(/[？?。！!]/g, '').replace(/\s+/g, '');
    if (normalized === preset) return { ok: true, mode: 'PRESET', data: caseData } as const;
    throw new Error('直接打开模式仅支持已整理案例；请输入“只带一支镜头，怎么选？”。');
  }
  const response = await fetch(`/api/brief?question=${encodeURIComponent(question)}`);
  const result = await response.json();
  if (!result.ok) throw new Error(result.message || '在线生成未完成');
  return result;
}
