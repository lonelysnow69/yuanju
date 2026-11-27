import { describe, expect, it } from 'vitest';
import { bundledCases, resolveClaimMetrics } from './caseData';

describe('claim metrics', () => {
  it('provides fit and credibility estimates for every bundled answer', () => {
    const claims = bundledCases.flatMap(item => item.claims);

    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) {
      const metrics = resolveClaimMetrics(claim);
      expect(metrics.fit.score).toBeGreaterThanOrEqual(0);
      expect(metrics.fit.score).toBeLessThanOrEqual(100);
      expect(metrics.credibility.score).toBeGreaterThanOrEqual(0);
      expect(metrics.credibility.score).toBeLessThanOrEqual(100);
      expect(metrics.credibility.basis).toContain('待接知乎反馈');
    }
  });

  it('prefers future Zhihu and AI metric fields over demo estimates', () => {
    const claim = {
      ...bundledCases[0].claims[0],
      metrics: {
        fit: { score: 96, basis: 'AI 语义相关性', mode: 'ZHIHU_AI' as const },
        credibility: { score: 88, basis: '知乎反馈 + AI 判断', mode: 'ZHIHU_AI' as const }
      }
    };

    expect(resolveClaimMetrics(claim)).toMatchObject({
      fit: { score: 96, basis: 'AI 语义相关性', mode: 'ZHIHU_AI' },
      credibility: { score: 88, basis: '知乎反馈 + AI 判断', mode: 'ZHIHU_AI' }
    });
  });
});
