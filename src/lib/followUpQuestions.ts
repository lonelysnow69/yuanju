import { PresetBrief } from './caseData';

export type FollowUpQuestion = { question: string; note: string };

function normalize(value: string) {
  return value.trim().replace(/[？?。！!，“”'"、：:；;（）()\s]/g, '').toLowerCase();
}

function topicFromBrief(brief: PresetBrief) {
  return brief.shortTitle
    .replace(/简报$/u, '')
    .replace(/[？?。！!]/g, '')
    .trim() || brief.category || '这个问题';
}

export function buildFollowUpQuestions(brief: PresetBrief): FollowUpQuestion[] {
  const topic = topicFromBrief(brief);
  const current = normalize(brief.question);
  const candidates: FollowUpQuestion[] = [
    ...(brief.relatedQuestions || []),
    { question: `关于${topic}，哪些使用条件最容易让结论发生变化？`, note: '继续补充适用场景和限制条件' },
    { question: `围绕${topic}，不同来源的主要分歧在哪里？`, note: '寻找相反观点与各自依据' },
    { question: `判断${topic}是否适合自己，还需要核对哪些信息？`, note: '把通用结论落实到个人情况' },
    { question: `${topic}在实际使用中最容易被忽略的风险是什么？`, note: '补齐简报尚未覆盖的风险' }
  ];
  const seen = new Set<string>();

  return candidates.filter(item => {
    const key = normalize(item.question);
    // Short searches such as “咖啡” or “耳机” are valid topics. Rejecting any
    // follow-up that contains such a short current query removed every card.
    // Only treat containment as repetition when the original question is long
    // enough to represent a complete sentence rather than a topic keyword.
    const repeatsFullQuestion = current.length >= 8 && key.includes(current);
    const isCurrentRestated = key === current || (key.length >= 8 && current.includes(key));
    if (!key || repeatsFullQuestion || isCurrentRestated || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

