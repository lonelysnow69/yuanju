import { describe, expect, it } from 'vitest';
import { buildLocalAiSummary } from './aiSummary';
import { bundledCases } from './caseData';

describe('AI summary', () => {
  it('answers from claim content instead of repeating post titles', () => {
    const brief = {
      ...bundledCases[0],
      question: '食盐的主要成分是什么？',
      claims: [{
        ...bundledCases[0].claims[0],
        title: '关于食盐成分的讨论 - 知乎',
        quote: '食盐的主要成分是氯化钠，化学式为 NaCl。'
      }]
    };

    const summary = buildLocalAiSummary(brief);
    expect(summary.overview).toContain('氯化钠');
    expect(summary.overview).not.toContain('关于食盐成分的讨论');
  });
});
