import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import caseData from '../data/cases/lens-selection.json';
import App from './App';

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads the preset case and opens its evidence panel', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => caseData }));
    render(<App />);

    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    expect(await screen.findByText(/24–200 mm 覆盖超过九成/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: '查看依据' })[0]);
    expect(await screen.findByRole('heading', { name: '原文依据' })).toBeInTheDocument();
    expect(screen.getAllByText(/自己摄影初期的十几万张照片/).length).toBeGreaterThan(0);
  });

  it('does not submit an empty question', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => caseData }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));
    expect(await screen.findByText(/请先输入一个具体问题/)).toBeInTheDocument();
  });
});
