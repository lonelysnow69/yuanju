import { describe, expect, it } from 'vitest';
import { CREDIBILITY_WEIGHTS, bundledCases, calculateCredibility, resolveClaimMetrics } from './caseData';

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
      expect(metrics.credibility.factors).toHaveLength(4);
      expect(calculateCredibility(Object.fromEntries(metrics.credibility.factors!.map(factor => [factor.key, factor.score])) as Record<'ai' | 'comments' | 'favorites' | 'shares', number>)).toBe(metrics.credibility.score);
    }
  });

  it('weights AI, comments, favorites and shares as approved', () => {
    expect(CREDIBILITY_WEIGHTS).toEqual({ ai: 0.4, comments: 0.3, favorites: 0.2, shares: 0.1 });
    expect(Object.values(CREDIBILITY_WEIGHTS).reduce((total, weight) => total + weight, 0)).toBeCloseTo(1);
    expect(calculateCredibility({ ai: 90, comments: 80, favorites: 70, shares: 60 })).toBe(80);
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
