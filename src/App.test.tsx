import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { bundledCases } from './lib/caseData';
import { RECENT_SEARCHES_KEY } from './lib/recentSearches';
import { USER_LIBRARY_KEY, emptyUserLibrary, toggleFollow } from './lib/userLibrary';
import { KEYWORD_TREES_KEY, KEYWORD_VISITED_NODES_KEY } from './lib/keywordExplore';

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

  it('switches between minimal and immersive cultivation modes without changing routes', () => {
    renderApp();

    expect(screen.getByRole('radio', { name: '简约模式' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: '原据首页' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveClass('border-t');
    fireEvent.click(screen.getByRole('radio', { name: '趣味模式' }));

    expect(screen.getByRole('radio', { name: '趣味模式' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('region', { name: '趣味问道搜索' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '问塔首页' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).not.toHaveClass('border-t');
    expect(screen.getByRole('button', { name: '问道塔' })).toHaveAttribute('aria-current', 'page');
    expect(window.localStorage.getItem('qian-ti-visual-mode-v1')).toBe('fun');

    fireEvent.click(screen.getByRole('radio', { name: '简约模式' }));
    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('shows a mode-specific usage guide beside the profile entry', () => {
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: '使用说明' }));
    const minimalGuide = screen.getByRole('dialog', { name: '如何使用原据' });
    expect(minimalGuide).toHaveAttribute('data-visual-mode', 'minimal');
    expect(within(minimalGuide).getByText(/搜索 · 生成简报/)).toBeInTheDocument();
    expect(within(minimalGuide).getByText(/断言卡 · 核对依据/)).toBeInTheDocument();
    expect(within(minimalGuide).getByText(/关键词探索 · 拆解问题/)).toBeInTheDocument();
    expect(within(minimalGuide).getByText(/我的 · 收藏与热榜/)).toBeInTheDocument();
    expect(within(minimalGuide).queryByText(/筑塔寻脉 · 拆解问题/)).not.toBeInTheDocument();
    fireEvent.click(within(minimalGuide).getByRole('button', { name: '关闭使用说明' }));

    fireEvent.click(screen.getByRole('radio', { name: '趣味模式' }));
    fireEvent.click(screen.getByRole('button', { name: '使用说明' }));
    const funGuide = screen.getByRole('dialog', { name: '如何使用问塔' });
    expect(funGuide).toHaveAttribute('data-visual-mode', 'fun');
    expect(within(funGuide).getByText(/问道塔 · 寻找典籍/)).toBeInTheDocument();
    expect(within(funGuide).getByText(/筑塔寻脉 · 拆解问题/)).toBeInTheDocument();
    expect(within(funGuide).getByText(/九霄问榜 · 发现问题/)).toBeInTheDocument();
    expect(within(funGuide).queryByText(/断言卡 · 核对依据/)).not.toBeInTheDocument();
  });

  it('shows live speech, scroll briefs and the elder AI control in fun search mode', () => {
    renderApp();
    fireEvent.click(screen.getByRole('radio', { name: '趣味模式' }));

    fireEvent.change(screen.getByRole('textbox', { name: '输入问题' }), { target: { value: '月下如何选择旅行镜头？' } });
    expect(screen.getByTestId('cultivator-question')).toHaveTextContent('月下如何选择旅行镜头？');
    expect(screen.getByAltText('问道者')).toBeInTheDocument();
    expect(screen.getByAltText('守塔老人')).toBeInTheDocument();
    const fixedSearchTower = screen.getByRole('img', { name: '七层问道塔三维模型' });
    expect(fixedSearchTower).toHaveAttribute('data-levels', '7');
    expect(fixedSearchTower).toHaveAttribute('data-detail-tier', 'cinematic');
    expect(fixedSearchTower).toHaveAttribute('data-model-source', 'blender');
    expect(fixedSearchTower).toHaveAttribute('data-window-details', 'physical-bookshelves');
    expect(fixedSearchTower).toHaveAttribute('data-window-glass', 'transparent-depth-sorted');
    expect(fixedSearchTower).toHaveAttribute('data-book-material', 'lit-individual-spines');
    expect(fixedSearchTower).toHaveAttribute('data-rotation-speed', '2.2');
    expect(fixedSearchTower).toHaveAttribute('data-layer-spin-speed', '0.48');
    expect(fixedSearchTower).toHaveAttribute('data-layer-spin-parity', 'equal');
    expect(fixedSearchTower).toHaveAttribute('data-aura-fit', 'visible-bounds');
    expect(fixedSearchTower).toHaveAttribute('data-aura-style', 'divine-tapered-spire');
    expect(fixedSearchTower).toHaveAttribute('data-aura-convergence', 'tower-tip');
    expect(fixedSearchTower).toHaveAttribute('data-aura-occlusion', 'depth-tested');
    expect(fixedSearchTower).toHaveAttribute('data-floor-growth', 'bottom');
    expect(fixedSearchTower).toHaveClass('pagoda-3d');
    const questionInput = screen.getByRole('textbox', { name: '输入问题' });
    fireEvent.focus(questionInput);
    expect(fixedSearchTower).toHaveAttribute('data-auto-rotate', 'true');
    expect(screen.getByRole('switch', { name: '守塔人解惑' })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('switch', { name: '守塔人解惑' }));
    expect(screen.getByRole('switch', { name: '守塔人解惑' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('月下如何选择旅行镜头');
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '收卷入塔' }));
    expect(screen.getByText('典籍已归塔，塔轮正在复位')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '再展典籍' }));
    expect(screen.getAllByRole('button', { name: /收藏典籍：/ }).length).toBeGreaterThan(0);
    const sourceLinks = screen.getAllByRole('link', { name: /阅览原帖：/ });
    expect(sourceLinks.length).toBeGreaterThan(0);
    expect(sourceLinks[0]).toHaveAttribute('target', '_blank');
    expect(sourceLinks[0].getAttribute('href')).toMatch(/^https:\/\//);
  });

  it('uses tower building and nine-story ranking interactions in fun mode', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('radio', { name: '趣味模式' }));
    fireEvent.click(screen.getByRole('button', { name: '筑塔寻脉' }));

    const builder = await screen.findByRole('region', { name: '趣味关键词筑塔' });
    fireEvent.change(within(builder).getByRole('textbox', { name: '输入根关键词' }), { target: { value: '古建筑' } });
    fireEvent.click(within(builder).getByRole('button', { name: /铸新塔/ }));
    expect(within(builder).getAllByText('古建筑', { selector: 'h2' }).length).toBeGreaterThan(0);
    expect((within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-active-path-tower') as HTMLElement).style.getPropertyValue('--path-count')).toBe('1');
    expect(within(builder).getByRole('button', { name: /核心原理/ })).toBeInTheDocument();
    fireEvent.click(within(builder).getByRole('button', { name: /核心原理/ }));
    expect((within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-active-path-tower') as HTMLElement).style.getPropertyValue('--path-count')).toBe('2');
    expect(within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-dimensional-tower')).toHaveAttribute('data-levels', '2');
    expect(within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.pagoda-3d')).toHaveAttribute('data-model-source', 'blender');
    expect(within(builder).getByRole('button', { name: /作用过程/ })).toBeInTheDocument();
    expect(within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-particle-field.is-gather')).toBeInTheDocument();
    const activeTower = within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-active-path-tower') as HTMLElement;
    const towerDragZone = within(builder).getByLabelText('拖动当前塔身');
    fireEvent.pointerDown(towerDragZone, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(within(builder).getByLabelText('可拖拽观察的宝塔画布'), { pointerId: 1, clientX: 136, clientY: 124 });
    fireEvent.pointerUp(within(builder).getByLabelText('可拖拽观察的宝塔画布'), { pointerId: 1 });
    expect(activeTower).toHaveAttribute('data-x', '108');
    expect(activeTower).toHaveAttribute('data-y', '24');
    const builderCanvas = within(builder).getByLabelText('可拖拽观察的宝塔画布');
    const keywordStoreys = builderCanvas.querySelector('.fun-dimensional-storeys') as HTMLElement;
    const originalKeywordTransform = keywordStoreys.style.transform;
    fireEvent.pointerDown(within(builder).getByLabelText('环视当前塔'), { pointerId: 3, clientX: 420, clientY: 260 });
    fireEvent.pointerMove(builderCanvas, { pointerId: 3, clientX: 460, clientY: 275 });
    fireEvent.pointerUp(builderCanvas, { pointerId: 3 });
    expect(keywordStoreys.style.transform).not.toBe(originalKeywordTransform);
    expect(keywordStoreys.style.transform).toContain('rotateY(9.6deg)');
    fireEvent.click(within(builder).getByRole('button', { name: /第1层：古建筑/ }));
    await waitFor(() => expect(within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-dimensional-tower')).toHaveAttribute('data-levels', '2'));
    fireEvent.doubleClick(within(builder).getByRole('button', { name: /第1层：古建筑/ }));
    expect(screen.getByRole('dialog', { name: /古建筑塔内典籍/ })).toBeInTheDocument();
    expect(within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-dimensional-tower')).toHaveAttribute('data-levels', '2');
    fireEvent.click(screen.getByRole('button', { name: '推门出塔' }));
    fireEvent.doubleClick(within(builder).getByRole('button', { name: /第2层：核心原理/ }));
    expect(screen.getByRole('dialog', { name: /核心原理塔内典籍/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '推门出塔' }));

    fireEvent.change(within(builder).getByRole('textbox', { name: '输入根关键词' }), { target: { value: '茶文化' } });
    fireEvent.click(within(builder).getByRole('button', { name: /铸新塔/ }));
    const historicalTower = within(builder).getByRole('button', { name: '移至前方：古建筑' });
    expect(historicalTower.querySelector('.fun-history-tower-name')).toHaveTextContent('古建筑');
    fireEvent.pointerDown(historicalTower, { pointerId: 2, clientX: 220, clientY: 140 });
    fireEvent.pointerMove(historicalTower, { pointerId: 2, clientX: 250, clientY: 158 });
    fireEvent.pointerUp(historicalTower, { pointerId: 2 });
    expect(historicalTower.style.getPropertyValue('--history-x')).toBe('30px');
    expect(historicalTower.style.getPropertyValue('--history-y')).toBe('18px');
    fireEvent.click(historicalTower);
    expect((within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-dimensional-tower') as HTMLElement)).toHaveAttribute('data-levels', '1');
    fireEvent.click(historicalTower);
    expect((within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-dimensional-tower') as HTMLElement)).toHaveAttribute('data-levels', '2');

    fireEvent.change(within(builder).getByRole('textbox', { name: '自定义下一层关键词' }), { target: { value: '砖木结构' } });
    fireEvent.click(within(builder).getByRole('button', { name: '添加自定义子词' }));
    await waitFor(() => expect(within(builder).getByLabelText('可拖拽观察的宝塔画布').querySelector('.fun-dimensional-tower')).toHaveAttribute('data-levels', '3'));

    fireEvent.click(screen.getByRole('button', { name: '九霄问榜' }));
    const ranking = await screen.findByRole('region', { name: '九霄问榜' });
    expect(within(ranking).getAllByRole('button', { name: /第\d+问：/ })).toHaveLength(9);
    expect(ranking.querySelector('.fun-nine-tower .fun-tower')).toHaveAttribute('data-layers', '9');
    expect(ranking.querySelector('.fun-nine-tower')).toHaveAttribute('data-color-variant', 'uniform');
    expect(ranking.querySelectorAll('.fun-ranking-rays line')).toHaveLength(9);
    expect((ranking.querySelectorAll('.fun-ranking-list li')[8] as HTMLElement).style.getPropertyValue('--rank-index')).toBe('8');
    const firstQuestion = within(ranking).getAllByRole('button', { name: /第\d+问：/ })[0];
    fireEvent.click(firstQuestion);
    expect(screen.getByRole('textbox', { name: '输入问题' })).not.toHaveValue('');
    expect(screen.getByRole('button', { name: '启塔寻卷' })).toBeEnabled();
  });

  it('continues the current keyword tower and forks only after changing an existing path', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('radio', { name: '趣味模式' }));
    fireEvent.click(screen.getByRole('button', { name: '筑塔寻脉' }));

    const builder = await screen.findByRole('region', { name: '趣味关键词筑塔' });
    fireEvent.change(within(builder).getByRole('textbox', { name: '输入根关键词' }), { target: { value: '分支测试' } });
    fireEvent.click(within(builder).getByRole('button', { name: /铸新塔/ }));

    const historicalCountBefore = within(builder).getAllByRole('button', { name: /移至前方：/ }).length;
    fireEvent.click(within(builder).getByRole('button', { name: /核心原理/ }));
    expect(within(builder).getAllByRole('button', { name: /移至前方：/ })).toHaveLength(historicalCountBefore);
    expect(within(builder).queryByRole('button', { name: '移至前方：分支测试' })).not.toBeInTheDocument();
    expect(within(builder).getByRole('button', { name: /第2层：核心原理/ })).toBeInTheDocument();

    fireEvent.click(within(builder).getByRole('button', { name: /第1层：分支测试/ }));
    await waitFor(() => expect(within(builder).getByRole('button', { name: /适用条件/ })).toBeInTheDocument());
    fireEvent.click(within(builder).getByRole('button', { name: /适用条件/ }));

    expect(within(builder).getByRole('button', { name: '移至前方：分支测试' })).toBeInTheDocument();
    expect(within(builder).getByRole('button', { name: /第1层：分支测试/ })).toBeInTheDocument();
    expect(within(builder).getByRole('button', { name: /第2层：适用条件/ })).toBeInTheDocument();
    expect(within(builder).queryByRole('button', { name: /第2层：核心原理/ })).not.toBeInTheDocument();
  });

  it('searches Zhihu with the complete tower path and shows all ten chamber results', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const onlineSources = Array.from({ length: 10 }, (_, index) => ({
      contentId: `tower-post-${index + 1}`,
      title: `古建筑路径相关文章 ${index + 1}`,
      url: `https://www.zhihu.com/question/${index + 1}`,
      authorName: `答主 ${index + 1}`,
      contentType: '回答',
      rankingScore: 100 - index
    }));
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/cases') return { ok: true, json: async () => bundledCases };
      if (url === '/api/search') return { ok: true, json: async () => ({ ok: true, sources: onlineSources }) };
      return { ok: false, json: async () => ({ ok: false }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole('radio', { name: '趣味模式' }));
    fireEvent.click(screen.getByRole('button', { name: '筑塔寻脉' }));
    const builder = await screen.findByRole('region', { name: '趣味关键词筑塔' });
    fireEvent.change(within(builder).getByRole('textbox', { name: '输入根关键词' }), { target: { value: '古建筑' } });
    fireEvent.click(within(builder).getByRole('button', { name: /铸新塔/ }));
    fireEvent.doubleClick(within(builder).getByRole('button', { name: /第1层：古建筑/ }));

    const chamber = await screen.findByRole('dialog', { name: /古建筑塔内典籍/ });
    expect(await within(chamber).findByText('知乎检索到 10 卷相关典籍')).toBeInTheDocument();
    expect(within(chamber).getAllByRole('article')).toHaveLength(10);
    const searchCall = fetchMock.mock.calls.find(([input]) => String(input) === '/api/search');
    expect(JSON.parse(String((searchCall?.[1] as RequestInit)?.body))).toEqual({ query: '古建筑', count: 10 });
  });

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

  it('always renders three distinct follow-up questions in minimal mode', () => {
    renderApp();

    const section = screen.getByRole('region', { name: '猜你想问' });
    const list = within(section).getByTestId('follow-up-list');
    expect(list).toHaveAttribute('data-question-count', '3');
    expect(within(list).getAllByRole('button')).toHaveLength(3);
  });

  it('keeps every card color distinct and stable while cards move to the front', () => {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([
      { id: 'recent:one', question: '第一个最近搜索', searchedAt: '2026-11-28T06:00:00.000Z', caseId: null },
      { id: 'recent:two', question: '第二个最近搜索', searchedAt: '2026-11-28T06:01:00.000Z', caseId: null },
      { id: 'recent:three', question: '第三个最近搜索', searchedAt: '2026-11-28T06:02:00.000Z', caseId: null },
      { id: 'recent:four', question: '第四个最近搜索', searchedAt: '2026-11-28T06:03:00.000Z', caseId: null }
    ]));
    renderApp();

    const cards = screen.getAllByRole('button', { name: /打开案例：/ });
    expect(new Set(cards.map(card => card.getAttribute('data-theme-slot'))).size).toBe(4);
    expect(new Set(cards.map(card => card.style.background)).size).toBe(4);

    const target = screen.getByRole('button', { name: '打开案例：第三个最近搜索' });
    const originalTheme = target.getAttribute('data-theme-slot');
    const originalColor = target.style.background;
    fireEvent.click(target);

    const movedTarget = screen.getByRole('button', { name: '打开案例：第三个最近搜索' });
    expect(movedTarget).toHaveAttribute('aria-pressed', 'true');
    expect(movedTarget).toHaveAttribute('data-theme-slot', originalTheme);
    expect(movedTarget.style.background).toBe(originalColor);
  });

  it('shows a fifteen-item exploration board with category boards', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '热门探索' }));

    const explore = await screen.findByRole('region', { name: '探索热榜' });
    expect(window.location.pathname).toBe('/explore');
    expect(within(explore).getByRole('heading', { name: '大家最近都在寻找什么？' })).toBeInTheDocument();
    expect(within(explore).getAllByRole('listitem')).toHaveLength(15);
    expect(within(explore).getByRole('tab', { name: '综合' })).toHaveAttribute('aria-selected', 'true');
    const intentProfile = within(explore).getByRole('region', { name: '热门提问画像' });
    expect(within(intentProfile).getByText('大家正在怎么问')).toBeInTheDocument();
    expect(within(intentProfile).getByLabelText('共分析 15 个问题')).toBeInTheDocument();

    fireEvent.click(within(explore).getByRole('tab', { name: /日常生活/ }));
    expect(within(explore).getAllByRole('listitem')).toHaveLength(3);
    expect(within(explore).getByRole('tabpanel', { name: '日常生活热榜' })).toBeInTheDocument();
  });

  it('prefills a ranked question and waits for the user to generate the brief', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '热门探索' }));

    const explore = await screen.findByRole('region', { name: '探索热榜' });
    fireEvent.click(within(explore).getByRole('button', { name: '搜索热榜问题：手机整夜充电会伤电池吗？' }));

    expect(screen.getByRole('textbox', { name: '输入问题' })).toHaveValue('手机整夜充电会伤电池吗？');
    expect(screen.getByRole('button', { name: '生成简报' })).toBeEnabled();
    expect(screen.getByRole('heading', { name: '旅行镜头简报' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /打开案例：/ })).toHaveLength(4);
    expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_KEY) || '[]')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));
    expect(await screen.findByRole('heading', { name: '手机充电简报' })).toBeInTheDocument();
    const recentCard = screen.getByRole('button', { name: '打开案例：手机整夜充电会伤电池吗？' });
    expect(within(recentCard).getByText('手机电池')).toBeInTheDocument();
    expect(within(recentCard).queryByText('最近搜索')).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_KEY) || '[]')).toHaveLength(1);
  });

  it('generates an independent brief for a related question instead of reusing its parent case', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const relatedQuestion = '音量百分比和实际分贝是一回事吗？';
    const parentBrief = bundledCases.find(item => item.id === 'safe-listening')!;
    const onlineBrief = {
      ...parentBrief,
      id: 'online-volume-decibel',
      title: relatedQuestion,
      shortTitle: '音量与分贝',
      question: relatedQuestion,
      mode: 'ONLINE' as const,
      modeLabel: '知乎在线检索'
    };
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/brief')) return { ok: true, json: async () => ({ ok: true, mode: 'ONLINE', data: onlineBrief }) };
      if (url === '/api/cases') return { ok: true, json: async () => bundledCases };
      return { ok: true, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    fireEvent.change(screen.getByRole('textbox', { name: '输入问题' }), { target: { value: relatedQuestion } });
    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));

    expect(await screen.findByRole('heading', { name: '音量与分贝简报' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: relatedQuestion, level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '耳机与听力简报' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/brief?question=${encodeURIComponent(relatedQuestion)}`);
    expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_KEY) || '[]')).toHaveLength(1);
  });

  it('adds an AI summary module without changing the existing brief cards', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/summary') {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: {
              overview: '综合当前帖子，旅行镜头的选择取决于焦段覆盖、重量和实际步行场景。',
              takeaways: ['焦段覆盖不是唯一标准', '重量会影响长时间携带'],
              sourceCount: 2,
              mode: 'SOURCE_SYNTHESIS'
            }
          })
        };
      }
      if (String(input) === '/api/chat') {
        return {
          ok: true,
          json: async () => ({ ok: true, data: { answer: '还要考虑拍摄距离、步行时长和负重能力。', evidence: [], hasArticleEvidence: false, memoryUsed: 0, conversationUsed: 1 } })
        };
      }
      return { ok: true, json: async () => bundledCases };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(screen.queryByTestId('ai-summary-module')).not.toBeInTheDocument();
    const originalCards = screen.getAllByRole('button', { name: '查看依据' }).length;
    fireEvent.click(screen.getByRole('switch', { name: 'AI总结' }));

    const module = await screen.findByTestId('ai-summary-module');
    expect(within(module).getByRole('heading', { name: 'AI总结' })).toBeInTheDocument();
    expect(within(module).getByText(/旅行镜头的选择取决于焦段覆盖/)).toBeInTheDocument();
    expect(within(module).getByText('综合 2 个来源生成，结论仍需回到原文核对。')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '查看依据' })).toHaveLength(originalCards);
    expect(screen.getByRole('switch', { name: 'AI总结' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: '在 AI 助手中继续追问总结' }));
    const assistant = await screen.findByRole('dialog', { name: 'AI 对话助手' });
    expect(within(assistant).getByText(/综合当前帖子，旅行镜头的选择/)).toBeInTheDocument();
    expect(within(assistant).getAllByRole('link').length).toBeGreaterThan(0);
    fireEvent.click(within(assistant).getByRole('switch', { name: '显示回答依据' }));
    expect(within(assistant).queryByRole('link')).not.toBeInTheDocument();

    fireEvent.change(within(assistant).getByRole('textbox', { name: '向 AI 提问' }), { target: { value: '还有哪些影响因素？' } });
    fireEvent.click(within(assistant).getByRole('button', { name: '发送问题' }));
    expect(await within(assistant).findByText('还要考虑拍摄距离、步行时长和负重能力。')).toBeInTheDocument();
    const chatCall = fetchMock.mock.calls.find(([input]) => String(input) === '/api/chat');
    const chatBody = JSON.parse(String((chatCall?.[1] as RequestInit)?.body));
    expect(chatBody.currentQuestion).toBe(bundledCases[0].question);
    expect(chatBody.topicSummary).toContain('旅行镜头的选择取决于焦段覆盖');
    expect(chatBody.conversation).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: 'assistant', content: expect.stringContaining('旅行镜头的选择') })
    ]));
  });

  it('opens the floating AI assistant, remembers search history and labels answers without articles', async () => {
    window.localStorage.setItem(USER_LIBRARY_KEY, JSON.stringify({
      ...emptyUserLibrary,
      history: [{ id: 'search:paper', question: '怎样判断论文是否可靠？', searchedAt: '2026-11-28T10:00:00.000Z' }]
    }));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/chat') {
        return {
          ok: true,
          json: async () => ({ ok: true, data: { answer: '当前简报没有覆盖这个问题，需要补充具体条件。', evidence: [], hasArticleEvidence: false, memoryUsed: 1 } })
        };
      }
      return { ok: true, json: async () => bundledCases };
    }));
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '打开 AI 助手' }));
    const assistant = await screen.findByRole('dialog', { name: 'AI 对话助手' });
    expect(within(assistant).getByText('已参考 1 条搜索记录')).toBeInTheDocument();
    expect(within(assistant).getByRole('button', { name: '怎样判断论文是否可靠？' })).toBeInTheDocument();
    fireEvent.change(within(assistant).getByRole('textbox', { name: '向 AI 提问' }), { target: { value: '这和租房隔音有什么关系？' } });
    fireEvent.click(within(assistant).getByRole('button', { name: '发送问题' }));

    expect(await within(assistant).findByText('当前简报没有覆盖这个问题，需要补充具体条件。')).toBeInTheDocument();
    expect(within(assistant).getByText('未找到相关文章，答案由AI思考得出')).toBeInTheDocument();
  });

  it('labels a generated brief as a real Zhihu online search result', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const onlineQuestion = '夜景拍摄时应该如何选择镜头？';
    const onlineBrief = {
      ...bundledCases[0],
      id: 'online-night-lens',
      shortTitle: '夜景镜头',
      question: onlineQuestion,
      mode: 'ONLINE',
      modeLabel: '知乎在线检索'
    };
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/brief')) return { ok: true, json: async () => ({ ok: true, mode: 'ONLINE', data: onlineBrief }) };
      if (url === '/api/cases') return { ok: true, json: async () => bundledCases };
      return { ok: true, json: async () => ({ boards: [] }) };
    }));
    render(<App />);

    fireEvent.change(screen.getByRole('textbox', { name: '输入问题' }), { target: { value: onlineQuestion } });
    fireEvent.click(screen.getByRole('button', { name: '生成简报' }));

    expect(await screen.findByText('知乎在线检索')).toBeInTheDocument();
    expect(screen.queryByText('固定整理')).not.toBeInTheDocument();
  });

  it('opens the evidence panel for the active case', async () => {
    renderApp();

    expect(screen.getAllByText('适配度')).toHaveLength(4);
    expect(screen.getAllByText('可信度')).toHaveLength(4);
    expect(screen.getAllByRole('meter')).toHaveLength(8);
    expect(screen.getByText('80分 · 中')).toBeInTheDocument();
    expect(screen.queryByText('80% · 中')).not.toBeInTheDocument();
    expect(screen.getAllByText('AI 判断 40%')).toHaveLength(4);
    expect(screen.getAllByText('评论反馈 30%')).toHaveLength(4);
    expect(screen.getAllByText('收藏指标 20%')).toHaveLength(4);
    expect(screen.getAllByText('分享指标 10%')).toHaveLength(4);
    expect(screen.getAllByText(/贡献 /)).toHaveLength(16);
    const credibilityTooltips = screen.getAllByRole('tooltip', { hidden: true });
    expect(credibilityTooltips).toHaveLength(4);
    expect(credibilityTooltips[0]).toHaveClass('bottom-[calc(100%+.55rem)]');
    expect(credibilityTooltips[0]).not.toHaveClass('top-[calc(100%+.55rem)]');
    const credibilityTrigger = screen.getByLabelText('可信度 80分，悬停查看评分构成');
    credibilityTrigger.focus();
    expect(credibilityTrigger).toHaveFocus();
    fireEvent.click(screen.getAllByRole('button', { name: '查看依据' })[0]);
    expect(await screen.findByRole('heading', { name: '原文依据' })).toBeInTheDocument();
    expect(screen.getAllByText(/自己摄影初期的十几万张照片/).length).toBeGreaterThan(0);
  });

  it('saves an answer into the My favorites list', async () => {
    renderApp();

    fireEvent.click(screen.getAllByRole('button', { name: /收藏答案：/ })[0]);
    expect(screen.getByTestId('profile-action-count')).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: /我的1/ }));
    expect(await screen.findByRole('heading', { name: '我的' })).toBeInTheDocument();
    const profile = screen.getByRole('dialog');
    const favoritesTab = within(profile).getByRole('tab', { name: /收藏 1/ });
    favoritesTab.focus();
    fireEvent.keyDown(favoritesTab, { key: 'Enter', code: 'Enter' });
    expect(within(profile).getByText(/24–200 mm 覆盖超过九成/)).toBeInTheDocument();
  });

  it('keeps search history out of the My navigation badge', () => {
    window.localStorage.setItem(USER_LIBRARY_KEY, JSON.stringify({
      ...emptyUserLibrary,
      history: [
        { id: 'search:first', question: '第一个搜索问题', searchedAt: '2026-11-28T06:00:00.000Z' },
        { id: 'search:second', question: '第二个搜索问题', searchedAt: '2026-11-28T06:10:00.000Z' }
      ]
    }));
    renderApp();

    expect(screen.getByRole('button', { name: '我的' })).toBeInTheDocument();
    expect(screen.queryByTestId('profile-action-count')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '我的' }));
    expect(within(screen.getByRole('dialog')).getByRole('tab', { name: '记录 2' })).toBeInTheDocument();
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

    expect(screen.getByRole('banner')).toHaveClass('fixed', 'inset-x-0', 'top-0');
    expect(screen.getByRole('main')).toHaveClass('pt-20');
    expect(screen.getByRole('button', { name: '我的' })).toHaveClass('h-11', 'sm:text-base');
    expect(screen.getByRole('heading', { name: /结论很快/ })).toBeInTheDocument();
    const navigation = screen.getByRole('navigation', { name: '主导航' });
    expect(within(navigation).getAllByRole('button')).toHaveLength(3);
    expect(within(navigation).getAllByRole('button').map(button => button.textContent)).toEqual(['搜索', '关键词探索', '热门探索']);
    expect(within(navigation).queryByRole('button', { name: /我的|道藏/ })).not.toBeInTheDocument();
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

  it('creates, expands, renames and deletes keyword exploration trees', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '关键词探索' }));

    expect(window.location.pathname).toBe('/keyword-explore');
    expect(screen.getByRole('heading', { name: '关键词探索' })).toBeInTheDocument();
    expect(screen.getByTestId('new-tree-form')).toHaveClass('xl:col-start-2');
    expect(screen.getByTestId('keyword-related-panel')).toHaveClass('lg:-mt-12');
    expect(screen.queryByRole('button', { name: '智能生成 5 个子词' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '探索树名称' })).not.toBeInTheDocument();
    const canvas = screen.getByTestId('keyword-tree-canvas');
    const treeViewport = within(canvas).getByTestId('keyword-tree-viewport');
    const treeStage = within(canvas).getByTestId('keyword-tree-fit-stage');
    expect(treeViewport).toHaveClass('overflow-hidden');
    expect(treeStage).toHaveAttribute('data-tree-scale', '1.000');
    fireEvent.wheel(treeViewport, { deltaY: -120, clientX: 160, clientY: 120 });
    expect(Number(treeStage.getAttribute('data-tree-zoom'))).toBeGreaterThan(1);
    fireEvent.click(within(canvas).getByRole('button', { name: '重置树缩放' }));
    expect(treeStage).toHaveAttribute('data-tree-zoom', '1.000');
    const initialKeywordNodes = within(canvas).getAllByTestId('keyword-node');
    expect(initialKeywordNodes).toHaveLength(6);
    expect(initialKeywordNodes.find(node => node.getAttribute('data-keyword-depth') === '0')).toHaveClass('keyword-node-root');
    const unvisitedTravelNode = within(canvas).getByRole('button', { name: /旅行镜头/ });
    expect(unvisitedTravelNode).toHaveClass('keyword-node-unvisited');
    fireEvent.mouseEnter(unvisitedTravelNode);
    expect(unvisitedTravelNode).toHaveClass('keyword-node-unvisited');
    fireEvent.click(unvisitedTravelNode);
    expect(unvisitedTravelNode).not.toHaveClass('keyword-node-unvisited');
    expect(JSON.parse(window.localStorage.getItem(KEYWORD_VISITED_NODES_KEY) || '[]')).toHaveLength(2);
    const initialRelatedPanel = screen.getByRole('complementary', { name: '关键词关联内容' });
    expect(within(initialRelatedPanel).getAllByRole('link').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByRole('textbox', { name: '输入根关键词' }), { target: { value: '咖啡' } });
    fireEvent.click(screen.getByRole('button', { name: '新建探索树' }));
    expect(screen.getByRole('button', { name: /咖啡根词：咖啡/ })).toBeInTheDocument();
    expect(within(canvas).getAllByTestId('keyword-node')).toHaveLength(6);
    expect(within(screen.getByRole('complementary', { name: '关键词关联内容' })).getAllByRole('link').length).toBeGreaterThan(0);

    const caffeineNode = within(canvas).getByRole('button', { name: /咖啡因/ });
    fireEvent.mouseEnter(caffeineNode);
    const relatedPanel = screen.getByRole('complementary', { name: '关键词关联内容' });
    expect(within(relatedPanel).getByRole('heading', { name: '咖啡因' })).toBeInTheDocument();
    expect(within(relatedPanel).getAllByRole('link').length).toBeGreaterThan(0);

    fireEvent.change(within(relatedPanel).getByRole('textbox', { name: '自定义子词' }), { target: { value: '手冲' } });
    fireEvent.click(within(relatedPanel).getByRole('button', { name: '添加自定义子词' }));
    expect(within(canvas).getByRole('button', { name: /手冲/ })).toBeInTheDocument();

    const longKeyword = '不同对象的日常护理注意事项';
    fireEvent.change(within(relatedPanel).getByRole('textbox', { name: '自定义子词' }), { target: { value: longKeyword } });
    fireEvent.click(within(relatedPanel).getByRole('button', { name: '添加自定义子词' }));
    const longKeywordLabel = within(within(canvas).getByRole('button', { name: new RegExp(longKeyword) })).getByText(longKeyword);
    expect(window.getComputedStyle(longKeywordLabel).whiteSpace).toBe('normal');
    expect(window.getComputedStyle(longKeywordLabel).textOverflow).toBe('clip');

    fireEvent.click(screen.getByRole('button', { name: '重命名探索树：咖啡' }));
    fireEvent.change(screen.getByRole('textbox', { name: '重命名探索树：咖啡' }), { target: { value: '咖啡知识图谱' } });
    fireEvent.click(screen.getByRole('button', { name: '保存探索树名称：咖啡' }));
    expect(screen.getByText('咖啡知识图谱')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(KEYWORD_TREES_KEY) || '[]')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: '隐藏探索树侧边栏' }));
    expect(screen.getByRole('button', { name: '显示探索树侧边栏' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '显示探索树侧边栏' }));
    fireEvent.click(screen.getByRole('button', { name: '删除探索树：咖啡知识图谱' }));
    expect(screen.queryByText('咖啡知识图谱')).not.toBeInTheDocument();
  });

  it('searches Zhihu with every keyword from the selected node path', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const onlineSources = Array.from({ length: 10 }, (_, index) => ({
      contentId: `path-${index}`,
      title: `旅行镜头路径结果 ${index + 1}`,
      url: `https://www.zhihu.com/question/path-${index}`,
      authorName: `知乎作者 ${index + 1}`,
      contentType: '回答',
      rankingScore: 100 - index
    }));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === '/api/search') {
        return { ok: true, json: async () => ({ ok: true, sources: onlineSources }) };
      }
      return { ok: true, json: async () => bundledCases };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '关键词探索' }));
    const canvas = screen.getByTestId('keyword-tree-canvas');
    fireEvent.mouseEnter(within(canvas).getByRole('button', { name: /旅行镜头/ }));

    await waitFor(() => {
      const pathRequest = fetchMock.mock.calls.find(([input, init]) => {
        if (String(input) !== '/api/search') return false;
        return JSON.parse(String(init?.body || '{}')).query === '旅行摄影 旅行镜头';
      });
      expect(pathRequest).toBeTruthy();
      expect(JSON.parse(String(pathRequest?.[1]?.body))).toMatchObject({ query: '旅行摄影 旅行镜头', count: 10 });
    });

    const relatedPanel = screen.getByRole('complementary', { name: '关键词关联内容' });
    expect(await within(relatedPanel).findByText('知乎结果 · 旅行摄影 旅行镜头')).toBeInTheDocument();
    expect(within(relatedPanel).getAllByRole('link')).toHaveLength(5);
    fireEvent.click(within(relatedPanel).getByRole('button', { name: '探索更多' }));
    expect(within(relatedPanel).getAllByRole('link')).toHaveLength(10);
    expect(within(relatedPanel).getByText('到底线了')).toBeInTheDocument();
  });

  it('keeps multiple predicted branches and toggles each subtree independently', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '关键词探索' }));

    const canvas = screen.getByTestId('keyword-tree-canvas');
    const hikingNode = within(canvas).getByRole('button', { name: /徒步负重/ });
    expect(within(canvas).queryByRole('menu', { name: '徒步负重子树显示设置', hidden: true })).not.toBeInTheDocument();
    fireEvent.mouseEnter(hikingNode);
    expect(within(canvas).queryByRole('menu', { name: '徒步负重子树显示设置', hidden: true })).not.toBeInTheDocument();
    fireEvent.click(hikingNode);
    expect(within(canvas).getByRole('button', { name: /器材重量/ })).toBeInTheDocument();
    expect(within(canvas).getByRole('menu', { name: '徒步负重子树显示设置', hidden: true })).toBeInTheDocument();

    fireEvent.click(within(canvas).getByRole('button', { name: /旅行镜头/ }));
    expect(within(canvas).getByRole('button', { name: /焦段覆盖/ })).toBeInTheDocument();

    fireEvent.click(within(canvas).getByRole('button', { name: /城市漫步/ }));
    expect(within(canvas).getByRole('button', { name: /焦段覆盖/ })).toBeInTheDocument();
    expect(within(canvas).getByRole('button', { name: /街头摄影/ })).toBeInTheDocument();

    const travelMenu = within(canvas).getByRole('menu', { name: '旅行镜头子树显示设置', hidden: true });
    expect(travelMenu).toHaveClass('keyword-node-menu-light', 'keyword-node-menu-compact', 'keyword-node-menu-hover-stable');
    const hideSubtree = within(travelMenu).getByRole('menuitem', { name: '隐藏子树', hidden: true });
    const showSubtree = within(travelMenu).getByRole('menuitem', { name: '展现子树', hidden: true });
    const deleteSubtree = within(travelMenu).getByRole('menuitem', { name: '删除子树', hidden: true });
    expect(hideSubtree).toBeEnabled();
    expect(showSubtree).toBeDisabled();
    fireEvent.click(hideSubtree);
    expect(within(canvas).queryByRole('button', { name: /焦段覆盖/ })).not.toBeInTheDocument();
    expect(within(canvas).getByRole('button', { name: /街头摄影/ })).toBeInTheDocument();
    expect(hideSubtree).toBeDisabled();
    expect(showSubtree).toBeEnabled();
    fireEvent.click(showSubtree);
    expect(within(canvas).getByRole('button', { name: /焦段覆盖/ })).toBeInTheDocument();

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(deleteSubtree);
    expect(window.confirm).toHaveBeenCalledWith('确定删除“旅行镜头”下面的全部子词吗？');
    expect(within(canvas).queryByRole('button', { name: /焦段覆盖/ })).not.toBeInTheDocument();
    expect(within(canvas).queryByRole('menu', { name: '旅行镜头子树显示设置', hidden: true })).not.toBeInTheDocument();
    fireEvent.click(within(canvas).getByRole('button', { name: /旅行镜头/ }));
    expect(within(canvas).getByRole('button', { name: /焦段覆盖/ })).toBeInTheDocument();

    const levelOneNodes = Array.from(canvas.querySelectorAll<HTMLElement>('[data-keyword-depth="1"]'));
    const levelTwoNodes = Array.from(canvas.querySelectorAll<HTMLElement>('[data-keyword-depth="2"]'));
    expect(new Set(levelOneNodes.map(node => node.style.getPropertyValue('--keyword-font-size'))).size).toBe(1);
    expect(new Set(levelTwoNodes.map(node => node.style.getPropertyValue('--keyword-font-size'))).size).toBe(1);
    expect(Number.parseFloat(levelTwoNodes[0].style.getPropertyValue('--keyword-font-size'))).toBeLessThan(Number.parseFloat(levelOneNodes[0].style.getPropertyValue('--keyword-font-size')));
  });

  it('hides unused recommendations and reveals only one requested child level', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: '关键词探索' }));

    const canvas = screen.getByTestId('keyword-tree-canvas');
    fireEvent.click(within(canvas).getByRole('button', { name: /旅行镜头/ }));
    fireEvent.click(within(canvas).getByRole('button', { name: /焦段覆盖/ }));
    expect(within(canvas).getByRole('button', { name: /核心原理/ })).toBeInTheDocument();

    const toggle = within(canvas).getByTestId('unused-node-toggle');
    expect(toggle).toHaveTextContent('隐藏未用节点');
    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent('显示全部节点');
    expect(within(canvas).getAllByTestId('keyword-node')).toHaveLength(3);
    expect(within(canvas).queryByRole('button', { name: /城市漫步/ })).not.toBeInTheDocument();
    expect(within(canvas).queryByRole('button', { name: /核心原理/ })).not.toBeInTheDocument();

    const travelMenu = within(canvas).getByRole('menu', { name: '旅行镜头子树显示设置', hidden: true });
    fireEvent.click(within(travelMenu).getByRole('menuitem', { name: '展现子树', hidden: true }));
    expect(within(canvas).getByRole('button', { name: /镜头重量/ })).toBeInTheDocument();
    expect(within(canvas).queryByRole('button', { name: /核心原理/ })).not.toBeInTheDocument();

    const focalMenu = within(canvas).getByRole('menu', { name: '焦段覆盖子树显示设置', hidden: true });
    fireEvent.click(within(focalMenu).getByRole('menuitem', { name: '展现子树', hidden: true }));
    expect(within(canvas).getByRole('button', { name: /核心原理/ })).toBeInTheDocument();
  });
});
