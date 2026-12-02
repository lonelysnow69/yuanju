import { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  BellRing,
  BookOpenText,
  Bookmark,
  BookmarkCheck,
  CircleHelp,
  CircleAlert,
  Clock3,
  Coffee,
  Compass,
  FileSearch,
  Fingerprint,
  Flame,
  Headphones,
  History,
  Link2,
  LoaderCircle,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Telescope,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { KeywordExplorer } from '@/components/KeywordExplorer';
import { AiAssistantPanel } from '@/components/AiAssistantPanel';
import { FunExploreScene, FunKeywordScene, FunSearchScene } from '@/components/FunMode';
import { UsageGuideDialog } from '@/components/UsageGuideDialog';
import { ZhihuLogin } from '@/components/ZhihuLogin';
import { cn } from '@/lib/utils';
import {
  BriefClaim,
  BriefStatus,
  PresetBrief,
  bundledCases,
  findExactPresetBrief,
  findPresetBrief,
  generatePresetBrief,
  loadPresetBriefs,
  resolveClaimMetrics
} from '@/lib/caseData';
import {
  ExploreData,
  createSeedExploreData,
  loadExploreData,
  recordExploreSearch,
  summarizeExploreIntents
} from '@/lib/explore';
import {
  RecentSearchItem,
  attachRecentSearchCase,
  loadRecentSearches,
  recentSearchId,
  recordRecentSearch,
  saveRecentSearches
} from '@/lib/recentSearches';
import {
  AuthorUpdate,
  FavoriteItem,
  UserLibrary,
  detectAuthorUpdates,
  emptyUserLibrary,
  loadUserLibrary,
  markAuthorUpdatesSeen,
  recordSearch,
  saveUserLibrary,
  toggleFavorite,
  toggleFollow
} from '@/lib/userLibrary';
import { AiSummary, generateAiSummary } from '@/lib/aiSummary';
import { buildFollowUpQuestions } from '@/lib/followUpQuestions';
import { topicTagForQuestion } from '@/lib/topicTags';

const statusStyle: Record<BriefStatus, { label: string; className: string; dot: string }> = {
  QUOTE: { label: '原文陈述', className: 'border-emerald-200 bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  SUMMARY: { label: '简报归纳', className: 'border-indigo-200 bg-indigo-50 text-indigo-800', dot: 'bg-indigo-500' },
  UNSTATED: { label: '资料未说明', className: 'border-amber-200 bg-amber-50 text-amber-900', dot: 'bg-amber-500' },
  UNVERIFIED: { label: '依据待核实', className: 'border-rose-200 bg-rose-50 text-rose-800', dot: 'bg-rose-500' }
};

const caseThemes: Record<string, { base: string; panel: string; accent: string; glow: string }> = {
  'lens-selection': { base: '#151722', panel: '#242631', accent: '#818cf8', glow: 'rgba(129,140,248,.35)' },
  'battery-charging': { base: '#0d2925', panel: '#173a35', accent: '#5eead4', glow: 'rgba(45,212,191,.3)' },
  'caffeine-sleep': { base: '#352018', panel: '#493027', accent: '#fbbf24', glow: 'rgba(251,191,36,.3)' },
  'safe-listening': { base: '#17233c', panel: '#223253', accent: '#60a5fa', glow: 'rgba(96,165,250,.32)' }
};

const deckThemes = [
  caseThemes['lens-selection'],
  caseThemes['battery-charging'],
  caseThemes['caffeine-sleep'],
  caseThemes['safe-listening']
];

const caseIcons = {
  'lens-selection': Telescope,
  'battery-charging': BatteryCharging,
  'caffeine-sleep': Coffee,
  'safe-listening': Headphones
} as const;

const delay = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));

type AppPage = 'search' | 'explore' | 'keywords';
type VisualMode = 'minimal' | 'fun';

const VISUAL_MODE_KEY = 'qian-ti-visual-mode-v1';

const pagePaths: Record<AppPage, string> = { search: '/', explore: '/explore', keywords: '/keyword-explore' };

function pageFromPath(pathname: string): AppPage {
  if (pathname.endsWith('/keyword-explore')) return 'keywords';
  if (pathname.endsWith('/explore')) return 'explore';
  return 'search';
}

