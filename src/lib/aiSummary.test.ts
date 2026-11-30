import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLocalAiSummary, generateAiSummary } from './aiSummary';
import { bundledCases } from './caseData';

describe('AI summary', () => {
  afterEach(() => vi.unstubAllGlobals());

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

  it('falls back to the current brief when the online summary is unavailable or malformed', async () => {
    const brief = {
      ...bundledCases[0],
      question: '食盐的主要成分是什么？',
      claims: [{
        ...bundledCases[0].claims[0],
        title: '关于食盐成分的讨论 - 知乎',
        quote: '食盐的主要成分是氯化钠，化学式为 NaCl。'
      }]
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data: { overview: '' } }) }));

    const summary = await generateAiSummary(brief);

    expect(summary.overview).toContain('氯化钠');
    expect(summary.mode).toBe('SOURCE_SYNTHESIS');
  });
});
