import { PresetBrief, isDirectFileMode } from './caseData';

export type AiSummary = {
  overview: string;
  takeaways: string[];
  sourceCount: number;
  mode: 'SOURCE_SYNTHESIS';
};

function compact(value: string, maxLength: number) {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

export function buildLocalAiSummary(brief: PresetBrief): AiSummary {
  const takeaways = brief.claims
    .map(claim => compact(claim.title, 54).replace(/[。！？!?；;]+$/u, ''))
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .slice(0, 3);
  const joined = takeaways.slice(0, 2).join('；');
  return {
    overview: joined
      ? `综合当前可核对资料，关于“${compact(brief.question, 42)}”，现有来源主要指出：${joined}。这些结论仍受使用场景、样本范围和来源语境影响，做决定前应回到原文继续核对。`
      : `当前资料暂不足以形成稳定结论。建议先核对来源范围、适用条件与原文语境，再据此判断“${compact(brief.question, 42)}”。`,
    takeaways,
    sourceCount: brief.sourceCount,
    mode: 'SOURCE_SYNTHESIS'
  };
}

export async function generateAiSummary(brief: PresetBrief): Promise<AiSummary> {
  if (isDirectFileMode()) return buildLocalAiSummary(brief);
  const response = await fetch('/api/summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: brief.question,
      sourceCount: brief.sourceCount,
      claims: brief.claims.map(claim => ({ title: claim.title, context: claim.context, status: claim.status }))
    })
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.message || 'AI 总结暂时无法生成');
  return result.data;
}

