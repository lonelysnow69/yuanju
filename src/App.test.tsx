import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { bundledCases } from './lib/caseData';
import { RECENT_SEARCHES_KEY } from './lib/recentSearches';
import { USER_LIBRARY_KEY, emptyUserLibrary, toggleFollow } from './lib/userLibrary';

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  function renderApp() {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => bundledCases }));
    render(<App />);
  }

  it('shows four layered cases and switches the active brief', async () => {
    renderApp();

    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    const stackedCases = screen.getAllByRole('button', { name: /打开案例：/ });
    expect(stackedCases).toHaveLength(4);
    expect(stackedCases[1].style.transform).toContain('translate3d(-16px, -14px, 0px)');
    expect(stackedCases[2].style.transform).toContain('translate3d(-32px, -28px, 0px)');
    expect(stackedCases[3].style.transform).toContain('translate3d(-48px, -42px, 0px)');

    const batteryCase = screen.getByRole('button', { name: /打开案例：手机整夜充电/ });
    fireEvent.mouseEnter(batteryCase);
    expect(screen.getByText('点击卡片置顶，再次点击查看简报')).toBeInTheDocument();
    fireEvent.click(batteryCase);

    expect(screen.getByRole('heading', { name: '旅行镜头简报' })).toBeInTheDocument();
    const frontBatteryCase = screen.getByRole('button', { name: /打开案例：手机整夜充电/ });
    expect(frontBatteryCase).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('点击最前方卡片查看简报')).toBeInTheDocument();
    fireEvent.click(frontBatteryCase);

    expect(await screen.findByRole('heading', { name: '手机充电简报' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(screen.getAllByText('知乎').length).toBeGreaterThan(0);
    expect(screen.getByText('Apple · 交叉核对')).toBeInTheDocument();

    const caffeineCase = screen.getByRole('button', { name: /打开案例：下午喝咖啡/ });
    fireEvent.mouseEnter(caffeineCase);
    fireEvent.click(caffeineCase);
    expect(screen.getByRole('heading', { name: '手机充电简报' })).toBeInTheDocument();
    const frontCaffeineCase = screen.getByRole('button', { name: /打开案例：下午喝咖啡/ });
    expect(frontCaffeineCase).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(frontCaffeineCase);
    expect(await screen.findByRole('heading', { name: '咖啡与睡眠简报' })).toBeInTheDocument();
  });

  it('shows a fifteen-item exploration board with category boards', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '热门探索' }));

    const explore = await screen.findByRole('region', { name: '探索热榜' });
    expect(window.location.pathname).toBe('/explore');
    expect(within(explore).getByRole('heading', { name: '大家最近都在寻找什么？' })).toBeInTheDocument();
    expect(within(explore).getAllByRole('listitem')).toHaveLength(15);
    expect(within(explore).getByRole('tab', { name: '综合' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(within(explore).getByRole('tab', { name: /日常生活/ }));
    expect(within(explore).getAllByRole('listitem')).toHaveLength(3);
    expect(within(explore).getByRole('tabpanel', { name: '日常生活热榜' })).toBeInTheDocument();
  });

  it('searches a ranked question and moves it into the recent four-card deck', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '热门探索' }));

    const explore = await screen.findByRole('region', { name: '探索热榜' });
    fireEvent.click(within(explore).getByRole('button', { name: '搜索热榜问题：手机整夜充电会伤电池吗？' }));

    expect(screen.getByRole('textbox', { name: '输入问题' })).toHaveValue('手机整夜充电会伤电池吗？');
    expect(screen.getByRole('button', { name: /检索资料/ })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /打开案例：/ })).toHaveLength(4);

    expect(await screen.findByRole('heading', { name: '手机充电简报' })).toBeInTheDocument();
    const recentCard = screen.getByRole('button', { name: '打开案例：手机整夜充电会伤电池吗？' });
    expect(within(recentCard).getByText('最近搜索')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_KEY) || '[]')).toHaveLength(1);
  });

  it('submits a related question immediately and keeps it in the question field', async () => {
    renderApp();

    expect(screen.getByRole('heading', { name: '猜你想问' })).toBeInTheDocument();
    const related = screen.getByRole('button', { name: /长焦覆盖更多，为什么不一定更适合旅行/ });
    fireEvent.click(related);
    expect(screen.getByRole('textbox', { name: '输入问题' })).toHaveValue('长焦覆盖更多，为什么不一定更适合旅行？');
    expect(screen.getByRole('button', { name: /检索资料/ })).toBeDisabled();
    expect(await screen.findByRole('heading', { name: '旅行镜头简报' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('opens the evidence panel for the active case', async () => {
    renderApp();

    expect(screen.getAllByText('适配度')).toHaveLength(4);
    expect(screen.getAllByText('可信度')).toHaveLength(4);
    expect(screen.getAllByRole('meter')).toHaveLength(8);
    fireEvent.click(screen.getAllByRole('button', { name: '查看依据' })[0]);
    expect(await screen.findByRole('heading', { name: '原文依据' })).toBeInTheDocument();
    expect(screen.getAllByText(/自己摄影初期的十几万张照片/).length).toBeGreaterThan(0);
  });

  it('saves an answer into the My favorites list', async () => {
    renderApp();

    fireEvent.click(screen.getAllByRole('button', { name: /收藏答案：/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: /我的1/ }));
    expect(await screen.findByRole('heading', { name: '我的' })).toBeInTheDocument();
    const profile = screen.getByRole('dialog');
    const favoritesTab = within(profile).getByRole('tab', { name: /收藏 1/ });
    favoritesTab.focus();
    fireEvent.keyDown(favoritesTab, { key: 'Enter', code: 'Enter' });
    expect(within(profile).getByText(/24–200 mm 覆盖超过九成/)).toBeInTheDocument();
  });

  it('shows a next-open notice when a followed author source changes', async () => {
    const followed = toggleFollow(emptyUserLibrary, bundledCases[0].sources[0].author, '知乎', bundledCases);
    followed.follows[0].knownSources[0].version = '旧版本';
    window.localStorage.setItem(USER_LIBRARY_KEY, JSON.stringify(followed));
    renderApp();

    expect(await screen.findByRole('status', { name: '作者更新提醒' })).toHaveTextContent('你关注的作者有资料更新');
  });

  it('does not submit an empty question', async () => {
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));
    expect(await screen.findByText(/请先输入一个具体问题/)).toBeInTheDocument();
  });

  it('keeps search and brief together while explore stays on a separate page', () => {
    renderApp();

    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    const navigation = screen.getByRole('navigation', { name: '主导航' });
    expect(within(navigation).getAllByRole('button')).toHaveLength(2);
    expect(within(navigation).queryByRole('button', { name: /我的/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '探索热榜' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '旅行镜头简报' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '简报' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '热门探索' }));
    expect(window.location.pathname).toBe('/explore');
    expect(screen.getByRole('region', { name: '探索热榜' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /结论很快/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '旅行镜头简报' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '搜索' }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '旅行镜头简报' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '探索热榜' })).not.toBeInTheDocument();
  });
});
