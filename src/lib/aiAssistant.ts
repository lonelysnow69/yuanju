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
  conversationUsed?: number;
};

export type AiConversationTurn = {
  role: 'user' | 'assistant';
  content: string;
};

export type AiAssistantContext = {
  topicSummary?: string;
  conversation?: AiConversationTurn[];
};

function stripEnd(value: string) {
  return value.trim().replace(/[。！？!?；;]+$/u, '');
}

function isContextDependentQuestion(question: string) {
  return /^(这个|那个|那|还有|还会|其他|除此之外|为什么|有什么|都有哪些|依据|来源|靠谱吗|可信吗|适合我吗)/u.test(question.trim());
}

export function buildLocalAssistantReply(brief: PresetBrief, question: string, history: SearchHistoryItem[], context: AiAssistantContext = {}): AiAssistantReply {
  const zhihuClaims = brief.claims.filter(claim => {
    const source = brief.sources.find(item => item.id === claim.sourceId);
    return source?.provider === '知乎';
  });
  const selected = isContextDependentQuestion(question)
    ? zhihuClaims.slice(0, 2)
    : zhihuClaims.filter(claim => `${claim.title}${claim.context}${claim.quote}`.includes(stripEnd(question).slice(0, 2))).slice(0, 2);
  const resolved = selected.length ? selected : zhihuClaims.slice(0, 2);
  const evidence = resolved.flatMap(claim => {
    const source = brief.sources.find(item => item.id === claim.sourceId);
    return source ? [{ id: source.id, title: source.title, author: source.author, provider: source.provider, url: source.url }] : [];
  }).filter((item, index, values) => values.findIndex(candidate => candidate.id === item.id) === index);
  if (!resolved.length) {
    return {
      answer: `当前资料不足以可靠回答“${stripEnd(question)}”，需要补充更具体的对象、场景或限制条件。`,
      evidence: [],
      hasArticleEvidence: false,
      memoryUsed: history.length,
      conversationUsed: context.conversation?.length ?? 0
    };
  }
  return {
    answer: `${resolved.map(claim => stripEnd(claim.title)).join('；')}。`,
    evidence,
    hasArticleEvidence: true,
    memoryUsed: history.length,
    conversationUsed: context.conversation?.length ?? 0
  };
}

export async function askAiAssistant(brief: PresetBrief, question: string, history: SearchHistoryItem[], context: AiAssistantContext = {}) {
  if (isDirectFileMode()) return buildLocalAssistantReply(brief, question, history, context);
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      topicId: brief.id,
      topicTitle: brief.shortTitle || brief.title,
      currentQuestion: brief.question,
      topicSummary: context.topicSummary || '',
      conversation: (context.conversation || []).slice(-10),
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

