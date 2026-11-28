import { describe, expect, it } from 'vitest';
import { bundledCases, PresetBrief } from './caseData';
import { buildFollowUpQuestions } from './followUpQuestions';

const normalize = (value: string) => value.replace(/[？?。！!，“”'"、：:；;（）()\s]/g, '').toLowerCase();

describe('buildFollowUpQuestions', () => {
  it('returns three distinct next questions without repeating the current question', () => {
    const brief = {
      ...bundledCases[0],
      question: '为什么明明很累，却总是拖着不睡？',
      shortTitle: '拖延入睡',
      relatedQuestions: [
        { question: '为什么明明很累，却总是拖着不睡？ 有哪些相反观点？', note: '旧式拼接' },
        { question: '为什么明明很累，却总是拖着不睡？ 有哪些相反观点？', note: '重复内容' }
      ]
    } satisfies PresetBrief;

    const questions = buildFollowUpQuestions(brief).map(item => item.question);
    expect(questions).toHaveLength(3);
    expect(new Set(questions.map(normalize)).size).toBe(3);
    expect(questions.every(question => !normalize(question).includes(normalize(brief.question)))).toBe(true);
    expect(questions.some(question => question.includes('拖延入睡'))).toBe(true);
  });

  it('keeps useful preset follow-ups when they are already distinct', () => {
    const questions = buildFollowUpQuestions(bundledCases[0]);
    expect(questions).toHaveLength(3);
    expect(questions[0].question).toBe(bundledCases[0].relatedQuestions[0].question);
  });
});

