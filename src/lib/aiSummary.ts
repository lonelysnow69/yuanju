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
      ? `${joined}。这些结论会随使用场景、样本范围和来源语境变化。`
      : `当前资料不足以对“${compact(brief.question, 42)}”形成稳定结论。`,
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

