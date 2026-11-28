import { PresetBrief, isDirectFileMode } from './caseData';
import { SearchHistoryItem } from './userLibrary';

export type AiEvidence = {
  id: string;
  title: string;
  author: string;
  provider: string;
  url: string;
};

export type AiAssistantReply = {
  answer: string;
  evidence: AiEvidence[];
  hasArticleEvidence: boolean;
  memoryUsed: number;
};

function stripEnd(value: string) {
  return value.trim().replace(/[。！？!?；;]+$/u, '');
}

export function buildLocalAssistantReply(brief: PresetBrief, question: string, history: SearchHistoryItem[]): AiAssistantReply {
  const zhihuClaims = brief.claims.filter(claim => {
    const source = brief.sources.find(item => item.id === claim.sourceId);
    return source?.provider === '知乎';
  });
  const selected = zhihuClaims.slice(0, 2);
  const evidence = selected.flatMap(claim => {
    const source = brief.sources.find(item => item.id === claim.sourceId);
    return source ? [{ id: source.id, title: source.title, author: source.author, provider: source.provider, url: source.url }] : [];
  }).filter((item, index, values) => values.findIndex(candidate => candidate.id === item.id) === index);
  if (!selected.length) {
    return {
      answer: `当前资料不足以可靠回答“${stripEnd(question)}”，需要补充更具体的对象、场景或限制条件。`,
      evidence: [],
      hasArticleEvidence: false,
      memoryUsed: history.length
    };
  }
  return {
    answer: `${selected.map(claim => stripEnd(claim.title)).join('；')}。`,
    evidence,
    hasArticleEvidence: true,
    memoryUsed: history.length
  };
}

export async function askAiAssistant(brief: PresetBrief, question: string, history: SearchHistoryItem[]) {
  if (isDirectFileMode()) return buildLocalAssistantReply(brief, question, history);
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      currentQuestion: brief.question,
      history: history.map(item => item.question),
      claims: brief.claims.map(claim => {
        const source = brief.sources.find(item => item.id === claim.sourceId);
        return {
          title: claim.title,
          context: claim.context,
          source: source ? { id: source.id, title: source.title, author: source.author, provider: source.provider, url: source.url } : null
        };
      })
    })
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.message || 'AI 暂时无法回答');
  return result.data as AiAssistantReply;
}

