import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { bundledCases } from './lib/caseData';

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function renderApp() {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => bundledCases }));
    render(<App />);
  }

  it('shows four layered cases and switches the active brief', async () => {
    renderApp();

    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /打开案例：/ })).toHaveLength(4);

    const batteryCase = screen.getByRole('button', { name: /打开案例：手机整夜充电/ });
    fireEvent.mouseEnter(batteryCase);
    expect(screen.getByText('点击任一卡片切换简报')).toBeInTheDocument();
    fireEvent.click(batteryCase);

    expect(await screen.findByRole('heading', { name: '手机充电简报' })).toBeInTheDocument();
    expect(screen.getAllByText('知乎').length).toBeGreaterThan(0);
    expect(screen.getByText('Apple · 交叉核对')).toBeInTheDocument();
  });

  it('offers related questions and places one back into the question field', () => {
    renderApp();

    const related = screen.getByRole('button', { name: /长焦覆盖更多，为什么不一定更适合旅行/ });
    fireEvent.click(related);
    expect(screen.getByRole('textbox', { name: '输入问题' })).toHaveValue('长焦覆盖更多，为什么不一定更适合旅行？');
  });

  it('opens the evidence panel for the active case', async () => {
    renderApp();

    fireEvent.click(screen.getAllByRole('button', { name: '查看依据' })[0]);
    expect(await screen.findByRole('heading', { name: '原文依据' })).toBeInTheDocument();
    expect(screen.getAllByText(/自己摄影初期的十几万张照片/).length).toBeGreaterThan(0);
  });

  it('does not submit an empty question', async () => {
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));
    expect(await screen.findByText(/请先输入一个具体问题/)).toBeInTheDocument();
  });
});
