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

  it('keeps three predictions for a short topic search', () => {
    const questions = buildFollowUpQuestions({
      ...bundledCases[0],
      question: '咖啡',
      shortTitle: '咖啡',
      relatedQuestions: [
        { question: '咖啡有哪些相反观点？', note: '旧式拼接' }
      ]
    });

    expect(questions).toHaveLength(3);
    expect(new Set(questions.map(item => normalize(item.question))).size).toBe(3);
    expect(questions.every(item => normalize(item.question) !== '咖啡')).toBe(true);
  });

  it('backfills three questions when an online short title repeats the full question', () => {
    const currentQuestion = '音量百分比和实际分贝是一回事吗？';
    const questions = buildFollowUpQuestions({
      ...bundledCases[0],
      question: currentQuestion,
      shortTitle: currentQuestion,
      category: '知乎检索',
      relatedQuestions: [
        { question: `${currentQuestion} 有哪些相反观点？`, note: '旧式拼接' },
        { question: `${currentQuestion} 在什么条件下结论会变化？`, note: '旧式拼接' },
        { question: `${currentQuestion} 还有哪些信息需要核对？`, note: '旧式拼接' }
      ]
    });

    expect(questions).toHaveLength(3);
    expect(new Set(questions.map(item => normalize(item.question))).size).toBe(3);
    expect(questions.every(item => !normalize(item.question).includes(normalize(currentQuestion)))).toBe(true);
  });
});

