import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bundledCases } from '@/lib/caseData';
import { FunSearchScene } from './FunMode';

describe('FunSearchScene scroll flight', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('flies the scrolls out exactly once after one completed search', async () => {
    vi.useFakeTimers();
    const initialBrief = bundledCases[0];
    const nextBrief = { ...bundledCases[1], id: 'completed-search-brief' };
    const props = {
      question: initialBrief.question,
      setQuestion: vi.fn(),
      loading: false,
      stage: '准备资料',
      brief: initialBrief,
      aiSummaryEnabled: false,
      onToggleAi: vi.fn(),
      onGenerate: vi.fn(),
      onOpenAssistant: vi.fn(),
      onToggleFavorite: vi.fn(),
      isFavorite: vi.fn(() => false)
    };
    const { rerender } = render(<FunSearchScene {...props} />);
    const briefRegion = screen.getByLabelText('典籍简报');

    expect(briefRegion).toHaveAttribute('data-scroll-flight-run', '0');
    expect(briefRegion).not.toHaveClass('fun-scrolls-emerging');
    expect(briefRegion.querySelectorAll('[data-scroll-layout="content-before-actions"]')).toHaveLength(initialBrief.claims.length);
    expect(briefRegion.querySelector('.fun-scroll-paper p')?.nextElementSibling).toHaveClass('fun-scroll-foot');
    fireEvent.click(screen.getByRole('button', { name: '启塔寻卷' }));
    rerender(<FunSearchScene {...props} loading brief={nextBrief} />);
    rerender(<FunSearchScene {...props} loading={false} brief={nextBrief} />);

    await act(async () => { await vi.advanceTimersByTimeAsync(2400); });
    expect(briefRegion).toHaveAttribute('data-scroll-flight-run', '1');
    expect(briefRegion).toHaveClass('fun-scrolls-emerging');

    rerender(<FunSearchScene {...props} loading={false} brief={nextBrief} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(1900); });
    expect(briefRegion).toHaveAttribute('data-scroll-flight-run', '1');
    expect(briefRegion).not.toHaveClass('fun-scrolls-emerging');
  });
});
