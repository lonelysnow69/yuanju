import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import caseData from '../data/cases/lens-selection.json';
import App from './App';

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('loads the preset case and opens its evidence panel', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => caseData }));
    render(<App />);

    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /一句结论，可能省略了最重要的一半/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /不是替你相信/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /不确定，不该藏在小字里/ })).toBeInTheDocument();
    expect(screen.getAllByText('资料未说明').length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/24–200 mm 覆盖超过九成/)).length).toBeGreaterThan(1);

    fireEvent.click(screen.getAllByRole('button', { name: '查看依据' })[0]);
    expect(await screen.findByRole('heading', { name: '原文依据' })).toBeInTheDocument();
    expect(screen.getAllByText(/自己摄影初期的十几万张照片/).length).toBeGreaterThan(0);
  });

  it('presents future topics as expansion directions instead of live features', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => caseData }));
    render(<App />);

    expect(await screen.findByText('摄影器材选择')).toBeInTheDocument();
    expect(screen.getAllByText('可扩展方向')).toHaveLength(3);
    expect(screen.getByText(/知乎授权接入后，将开放实时检索/)).toBeInTheDocument();
  });

  it('does not submit an empty question', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => caseData }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));
    expect(await screen.findByText(/请先输入一个具体问题/)).toBeInTheDocument();
  });
});