function formatSavedTime(value: string) {
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

function MetricGauge({ label, score, level, basis, tone, factors }: { label: string; score: number; level: string; basis: string; tone: 'indigo' | 'emerald'; factors?: ReturnType<typeof resolveClaimMetrics>['credibility']['factors'] }) {
  const toneStyle = tone === 'indigo'
    ? { text: 'text-indigo-700', track: 'bg-indigo-100', fill: 'bg-indigo-500' }
    : { text: 'text-emerald-700', track: 'bg-emerald-100', fill: 'bg-emerald-500' };
  const unit = factors ? '分' : '%';
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5',
        factors && 'group/credibility relative cursor-help outline-none transition hover:border-emerald-200 focus-visible:border-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-200'
      )}
      tabIndex={factors ? 0 : undefined}
      aria-label={factors ? `${label} ${score}分，悬停查看评分构成` : undefined}
    >
      <div className="flex items-center justify-between gap-1 text-xs sm:text-sm">
        <span className="whitespace-nowrap font-semibold text-slate-700">{label}</span>
        <span className={cn('whitespace-nowrap font-semibold tabular-nums', toneStyle.text)}>{score}{unit} · {level}</span>
      </div>
      <div className={cn('mt-2 h-1.5 overflow-hidden rounded-full', toneStyle.track)} role="meter" aria-label={`${label} ${score}${unit}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
        <div className={cn('h-full rounded-full transition-[width] duration-500', toneStyle.fill)} style={{ width: `${score}%` }} />
      </div>
      <span className="mt-2 block text-xs leading-5 text-slate-500">{basis}</span>
      {factors && (
        <div
          className="invisible absolute bottom-[calc(100%+.55rem)] right-0 z-40 w-72 max-w-[calc(100vw-3rem)] translate-y-1 scale-[.98] rounded-2xl border border-slate-300/80 bg-slate-200/95 p-3 opacity-0 shadow-[0_18px_45px_rgba(15,23,42,.22)] backdrop-blur transition duration-200 group-hover/credibility:visible group-hover/credibility:translate-y-0 group-hover/credibility:scale-100 group-hover/credibility:opacity-100 group-focus-within/credibility:visible group-focus-within/credibility:translate-y-0 group-focus-within/credibility:scale-100 group-focus-within/credibility:opacity-100"
          role="tooltip"
          aria-label="可信度评分构成"
        >
          <span className="absolute -bottom-1.5 right-9 h-3 w-3 rotate-45 border-b border-r border-slate-300/80 bg-slate-200" />
          <div className="flex items-center justify-between gap-3 px-1 pb-2">
            <strong className="text-sm text-slate-800">可信度构成</strong>
            <span className="text-xs text-slate-500">加权后 {score}分</span>
          </div>
          <div className="grid grid-cols-2 gap-2" aria-label="可信度加权明细">
            {factors.map(factor => (
              <div key={factor.key} className={cn('rounded-xl border border-white/70 px-2.5 py-2', factor.available ? 'bg-white/60' : 'bg-slate-300/45')}>
                <span className="block whitespace-nowrap text-xs font-medium text-slate-500">
                  {factor.label} {factor.available ? `${Math.round(factor.weight * 100)}%` : '暂不可用'}
                </span>
                {factor.available ? (
                  <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                    <strong className="text-sm text-slate-900">{factor.score}分</strong>
                    <span className="text-xs text-slate-500">贡献 {factor.contribution}</span>
                  </div>
                ) : (
                  <strong className="mt-1 block text-sm text-slate-500">暂无官方数据</strong>
                )}
                {factor.rawLabel && <span className="mt-1 block text-[11px] leading-4 text-slate-500">{factor.rawLabel}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type DeckItem = {
  id: string;
  question: string;
  brief: PresetBrief | null;
  topicTag: string;
};

type CaseDeckProps = {
  items: DeckItem[];
  activeId?: string;
  onSelect: (item: DeckItem) => void;
};

function CaseDeck({ items, activeId, onSelect }: CaseDeckProps) {
  const [expanded, setExpanded] = useState(false);
  const [frontHovered, setFrontHovered] = useState(false);
  const [frontId, setFrontId] = useState(() => activeId || items[0]?.id || '');

  useEffect(() => {
    if (activeId && items.some(item => item.id === activeId)) setFrontId(activeId);
  }, [activeId]);

  useEffect(() => {
    setFrontId(current => items.some(item => item.id === current) ? current : (items[0]?.id || ''));
  }, [items]);

  const orderedItems = useMemo(() => {
    const front = items.find(item => item.id === frontId);
    return front ? [front, ...items.filter(item => item.id !== frontId)] : items;
  }, [frontId, items]);
  const themeSlotById = useMemo(() => new Map(items.map((item, index) => [item.id, index % deckThemes.length])), [items]);

  function transformFor(index: number) {
    if (!expanded) {
      const scale = index === 0 && frontHovered ? 1.025 : 1 - index * 0.025;
      return `translate3d(${-index * 16}px, ${-index * 14}px, 0) rotate(${-index * 1.1}deg) scale(${scale})`;
    }
    const fan = [
      [-92, 24, -9],
      [-28, -18, -3],
      [38, -14, 4],
      [102, 26, 10]
    ][index] ?? [0, 0, 0];
    return `translate3d(${fan[0]}px, ${fan[1]}px, 0) rotate(${fan[2]}deg) scale(.78)`;
  }

  return (
    <div
      className="relative mx-auto h-[29rem] w-full max-w-[36rem] sm:h-[31rem]"
      onMouseLeave={() => { setExpanded(false); setFrontHovered(false); }}
      data-testid="case-deck"
    >
      {orderedItems.map((item, index) => {
        const themeSlot = themeSlotById.get(item.id) ?? 0;
        const theme = deckThemes[themeSlot];
        const Icon = item.brief ? (caseIcons[item.brief.id as keyof typeof caseIcons] ?? BookOpenText) : Search;
        const rows = item.brief
          ? item.brief.claims.slice(0, 3).map(claim => ({ id: claim.id, title: claim.title, status: claim.status }))
          : [
              { id: 'saved', title: '已加入最近四次搜索', status: 'RECENT' },
              { id: 'pending', title: '在线资料接入后可生成独立简报', status: 'PENDING' },
              { id: 'retry', title: '点击卡片可再次尝试搜索', status: 'RETRY' }
            ];
        return (
          <button
            key={item.id}
            type="button"
            className={cn(
              'absolute left-1/2 top-5 h-[25.5rem] w-[calc(100%-3rem)] -translate-x-1/2 overflow-hidden rounded-[2rem] border p-5 text-left text-white shadow-[0_30px_75px_rgba(22,24,40,.26)] outline-none transition-[transform,width,box-shadow] duration-500 ease-[cubic-bezier(.22,1,.36,1)] focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-4 sm:h-[27rem] sm:p-7',
              expanded && 'w-[78%] shadow-[0_22px_50px_rgba(15,23,42,.2)]'
            )}
            style={{
              background: theme.base,
              borderColor: `${theme.accent}45`,
              transform: `translateX(-50%) ${transformFor(index)}`,
              zIndex: expanded ? index + 10 : 30 - index,
              transformOrigin: '50% 92%'
            }}
            onMouseEnter={() => {
              if (index === 0 && !expanded) setFrontHovered(true);
              if (index > 0) setExpanded(true);
            }}
            onFocus={() => index > 0 && setExpanded(true)}
            onClick={() => {
              if (expanded || item.id !== frontId) {
                setFrontId(item.id);
                setExpanded(false);
                setFrontHovered(false);
                return;
              }
              onSelect(item);
              setExpanded(false);
              setFrontHovered(false);
            }}
            aria-label={`打开案例：${item.question}`}
            aria-pressed={item.id === frontId}
            data-theme-slot={themeSlot}
          >
            <div className="absolute -right-16 -top-16 h-44 w-44 rounded-full blur-3xl" style={{ background: theme.glow }} />
            <div className="relative flex h-full flex-col">
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold">
                  <Icon className="h-4 w-4" style={{ color: theme.accent }} />{item.topicTag}
                </span>
                <span className="text-sm font-medium tracking-[.14em] text-white/40">{item.brief?.category ?? '等待资料'}</span>
              </div>
              <h2 className="mt-7 max-w-md text-[1.75rem] font-semibold leading-[1.18] tracking-[-.04em] sm:text-[2rem]">{item.question}</h2>
              <div className="mt-7 space-y-2.5">
                {rows.map(row => (
                  <div key={row.id} className="flex items-center gap-3 rounded-2xl border border-white/10 p-3.5" style={{ background: theme.panel }}>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: theme.accent }} />
                    <span className="min-w-0 flex-1 truncate text-sm text-white/85">{row.title}</span>
                    <span className="hidden text-xs font-semibold tracking-wide text-white/40 sm:block">{row.status}</span>
                  </div>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-4 text-sm text-white/45">
                <span>{item.brief ? `${item.brief.sourceCount} 个来源 · ${item.brief.claims.length} 条断言` : '0 个来源 · 等待生成'}</span>
                <span className="flex items-center gap-1.5">{item.brief ? <ShieldCheck className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}{item.brief ? '可核对' : '已记录'}</span>
              </div>
            </div>
          </button>
        );
      })}
      <div className="absolute bottom-0 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-white bg-white/90 px-4 py-2 text-sm text-slate-500 shadow-sm backdrop-blur">
        {expanded ? '点击卡片置顶，再次点击查看简报' : '点击最前方卡片查看简报'}
      </div>
    </div>
  );
}

function App() {
  const [page, setPage] = useState<AppPage>(() => pageFromPath(window.location.pathname));
  const [visualMode, setVisualMode] = useState<VisualMode>(() => window.localStorage.getItem(VISUAL_MODE_KEY) === 'fun' ? 'fun' : 'minimal');
  const [cases, setCases] = useState<PresetBrief[]>(bundledCases);
  const [brief, setBrief] = useState<PresetBrief>(bundledCases[0]);
  const [question, setQuestion] = useState('');
  const [activeFocus, setActiveFocus] = useState('all');
  const [selectedClaim, setSelectedClaim] = useState<BriefClaim | null>(null);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState('准备资料');
  const [error, setError] = useState<string | null>(null);
  const [library, setLibrary] = useState<UserLibrary>(emptyUserLibrary);
  const [libraryReady, setLibraryReady] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [usageGuideOpen, setUsageGuideOpen] = useState(false);
  const [profileTab, setProfileTab] = useState('history');
  const [authorUpdates, setAuthorUpdates] = useState<AuthorUpdate[]>([]);
  const [exploreData, setExploreData] = useState<ExploreData>(() => createSeedExploreData());
  const [activeExploreBoard, setActiveExploreBoard] = useState('all');
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(() => loadRecentSearches());
  const [activeDeckId, setActiveDeckId] = useState('');
  const [aiSummaryEnabled, setAiSummaryEnabled] = useState(false);
  const [aiSummary, setAiSummary] = useState<AiSummary | null>(null);
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState<string | null>(null);
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [summaryChatRequest, setSummaryChatRequest] = useState<{ id: string; summary: AiSummary; brief: PresetBrief } | null>(null);

  useEffect(() => {
    loadPresetBriefs()
      .then(data => {
        setCases(data);
        setBrief(current => data.find(item => item.id === current.id) ?? data[0]);
      })
      .catch(() => setCases(bundledCases));
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPage(pageFromPath(window.location.pathname));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const stored = loadUserLibrary();
    setLibrary(stored);
    setAuthorUpdates(detectAuthorUpdates(stored, bundledCases));
    setLibraryReady(true);
  }, []);

  useEffect(() => {
    loadExploreData().then(setExploreData);
  }, []);

  useEffect(() => {
    if (libraryReady) setAuthorUpdates(detectAuthorUpdates(library, cases));
  }, [cases, library, libraryReady]);

  useEffect(() => {
    if (!aiSummaryEnabled) {
      setAiSummary(null);
      setAiSummaryError(null);
      setAiSummaryLoading(false);
      return;
    }
    let cancelled = false;
    setAiSummary(null);
    setAiSummaryError(null);
    setAiSummaryLoading(true);
    generateAiSummary(brief)
      .then(result => {
        if (!cancelled) setAiSummary(result);
      })
      .catch(caught => {
        if (!cancelled) setAiSummaryError(caught instanceof Error ? caught.message : 'AI 总结暂时无法生成');
      })
      .finally(() => {
        if (!cancelled) setAiSummaryLoading(false);
      });
    return () => { cancelled = true; };
  }, [aiSummaryEnabled, brief]);

  const visibleClaims = useMemo(
    () => brief.claims.filter(claim => activeFocus === 'all' || claim.focusId === activeFocus),
    [activeFocus, brief]
  );

  const selectedSource = selectedClaim
    ? brief.sources.find(source => source.id === selectedClaim.sourceId)
    : undefined;
  const isFollowingSelectedAuthor = selectedSource
    ? library.follows.some(item => item.author === selectedSource.author && item.provider === selectedSource.provider)
    : false;

  const statusCount = new Set(brief.claims.map(claim => claim.status)).size;
  const providerLabels = Array.from(new Set(brief.sources.map(source => source.provider)));
  const savedCount = library.favorites.length + library.follows.length;
  const profileLabel = visualMode === 'fun' ? '道藏' : '我的';
  const brandName = visualMode === 'fun' ? '问塔' : '原据';
  const deckItems = useMemo<DeckItem[]>(() => {
    const recentItems = recentSearches.map(item => {
      const matchedBrief = (item.caseId ? cases.find(candidate => candidate.id === item.caseId) : undefined)
        ?? findExactPresetBrief(item.question, cases)
        ?? null;
      return {
        id: item.id,
        question: item.question,
        brief: matchedBrief,
        topicTag: topicTagForQuestion(item.question, matchedBrief)
      };
    });
    const representedCases = new Set(recentItems.flatMap(item => item.brief ? [item.brief.id] : []));
    const defaults = cases
      .filter(item => !representedCases.has(item.id))
      .map(item => ({ id: `default:${item.id}`, question: item.question, brief: item, topicTag: item.shortTitle }));
    return [...recentItems, ...defaults].slice(0, 4);
  }, [cases, recentSearches]);
  const selectedExploreBoard = exploreData.boards.find(board => board.id === activeExploreBoard) ?? exploreData.boards[0];
  const exploreSplitAt = Math.ceil(selectedExploreBoard.items.length / 2);
  const exploreColumns = [selectedExploreBoard.items.slice(0, exploreSplitAt), selectedExploreBoard.items.slice(exploreSplitAt)].filter(column => column.length);
  const exploreIntentSummary = summarizeExploreIntents(selectedExploreBoard.items);
  const exploreIntentTotal = Math.max(1, selectedExploreBoard.items.length);
  const exploreIntentColors = ['#818cf8', '#22d3ee', '#a3e635', '#fb923c'];
  const followUpQuestions = useMemo(() => buildFollowUpQuestions(brief), [brief]);
  let exploreIntentCursor = 0;
  const exploreIntentGradient = `conic-gradient(${exploreIntentSummary.map((intent, index) => {
    const start = exploreIntentCursor;
    exploreIntentCursor += intent.count / exploreIntentTotal * 100;
    return `${exploreIntentColors[index]} ${start}% ${exploreIntentCursor}%`;
  }).join(', ')}, rgba(255,255,255,.08) ${exploreIntentCursor}% 100%)`;

  function navigateTo(nextPage: AppPage) {
    if (window.location.protocol !== 'file:' && window.location.pathname !== pagePaths[nextPage]) {
      window.history.pushState({}, '', pagePaths[nextPage]);
    }
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function changeVisualMode(nextMode: VisualMode) {
    setVisualMode(nextMode);
    window.localStorage.setItem(VISUAL_MODE_KEY, nextMode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showBriefSection() {
    if (window.location.protocol !== 'file:' && window.location.pathname !== pagePaths.search) {
      window.history.pushState({}, '', pagePaths.search);
    }
    setPage('search');
    window.setTimeout(() => {
      document.getElementById('brief')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  function updateLibrary(next: UserLibrary) {
    setLibrary(next);
    saveUserLibrary(next);
  }

  function rememberRecentSearch(questionText: string, caseId: string | null) {
    const id = recentSearchId(questionText);
    setRecentSearches(current => {
      const next = recordRecentSearch(current, questionText, caseId);
      saveRecentSearches(next);
      return next;
    });
    setActiveDeckId(id);
  }

  function connectRecentSearchToCase(questionText: string, caseId: string) {
    setRecentSearches(current => {
      const next = attachRecentSearchCase(current, questionText, caseId);
      saveRecentSearches(next);
      return next;
    });
  }

  function toggleClaimFavorite(claim: BriefClaim) {
    updateLibrary(toggleFavorite(library, brief, claim));
  }

  function toggleSelectedAuthorFollow() {
    if (!selectedSource || selectedSource.provider !== '知乎') return;
    updateLibrary(toggleFollow(library, selectedSource.author, selectedSource.provider, cases));
  }

  function openFavorite(item: FavoriteItem) {
    const targetCase = cases.find(entry => entry.id === item.caseId);
    const targetClaim = targetCase?.claims.find(claim => claim.id === item.claimId);
    if (!targetCase || !targetClaim) return;
    selectCase(targetCase, true);
    setProfileOpen(false);
    window.setTimeout(() => setSelectedClaim(targetClaim), 180);
  }

  function dismissAuthorUpdates(openFollows = false) {
    const next = markAuthorUpdatesSeen(library, cases);
    updateLibrary(next);
    setAuthorUpdates([]);
    if (openFollows) {
      setProfileTab('follows');
      setProfileOpen(true);
    }
  }

  function selectCase(item: PresetBrief, showBrief = true) {
    setBrief(item);
    setQuestion(item.question);
    setActiveFocus('all');
    setSelectedClaim(null);
    setError(null);
    if (showBrief) showBriefSection();
  }

  function selectDeckItem(item: DeckItem) {
    setActiveDeckId(item.id);
    if (item.brief) {
      selectCase(item.brief);
      setQuestion(item.question);
      return;
    }
    prefillQuestion(item.question);
  }

  async function generateBrief(input: string) {
    const normalized = input.trim();
    if (!normalized) {
      setError('请先输入一个具体问题，或者从右侧案例中选择。');
      return;
    }
    rememberRecentSearch(normalized, findExactPresetBrief(normalized, cases)?.id ?? null);
    updateLibrary(recordSearch(library, normalized, cases));
    void recordExploreSearch(normalized).then(result => {
      if (result) setExploreData(result);
    });
    setLoading(true);
    setError(null);
    for (const nextStage of ['检索资料', '拆解问题', '核对引文', '整理简报']) {
      setStage(nextStage);
      await delay(170);
    }
    try {
      const result = await generatePresetBrief(normalized);
      setCases(current => {
        const existingIndex = current.findIndex(item => item.id === result.data.id);
        if (existingIndex < 0) return [result.data, ...current];
        if (current[existingIndex] === result.data) return current;
        return current.map((item, index) => index === existingIndex ? result.data : item);
      });
      connectRecentSearchToCase(normalized, result.data.id);
      selectCase(result.data, true);
      setQuestion(normalized);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '在线生成未完成');
    } finally {
      setLoading(false);
    }
  }

  function openActiveCase() {
    setQuestion(brief.question);
    setError(null);
    showBriefSection();
  }

  function prefillQuestion(questionText: string) {
    if (loading) return;
    setQuestion(questionText);
    setError(null);
    navigateTo('search');
    window.setTimeout(() => document.getElementById('question-input')?.focus(), 0);
  }

  function openSummaryInAssistant() {
    setAiAssistantOpen(true);
    if (aiSummary) setSummaryChatRequest({ id: `${brief.id}:${Date.now()}`, summary: aiSummary, brief });
  }

  return (
    <div className="min-h-screen overflow-x-hidden">
      {authorUpdates.length > 0 && (
        <div className="fixed right-4 top-20 z-[60] w-[calc(100%-2rem)] max-w-sm rounded-[1.5rem] border border-indigo-200 bg-white p-5 shadow-[0_24px_70px_rgba(30,41,59,.2)]" role="status" aria-label="作者更新提醒">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-indigo-600 text-white"><BellRing className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <strong className="block text-base">你关注的作者有资料更新</strong>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{authorUpdates.map(update => update.author).join('、')} · 共 {authorUpdates.reduce((total, update) => total + update.sources.length, 0)} 条</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2 pl-[3.25rem]">
            <Button size="sm" onClick={() => dismissAuthorUpdates(true)}>查看关注</Button>
            <Button size="sm" variant="ghost" onClick={() => dismissAuthorUpdates(false)}>稍后再说</Button>
          </div>
        </div>
      )}
      <header data-visual-mode={visualMode} className={cn('fixed inset-x-0 top-0 z-50 border-b shadow-[0_8px_28px_rgba(30,41,59,.06)] backdrop-blur-xl transition-colors', visualMode === 'fun' ? 'border-amber-200/20 bg-[#101a24]/90 text-amber-50' : 'border-white/70 bg-[#f6f7fb]/90')}>
        <div className="mx-auto grid h-20 max-w-[90rem] grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:px-5 md:px-8">
          <button type="button" className="flex items-center gap-3" aria-label={`${brandName}首页`} onClick={() => navigateTo('search')}>
            <span className={cn('grid h-11 w-11 place-items-center rounded-2xl text-white shadow-lg', visualMode === 'fun' ? 'bg-[linear-gradient(145deg,#c9903c,#6f421e)] shadow-amber-950/30' : 'bg-[#171821] shadow-indigo-950/10')}><Fingerprint className="h-5 w-5" /></span>
            <strong className="hidden text-lg tracking-tight sm:block">{brandName}</strong>
          </button>
          <div className="flex min-w-0 items-center justify-center gap-2 sm:gap-4">
            <div className={cn('mode-switch hidden items-center rounded-full border p-1 shadow-inner md:flex md:-translate-x-5', visualMode === 'fun' ? 'border-amber-300/20 bg-black/20' : 'border-slate-200 bg-white/70')} role="radiogroup" aria-label="页面风格模式">
              <button type="button" role="radio" aria-checked={visualMode === 'fun'} className={cn('rounded-full px-3 py-2 text-sm font-semibold transition', visualMode === 'fun' ? 'bg-amber-500/20 text-amber-100 shadow-sm' : 'text-slate-500 hover:text-slate-900')} onClick={() => changeVisualMode('fun')}>趣味模式</button>
              <button type="button" role="radio" aria-checked={visualMode === 'minimal'} className={cn('rounded-full px-3 py-2 text-sm font-semibold transition', visualMode === 'minimal' ? 'bg-[#171821] text-white shadow-sm' : 'text-amber-100/55 hover:text-amber-100')} onClick={() => changeVisualMode('minimal')}>简约模式</button>
            </div>
          <nav className={cn('flex items-center gap-1 rounded-full border p-1.5 shadow-[0_10px_30px_rgba(30,41,59,.08)]', visualMode === 'fun' ? 'border-amber-300/15 bg-black/20' : 'border-white bg-slate-100/80')} aria-label="主导航">
            {([['search', visualMode === 'fun' ? '问道塔' : '搜索'], ['keywords', visualMode === 'fun' ? '筑塔寻脉' : '关键词探索'], ['explore', visualMode === 'fun' ? '九霄问榜' : '热门探索']] as const).map(([target, label]) => (
              <button
                key={target}
                type="button"
                aria-current={page === target ? 'page' : undefined}
                className={cn('whitespace-nowrap rounded-full px-2.5 py-2.5 text-xs font-semibold transition sm:px-5 sm:text-base', page === target ? (visualMode === 'fun' ? 'bg-[linear-gradient(145deg,#d39a49,#7a461f)] text-amber-50 shadow-md shadow-amber-950/30' : 'bg-[#171821] text-white shadow-md shadow-slate-900/15') : (visualMode === 'fun' ? 'text-amber-100/55 hover:bg-white/5 hover:text-amber-50' : 'text-slate-500 hover:bg-white hover:text-slate-950'))}
                onClick={() => navigateTo(target)}
              >{label}</button>
            ))}
          </nav>
          </div>
          <div className="flex items-center justify-self-end gap-1">
            <Button variant="ghost" size="sm" aria-label="使用说明" className="h-11 rounded-xl px-3 text-sm font-semibold sm:px-4" onClick={() => setUsageGuideOpen(true)}><CircleHelp className="h-[1.1rem] w-[1.1rem] sm:mr-2" /><span className="hidden lg:inline">说明</span></Button>
            <ZhihuLogin />
            <Button variant="ghost" size="sm" aria-label={`${profileLabel}${savedCount || ''}`} className="relative h-11 rounded-xl px-3 text-sm font-semibold sm:px-4 sm:text-base" onClick={() => setProfileOpen(true)}><UserRound className="h-[1.1rem] w-[1.1rem] sm:mr-2" /><span className="hidden sm:inline">{profileLabel}</span>{savedCount > 0 && <span data-testid="profile-action-count" className="ml-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-indigo-600 px-1 text-[11px] text-white">{savedCount}</span>}</Button>
          </div>
        </div>
      </header>

      <main className="pt-20">
        {visualMode === 'fun' && page === 'search' && <FunSearchScene question={question} setQuestion={setQuestion} loading={loading} stage={stage} brief={brief} aiSummaryEnabled={aiSummaryEnabled} onToggleAi={() => setAiSummaryEnabled(enabled => !enabled)} onGenerate={generateBrief} onOpenAssistant={() => setAiAssistantOpen(true)} onToggleFavorite={toggleClaimFavorite} isFavorite={claim => library.favorites.some(item => item.caseId === brief.id && item.claimId === claim.id)} />}
        {visualMode === 'fun' && page === 'keywords' && <FunKeywordScene cases={cases} />}
        {visualMode === 'fun' && page === 'explore' && <FunExploreScene data={exploreData} board={selectedExploreBoard} onSelectBoard={setActiveExploreBoard} onQuestion={prefillQuestion} />}

        {visualMode === 'minimal' && page === 'search' && <section className="relative isolate min-h-[calc(100vh-5rem)] border-b border-border/70">
          <div className="hero-grid absolute inset-0 -z-20" />
          <div className="absolute -left-32 top-16 -z-10 h-80 w-80 rounded-full bg-violet-300/25 blur-3xl" />
          <div className="absolute -right-20 bottom-0 -z-10 h-96 w-96 rounded-full bg-lime-200/35 blur-3xl" />
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:px-8 md:py-20 lg:grid-cols-[.94fr_1.06fr] lg:items-center lg:py-24">
            <div>
              <Badge variant="outline" className="mb-7 border-indigo-200 bg-white/80 px-3 py-1.5 text-indigo-700"><Sparkles className="mr-1.5 h-3.5 w-3.5" />最近 4 次搜索动态更新</Badge>
              <h1 className="max-w-3xl text-5xl font-semibold leading-[1.04] tracking-[-0.065em] text-[#11131a] sm:text-6xl lg:text-7xl">结论很快，<br /><span className="text-indigo-600">前提要看清。</span></h1>
              <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-600 md:text-xl">输入问题，生成一份可以回到原文核对的简报。</p>

              <form className="mt-9 rounded-[1.7rem] border border-white/80 bg-white/90 p-2 shadow-lift backdrop-blur md:flex md:items-center md:gap-2" onSubmit={event => { event.preventDefault(); generateBrief(question); }}>
                <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
                  <Search className="h-5 w-5 shrink-0 text-slate-400" />
                  <Input id="question-input" value={question} onChange={event => setQuestion(event.target.value)} className="border-0 bg-transparent px-1 shadow-none focus:ring-0" placeholder="例如：手机整夜充电会伤电池吗？" aria-label="输入问题" />
                </div>
                <Button type="submit" size="lg" className="mt-2 w-full md:mt-0 md:w-auto" disabled={loading}>
                  {loading ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <FileSearch className="mr-2 h-4 w-4" />}{loading ? stage : '生成简报'}
                </Button>
              </form>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiSummaryEnabled}
                  aria-label="AI总结"
                  className="inline-flex items-center gap-2.5 rounded-full border border-white/90 bg-white/80 px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:border-indigo-200 hover:text-indigo-700"
                  onClick={() => setAiSummaryEnabled(enabled => !enabled)}
                >
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  <span>AI总结</span>
                  <span className={cn('relative h-6 w-11 rounded-full transition', aiSummaryEnabled ? 'bg-indigo-600' : 'bg-slate-200')} aria-hidden="true">
                    <span className={cn('absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition', aiSummaryEnabled ? 'left-6' : 'left-1')} />
                  </span>
                </button>
              </div>

              {error && (
                <div className="mt-4 flex max-w-2xl items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900" role="alert">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div><strong className="block">当前未生成新简报</strong>{error} <button className="font-semibold underline underline-offset-4" onClick={openActiveCase}>查看当前案例</button></div>
                </div>
              )}

            </div>

            <CaseDeck items={deckItems} activeId={activeDeckId} onSelect={selectDeckItem} />
          </div>
        </section>}

        {visualMode === 'minimal' && page === 'explore' && <section className="relative min-h-[calc(100vh-5rem)] overflow-hidden bg-[#171923] text-white" aria-label="探索热榜">
          <div className="absolute -left-32 top-12 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl" />
          <div className="absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
            <div className="grid gap-10 lg:grid-cols-[.72fr_1.28fr] lg:items-start">
              <div className="lg:sticky lg:top-28">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-500 text-white shadow-lg shadow-indigo-950/30"><Compass className="h-5 w-5" /></span>
                <h1 className="mt-6 max-w-md text-3xl font-semibold tracking-[-.045em] sm:text-5xl">大家最近都在寻找什么？</h1>
                <div className="mt-9 max-w-md overflow-hidden rounded-[1.75rem] border border-white/10 bg-white/[.045] p-5 shadow-[0_24px_60px_rgba(0,0,0,.12)]" role="region" aria-label="热门提问画像" data-testid="explore-intent-profile">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-medium uppercase tracking-[.18em] text-indigo-300">Question pulse</span>
                      <strong className="mt-1 block text-lg text-white/90">大家正在怎么问</strong>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/[.05] px-3 py-1 text-xs text-white/45">{selectedExploreBoard.label}</span>
                  </div>
                  <div className="mt-6 grid grid-cols-[8.5rem_1fr] items-center gap-6">
                    <div className="relative grid aspect-square place-items-center rounded-full p-3" style={{ background: exploreIntentGradient }} aria-label={`共分析 ${selectedExploreBoard.items.length} 个问题`}>
                      <div className="grid h-full w-full place-items-center rounded-full bg-[#1d1f29] text-center shadow-inner">
                        <div><strong className="block text-3xl tabular-nums">{selectedExploreBoard.items.length}</strong><span className="text-xs text-white/35">个问题</span></div>
                      </div>
                    </div>
                    <div className="space-y-3">
                      {exploreIntentSummary.map((intent, index) => (
                        <div key={intent.id} className="flex items-center gap-3">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: exploreIntentColors[index] }} />
                          <span className="min-w-0 flex-1 text-sm text-white/60">{intent.label}</span>
                          <strong className="text-sm tabular-nums text-white/85">{intent.count}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-6 border-t border-white/10 pt-4 text-sm leading-6 text-white/45">
                    当前最多的是 <strong className="font-semibold text-white/80">{exploreIntentSummary[0]?.label ?? '开放讨论'}</strong>，榜单会随新问题重新聚合。
                  </div>
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="探索分类榜单">
                  {exploreData.boards.map(board => (
                    <button
                      key={board.id}
                      type="button"
                      role="tab"
                      aria-selected={board.id === selectedExploreBoard.id}
                      className={cn(
                        'rounded-full border px-4 py-2 text-sm font-semibold transition',
                        board.id === selectedExploreBoard.id
                          ? 'border-white bg-white text-slate-950'
                          : 'border-white/10 bg-white/[.04] text-white/60 hover:border-white/25 hover:text-white'
                      )}
                      onClick={() => setActiveExploreBoard(board.id)}
                    >
                      {board.label}
                    </button>
                  ))}
                </div>

                <div className="mt-6 overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.04] p-3 shadow-[0_30px_80px_rgba(0,0,0,.18)] sm:p-5" role="tabpanel" aria-label={`${selectedExploreBoard.label}热榜`}>
                  <div className="mb-3 flex items-center justify-between gap-4 px-3 py-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white/80"><Flame className="h-4 w-4 text-orange-400" />{selectedExploreBoard.label}热榜</div>
                    <span className="text-xs text-white/35">最多展示 15 个问题</span>
                  </div>
                  <div className="grid gap-2 lg:grid-cols-2" role="list">
                    {exploreColumns.map((column, columnIndex) => (
                      <div key={`${selectedExploreBoard.id}-${columnIndex}`} className="space-y-2">
                        {column.map(item => (
                          <div key={item.id} role="listitem">
                            <button
                              type="button"
                              className="group flex min-h-[4.5rem] w-full items-center gap-4 rounded-2xl border border-transparent px-3 py-3 text-left transition hover:border-white/10 hover:bg-white/[.05] focus-visible:border-indigo-400 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60"
                              onClick={() => prefillQuestion(item.question)}
                              disabled={loading}
                              aria-label={`搜索热榜问题：${item.question}`}
                            >
                              <span className={cn(
                                'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-semibold tabular-nums',
                                item.rank <= 3 ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-950/30' : 'bg-white/[.06] text-white/45'
                              )}>{String(item.rank).padStart(2, '0')}</span>
                              <span className="min-w-0 flex-1">
                                <strong className="block text-[15px] leading-6 text-white/90 transition group-hover:text-white">{item.question}</strong>
                                {selectedExploreBoard.id === 'all' && <span className="mt-1 block text-xs text-white/35">{item.categoryLabel}</span>}
                              </span>
                            </button>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>}

        {visualMode === 'minimal' && page === 'keywords' && <KeywordExplorer cases={cases} />}

        {visualMode === 'minimal' && page === 'search' && <>
        <section id="brief" className="scroll-mt-20 min-h-[calc(100vh-5rem)] border-b border-border bg-white/65">
          <div className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
            <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <h1 className="text-3xl font-semibold tracking-[-.045em] sm:text-5xl">{brief.shortTitle}简报</h1>
              <div className="flex flex-wrap gap-2">
                {providerLabels.map(provider => <span key={provider} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600">{provider}</span>)}
              </div>
            </div>

            <Card className="overflow-hidden rounded-[2rem] border-slate-200 shadow-[0_24px_70px_rgba(30,41,59,.08)]">
              <div className="border-b border-border bg-white px-5 py-5 md:px-8 md:py-7">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-4">
                    <span className="mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><BookOpenText className="h-5 w-5" /></span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2"><Badge className="border-indigo-200 bg-indigo-50 text-indigo-700">{brief.modeLabel}</Badge><span className="text-sm text-muted-foreground">更新于 {brief.updatedAt}</span></div>
                      <h3 className="mt-2 text-xl font-semibold tracking-tight md:text-2xl">{brief.question}</h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:flex">
                    {[['来源', brief.sourceCount], ['断言', brief.claims.length], ['状态', statusCount]].map(([label, value]) => (
                      <div key={label} className="min-w-20 rounded-2xl bg-slate-50 px-4 py-3 text-center"><strong className="block text-xl">{value}</strong><span className="text-xs text-muted-foreground">{label}</span></div>
                    ))}
                  </div>
                </div>
              </div>

              {aiSummaryEnabled && (
                <button type="button" className="group w-full border-b border-indigo-100 bg-[linear-gradient(135deg,#f6f5ff_0%,#eef2ff_58%,#f8fafc_100%)] px-5 py-6 text-left transition hover:bg-[linear-gradient(135deg,#f0efff_0%,#e8edff_58%,#f4f7fb_100%)] md:px-8" aria-live="polite" data-testid="ai-summary-module" aria-label="在 AI 助手中继续追问总结" onClick={openSummaryInAssistant}>
                  <div className="flex items-start gap-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200"><Sparkles className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold text-slate-950">AI总结</h3><Badge variant="outline" className="border-indigo-200 bg-white/70 text-indigo-700">基于当前简报来源</Badge></div>
                        {aiSummary && <span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-semibold text-indigo-600 opacity-70 transition group-hover:opacity-100">点击继续追问</span>}
                      </div>
                      {aiSummaryLoading && <p className="mt-3 text-sm leading-7 text-slate-500">正在综合当前帖子与回答摘要…</p>}
                      {aiSummaryError && <p className="mt-3 text-sm leading-7 text-rose-700">{aiSummaryError}</p>}
                      {aiSummary && (
                        <div className="mt-3">
                          <p className="max-w-5xl text-base leading-8 text-slate-800">{aiSummary.overview}</p>
                          <p className="mt-4 text-xs text-slate-400">综合 {aiSummary.sourceCount} 个来源生成，结论仍需回到原文核对。</p>
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              )}

              <CardContent className="bg-[#fafbff] p-4 md:p-8">
                <Tabs value={activeFocus} onValueChange={setActiveFocus}>
                  <TabsList className="w-full justify-start overflow-x-auto bg-slate-100 md:w-auto">
                    {brief.focuses.map(focus => <TabsTrigger value={focus.id} key={focus.id}>{focus.label}</TabsTrigger>)}
                  </TabsList>
                  <TabsContent value={activeFocus}>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {visibleClaims.map(claim => {
                        const style = statusStyle[claim.status];
                        const isSaved = library.favorites.some(item => item.caseId === brief.id && item.claimId === claim.id);
                        const metrics = resolveClaimMetrics(claim);
                        return (
                          <article key={claim.id} className="group relative flex min-h-72 flex-col rounded-[1.6rem] border border-slate-200 bg-white p-5 transition duration-300 hover:z-20 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lift focus-within:z-20 md:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2 text-sm font-semibold"><span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-xs">{claim.author.slice(0, 1)}</span>{claim.author}</div>
                              <Badge variant="outline" className={style.className}><span className={cn('mr-1.5 h-1.5 w-1.5 rounded-full', style.dot)} />{claim.status} · {style.label}</Badge>
                            </div>
                            <h4 className="mt-6 text-xl font-semibold leading-8 tracking-[-.025em]">{claim.title}</h4>
                            <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted-foreground">{claim.context}</p>
                            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="回答评估">
                              <MetricGauge label="适配度" score={metrics.fit.score} level={metrics.fit.level} basis={metrics.fit.basis} tone="indigo" />
                              <MetricGauge label="可信度" score={metrics.credibility.score} level={metrics.credibility.level} basis={metrics.credibility.basis} tone="emerald" factors={metrics.credibility.factors} />
                            </div>
                            <div className="mt-auto flex items-end justify-between gap-4 border-t border-slate-100 pt-5">
                              <div><span className="block text-xs text-muted-foreground">依据形式</span><strong className="mt-1 block text-sm">{claim.evidenceForm}</strong></div>
                              <div className="flex items-center gap-2">
                                <Button variant="ghost" size="sm" className={cn(isSaved && 'bg-indigo-50 text-indigo-700')} onClick={() => toggleClaimFavorite(claim)} aria-label={`${isSaved ? '取消收藏' : '收藏答案'}：${claim.title}`}>
                                  {isSaved ? <BookmarkCheck className="mr-1.5 h-4 w-4" /> : <Bookmark className="mr-1.5 h-4 w-4" />}{isSaved ? '已收藏' : '收藏'}
                                </Button>
                                <Button variant="secondary" size="sm" onClick={() => setSelectedClaim(claim)}>查看依据</Button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="relative isolate overflow-hidden border-b border-border bg-[#f2f4fa] px-5 py-12 md:px-8 md:py-16" aria-label="猜你想问">
          <div className="hero-grid absolute inset-0 -z-20 opacity-45" />
          <div className="absolute -left-28 bottom-0 -z-10 h-72 w-72 rounded-full bg-indigo-300/25 blur-3xl" />
          <div className="absolute -right-24 top-0 -z-10 h-80 w-80 rounded-full bg-lime-200/30 blur-3xl" />
          <div className="mx-auto max-w-7xl overflow-hidden rounded-[2.5rem] border border-white/80 bg-white/75 p-4 shadow-[0_28px_80px_rgba(30,41,59,.1)] backdrop-blur sm:p-6 lg:grid lg:grid-cols-[.58fr_1.42fr] lg:gap-5 lg:p-7">
            <div className="relative flex min-h-56 overflow-hidden rounded-[2rem] bg-[linear-gradient(145deg,#20233a_0%,#4f46e5_100%)] p-7 text-white sm:p-9 lg:min-h-full lg:flex-col lg:justify-between">
              <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full border border-white/10 bg-white/[.06]" />
              <div className="absolute -bottom-16 left-16 h-44 w-44 rounded-full border border-white/10" />
              <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 shadow-lg shadow-indigo-950/20"><Telescope className="h-5 w-5" /></span>
              <div className="relative ml-6 self-center lg:ml-0 lg:mt-20 lg:self-auto">
                <h2 className="text-4xl font-semibold tracking-[-.055em] sm:text-5xl">猜你想问</h2>
                <div className="mt-5 flex gap-2" aria-hidden="true"><span className="h-1.5 w-12 rounded-full bg-white" /><span className="h-1.5 w-5 rounded-full bg-lime-300" /><span className="h-1.5 w-2 rounded-full bg-white/35" /></div>
              </div>
            </div>
            <div className="mt-4 space-y-3 lg:mt-0" data-testid="follow-up-list" data-question-count={followUpQuestions.length}>
              {followUpQuestions.map((item, index) => (
                <button
                  key={item.question}
                  type="button"
                  className="group relative grid min-h-28 w-full overflow-hidden rounded-[1.6rem] border border-slate-200/80 bg-white px-5 py-4 text-left shadow-sm transition duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-[0_18px_44px_rgba(79,70,229,.13)] sm:grid-cols-[3rem_1fr_auto] sm:items-center sm:gap-4 sm:px-6"
                  onClick={() => prefillQuestion(item.question)}
                  disabled={loading}
                >
                  <span className="absolute inset-y-0 left-0 w-1 bg-indigo-500 opacity-0 transition group-hover:opacity-100" />
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-sm font-semibold tabular-nums text-slate-500 transition duration-300 group-hover:bg-indigo-600 group-hover:text-white">{String(index + 1).padStart(2, '0')}</span>
                  <strong className="block text-base leading-7 tracking-[-.015em] text-slate-900 sm:text-lg">{item.question}</strong>
                  <span className="hidden rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white sm:block">问一问</span>
                </button>
              ))}
            </div>
          </div>
        </section>
        </>}
      </main>

      <footer className={cn(visualMode === 'fun' ? 'border-0 bg-[#07151b] text-amber-50' : 'border-t border-border bg-white')}>
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 py-6 md:px-8">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#171821] text-white"><Fingerprint className="h-4 w-4" /></span>
          <strong className={cn(visualMode === 'fun' ? 'text-amber-50' : 'text-slate-950')}>{brandName}</strong>
        </div>
      </footer>

      <AiAssistantPanel
        open={aiAssistantOpen}
        onOpenChange={setAiAssistantOpen}
        brief={brief}
        history={library.history}
        summaryRequest={summaryChatRequest}
        visualMode={visualMode}
      />

      <UsageGuideDialog open={usageGuideOpen} onOpenChange={setUsageGuideOpen} visualMode={visualMode} page={page} />

      <Sheet open={profileOpen} onOpenChange={setProfileOpen}>
        <SheetContent className="md:w-[36rem]">
          <div className="pr-12">
            <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-600 text-white"><UserRound className="h-5 w-5" /></span><div><SheetTitle>{visualMode === 'fun' ? '我的道藏' : '我的'}</SheetTitle><SheetDescription className="mt-0.5">{visualMode === 'fun' ? '收纳真正属于你的探索与典籍。' : '管理搜索记录、收藏内容与关注作者。'}</SheetDescription></div></div>
          </div>

          <Tabs value={profileTab} onValueChange={setProfileTab} className="mt-7">
            <TabsList className="grid w-full grid-cols-3 rounded-2xl">
              <TabsTrigger value="history"><History className="mr-1.5 h-4 w-4" />记录 {library.history.length}</TabsTrigger>
              <TabsTrigger value="favorites"><Bookmark className="mr-1.5 h-4 w-4" />收藏 {library.favorites.length}</TabsTrigger>
              <TabsTrigger value="follows"><UserCheck className="mr-1.5 h-4 w-4" />关注 {library.follows.length}</TabsTrigger>
            </TabsList>

            <TabsContent value="history">
              <div className="mb-4 rounded-2xl bg-slate-100 px-4 py-3 text-sm leading-6 text-slate-600">固定案例及案例关联问题不会计入这里。</div>
              {library.history.length ? <div className="space-y-3">
                {library.history.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start gap-3"><span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Clock3 className="h-4 w-4" /></span><div className="min-w-0 flex-1"><strong className="block text-sm leading-6">{item.question}</strong><span className="mt-1 block text-xs text-muted-foreground">{formatSavedTime(item.searchedAt)}</span></div></div>
                  <div className="mt-3 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => updateLibrary({ ...library, history: library.history.filter(entry => entry.id !== item.id) })} aria-label={`删除搜索记录：${item.question}`}><Trash2 className="mr-1.5 h-4 w-4" />删除</Button><Button size="sm" variant="secondary" onClick={() => { setQuestion(item.question); setProfileOpen(false); navigateTo('search'); }}>再次提问</Button></div>
                </article>)}
              </div> : <div className="rounded-3xl border border-dashed border-slate-300 p-9 text-center"><History className="mx-auto h-6 w-6 text-slate-400" /><strong className="mt-3 block">还没有个人搜索记录</strong><p className="mt-2 text-sm leading-6 text-muted-foreground">输入案例之外的问题后，会自动出现在这里。</p></div>}
            </TabsContent>

            <TabsContent value="favorites">
              {library.favorites.length ? <div className="space-y-3">
                {library.favorites.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3"><div><Badge variant="outline" className={statusStyle[item.status].className}>{statusStyle[item.status].label}</Badge><strong className="mt-3 block text-sm leading-6">{item.title}</strong><p className="mt-2 text-xs text-muted-foreground">{item.author} · {formatSavedTime(item.savedAt)}</p></div><BookmarkCheck className="h-5 w-5 shrink-0 text-indigo-600" /></div>
                  <div className="mt-4 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => updateLibrary({ ...library, favorites: library.favorites.filter(entry => entry.id !== item.id) })}>取消收藏</Button><Button size="sm" variant="secondary" onClick={() => openFavorite(item)}>查看答案</Button></div>
                </article>)}
              </div> : <div className="rounded-3xl border border-dashed border-slate-300 p-9 text-center"><Bookmark className="mx-auto h-6 w-6 text-slate-400" /><strong className="mt-3 block">收藏夹还是空的</strong><p className="mt-2 text-sm leading-6 text-muted-foreground">在断言卡片上点击收藏，答案会保存在这里。</p></div>}
            </TabsContent>

            <TabsContent value="follows">
              {library.follows.length ? <div className="space-y-3">
                {library.follows.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-100 font-semibold text-indigo-700">{item.author.slice(0, 1)}</span><div className="min-w-0 flex-1"><strong className="block">{item.author}</strong><p className="mt-1 text-sm text-muted-foreground">{item.provider} · 已记录 {item.knownSources.length} 篇资料</p></div><Button size="sm" variant="ghost" onClick={() => updateLibrary({ ...library, follows: library.follows.filter(entry => entry.id !== item.id) })}>取消关注</Button></div>
                </article>)}
              </div> : <div className="rounded-3xl border border-dashed border-slate-300 p-9 text-center"><UserPlus className="mx-auto h-6 w-6 text-slate-400" /><strong className="mt-3 block">还没有关注作者</strong><p className="mt-2 text-sm leading-6 text-muted-foreground">打开知乎来源的依据，即可关注对应作者。</p></div>}
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><strong className="block">更新提醒如何工作</strong>当前会在资料库出现新文章或版本变化时，于下次打开页面提醒。知乎实时发文监测需要等待授权接入。</div>
            </TabsContent>
          </Tabs>
        </SheetContent>
      </Sheet>

      <Sheet open={Boolean(selectedClaim)} onOpenChange={open => !open && setSelectedClaim(null)}>
        <SheetContent>
          {selectedClaim && (
            <>
              <div className="pr-12"><Badge variant="outline" className={statusStyle[selectedClaim.status].className}>{selectedClaim.status} · {statusStyle[selectedClaim.status].label}</Badge><SheetTitle className="mt-5">{selectedClaim.status === 'UNSTATED' ? '资料缺口' : '原文依据'}</SheetTitle><SheetDescription className="mt-2">核对作者、条件和来源版本，不把原文说法扩大为通用事实。</SheetDescription></div>
              <div className="mt-8"><p className="text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">断言</p><p className="mt-3 text-lg font-semibold leading-8">{selectedClaim.title}</p></div>
              {selectedClaim.digestSource && (
                <div className="mt-7 rounded-3xl border border-slate-200 bg-slate-50 p-5">
                  <p className="text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">内容总结 · {selectedClaim.digestSource}</p>
                  <p className="mt-3 text-sm leading-7 text-slate-700">{selectedClaim.context}</p>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">这段是对下方摘要的归纳，不是答主原话。</p>
                </div>
              )}
              <blockquote className="mt-7 rounded-3xl border border-indigo-100 bg-indigo-50/70 p-5 text-base leading-8 text-indigo-950"><Quote className="mb-3 h-5 w-5 text-indigo-500" />{selectedClaim.quote}</blockquote>
              <div className="mt-7 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">成立条件</p>
                {selectedClaim.conditions.map(condition => <div key={condition.label} className="grid gap-1 rounded-2xl border border-border bg-white p-4 sm:grid-cols-[7rem_1fr]"><span className="text-sm text-muted-foreground">{condition.label}</span><strong className="text-sm leading-6">{condition.value}</strong></div>)}
              </div>
              <div className="mt-7 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600"><strong className="block text-slate-900">来源定位</strong>{selectedClaim.location} · {selectedClaim.sourceVersion}</div>
              {selectedSource?.provider === '知乎' && (
                <Button variant="outline" className={cn('mt-4 w-full', isFollowingSelectedAuthor && 'border-indigo-200 bg-indigo-50 text-indigo-700')} onClick={toggleSelectedAuthorFollow}>
                  {isFollowingSelectedAuthor ? <UserCheck className="mr-2 h-4 w-4" /> : <UserPlus className="mr-2 h-4 w-4" />}{isFollowingSelectedAuthor ? `已关注 ${selectedSource.author}` : `关注 ${selectedSource.author}`}
                </Button>
              )}
              {selectedSource ? (
                <a href={selectedSource.url} target="_blank" rel="noreferrer" className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90">打开 {selectedSource.provider} 原始来源 <Link2 className="ml-2 h-4 w-4" /></a>
              ) : <p className="mt-7 text-sm text-muted-foreground">该事项来自资料范围核对，没有单独的原文链接。</p>}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default App;
