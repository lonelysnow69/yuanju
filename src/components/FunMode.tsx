import { FormEvent, PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, Bot, ChevronRight, DoorOpen, Edit3, ExternalLink, Plus, ScrollText, Sparkles, Trash2, WandSparkles } from 'lucide-react';
import type { BriefClaim, PresetBrief } from '@/lib/caseData';
import type { ExploreBoard, ExploreData } from '@/lib/explore';
import {
  KeywordNode,
  KeywordTree,
  continueKeywordTree,
  continueKeywordTreeWithCustomChild,
  createKeywordTree,
  findNodePath,
  forkKeywordTree,
  forkKeywordTreeWithCustomChild,
  keywordPathQuery,
  keywordPostsFromZhihuSources,
  loadKeywordTrees,
  relatedPostsForPath,
  renameKeywordTree,
  saveKeywordTrees
} from '@/lib/keywordExplore';
import { cn } from '@/lib/utils';
import { Pagoda3D } from '@/components/Pagoda3D';
import pagodaImage from '@/assets/fun/golden-pagoda-nine-final.png';
import cultivatorImage from '@/assets/fun/cultivator.png';
import keeperImage from '@/assets/fun/tower-keeper.png';

const FUN_CLASSICS_KEY = 'qian-ti-fun-classics-v1';

function AncientTower({ layers = 5, active = false, compact = false, className = '', image = pagodaImage }: { layers?: number; active?: boolean; compact?: boolean; className?: string; image?: string }) {
  const count = Math.max(1, Math.min(9, layers));
  return (
    <div className={cn('fun-tower', active && 'fun-tower-awake', compact && 'fun-tower-compact', className)} data-layers={count} aria-hidden="true">
      <div className="fun-tower-aura" />
      <div className="fun-tower-energy-ring ring-one" /><div className="fun-tower-energy-ring ring-two" />
      <img className="fun-tower-master" src={image} alt="" draggable={false} />
      <img className="fun-tower-slice slice-one" src={image} alt="" draggable={false} />
      <img className="fun-tower-slice slice-two" src={image} alt="" draggable={false} />
      <img className="fun-tower-slice slice-three" src={image} alt="" draggable={false} />
      <div className="fun-tower-orbit-layers">
        {Array.from({ length: count }).map((_, index) => <img key={index} src={image} alt="" draggable={false} style={{ '--tower-index': index, '--tower-count': count } as React.CSSProperties} />)}
      </div>
      <div className="fun-tower-window-glow window-one" /><div className="fun-tower-window-glow window-two" /><div className="fun-tower-window-glow window-three" />
    </div>
  );
}

function ParticleField({ mode }: { mode: 'gather' | 'scatter' }) {
  return <div className={cn('fun-particle-field', `is-${mode}`)} aria-hidden="true">{Array.from({ length: 36 }).map((_, index) => <i key={index} style={{ '--particle-index': index } as React.CSSProperties} />)}</div>;
}

function Cultivator({ question }: { question: string }) {
  return (
    <div className="fun-cultivator" aria-label="问道者">
      {question && <div className="fun-speech-bubble" data-testid="cultivator-question">{question}</div>}
      <div className="fun-cultivator-halo" />
      <img src={cultivatorImage} alt="问道者" draggable={false} />
    </div>
  );
}

function TowerKeeper({ enabled, question, onToggle, onOpen }: { enabled: boolean; question: string; onToggle: () => void; onOpen: () => void }) {
  return (
    <div className="fun-keeper" aria-label="守塔老人">
      {enabled && <div className="fun-keeper-speech" role="status">{question.trim() ? `此问我已记下：${question.trim().slice(0, 24)}${question.trim().length > 24 ? '…' : ''}` : '且把心中疑问写下，我会循典籍为你解惑。'}</div>}
      <img src={keeperImage} alt="守塔老人" draggable={false} />
      <button type="button" className="fun-keeper-orb" onClick={onOpen} aria-label="与守塔老人对话"><Bot /><span>与老人论道</span></button>
      <button type="button" role="switch" aria-checked={enabled} aria-label="守塔人解惑" className="fun-elder-switch" onClick={onToggle}>
        <Sparkles /> 守塔人解惑 <span>{enabled ? '启' : '止'}</span>
      </button>
    </div>
  );
}

type FunSearchProps = {
  question: string;
  setQuestion: (value: string) => void;
  loading: boolean;
  stage: string;
  brief: PresetBrief;
  aiSummaryEnabled: boolean;
  onToggleAi: () => void;
  onGenerate: (question: string) => void;
  onOpenAssistant: () => void;
  onToggleFavorite: (claim: BriefClaim) => void;
  isFavorite: (claim: BriefClaim) => boolean;
};

export function FunSearchScene({ question, setQuestion, loading, stage, brief, aiSummaryEnabled, onToggleAi, onGenerate, onOpenAssistant, onToggleFavorite, isFavorite }: FunSearchProps) {
  const [typing, setTyping] = useState(false);
  const [scrollsOpen, setScrollsOpen] = useState(true);
  const [scrollsVisible, setScrollsVisible] = useState(true);
  const [scrollsReturning, setScrollsReturning] = useState(false);
  const [towerPhase, setTowerPhase] = useState<'idle' | 'seeking' | 'settling'>('idle');
  const [scrollFlight, setScrollFlight] = useState({ active: false, run: 0 });
  const typingTimer = useRef<number | null>(null);
  const returnTimer = useRef<number | null>(null);
  const settleTimer = useRef<number | null>(null);
  const emergeTimer = useRef<number | null>(null);
  const awaitingBrief = useRef(false);
  const active = typing || loading || towerPhase !== 'idle';

  useEffect(() => () => {
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (returnTimer.current) window.clearTimeout(returnTimer.current);
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    if (emergeTimer.current) window.clearTimeout(emergeTimer.current);
  }, []);
  useEffect(() => {
    if (loading || !awaitingBrief.current) return;
    awaitingBrief.current = false;
    setTowerPhase('settling');
    settleTimer.current = window.setTimeout(() => {
      setTowerPhase('idle');
      setScrollsVisible(true);
      setScrollsReturning(false);
      setScrollsOpen(true);
      setScrollFlight(current => ({ active: true, run: current.run + 1 }));
      emergeTimer.current = window.setTimeout(() => setScrollFlight(current => ({ ...current, active: false })), 1900);
    }, 2400);
  }, [brief.id, loading]);

  function changeQuestion(value: string) {
    setQuestion(value);
    setTyping(true);
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setTyping(false), 680);
  }

  function toggleScrolls() {
    if (returnTimer.current) window.clearTimeout(returnTimer.current);
    if (scrollsOpen) {
      setScrollsOpen(false);
      setScrollsReturning(true);
      returnTimer.current = window.setTimeout(() => {
        setScrollsVisible(false);
        setScrollsReturning(false);
      }, 820);
      return;
    }
    setScrollsVisible(true);
    setScrollsReturning(false);
    setScrollsOpen(true);
  }

  return (
    <section className="fun-world fun-search-world" aria-label="趣味问道搜索">
      <div className="fun-mountain fun-mountain-back" /><div className="fun-mountain fun-mountain-front" />
      <div className="fun-cloud cloud-a" /><div className="fun-cloud cloud-b" /><div className="fun-stars" />
      <div className="fun-search-stage">
        <div className="fun-search-tower-wrap">
          <span className="fun-vertical-seal">问<br />道<br />藏<br />经<br />塔</span>
          <Pagoda3D levels={7} autoRotate={active} rotationSpeed={2.2} rotation={{ x: -2, y: 0 }} className="fun-search-pagoda" ariaLabel="七层问道塔三维模型" />
        </div>
        <Cultivator question={question.trim()} />
        <TowerKeeper enabled={aiSummaryEnabled} question={question} onToggle={onToggleAi} onOpen={onOpenAssistant} />

        <div
          id="brief"
          className={cn('fun-scroll-flight', scrollsReturning && 'fun-scrolls-returning', scrollFlight.active && 'fun-scrolls-emerging')}
          aria-label="典籍简报"
          data-scroll-flight-run={scrollFlight.run}
        >
          <div className="fun-scroll-heading">
            <div><span>藏经塔所寻</span><h1>{brief.question}</h1></div>
            <button type="button" onClick={toggleScrolls}>{scrollsOpen ? '收卷入塔' : '再展典籍'}</button>
          </div>
          {scrollsVisible && <div className="fun-scroll-grid">
            {brief.claims.map((claim, index) => {
              const source = brief.sources.find(item => item.id === claim.sourceId);
              return (
                <article key={claim.id} className="fun-classic-scroll" style={{ '--scroll-index': index, '--scroll-window-y': `${32 + (index % 4) * 10}%` } as React.CSSProperties}>
                  <span className="fun-scroll-roller left" /><span className="fun-scroll-roller right" />
                  <div className="fun-scroll-paper" data-scroll-layout="content-before-actions">
                    <span className="fun-scroll-number">卷 {String(index + 1).padStart(2, '0')}</span>
                    <h2>{claim.title}</h2>
                    <p>{claim.context}</p>
                    <div className="fun-scroll-foot">
                      <span>{claim.author}</span>
                      <div className="fun-scroll-actions">
                        {source?.url && source.url !== '#' && (
                          <a href={source.url} target="_blank" rel="noreferrer" aria-label={`阅览原帖：${claim.title}`}>
                            <ExternalLink />阅览原帖
                          </a>
                        )}
                        <button type="button" onClick={() => onToggleFavorite(claim)} aria-label={`${isFavorite(claim) ? '取消收藏' : '收藏典籍'}：${claim.title}`}>
                          {isFavorite(claim) ? <BookmarkCheck /> : <Bookmark />}{isFavorite(claim) ? '已藏' : '收藏典籍'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>}
          {!scrollsOpen && <span className="fun-scroll-return-message">典籍已归塔，塔轮正在复位</span>}
        </div>
      </div>

      <form className="fun-question-console" onSubmit={(event: FormEvent) => {
        event.preventDefault();
        awaitingBrief.current = true;
        setTowerPhase('seeking');
        setScrollsVisible(false);
        setScrollsOpen(false);
        setScrollFlight(current => ({ ...current, active: false }));
        onGenerate(question);
      }}>
        <div><span>问道</span><input value={question} onFocus={() => setTowerPhase('seeking')} onBlur={() => { if (!loading && !awaitingBrief.current) setTowerPhase('idle'); }} onChange={event => changeQuestion(event.target.value)} placeholder="写下心中所问，藏经塔将为你寻卷" aria-label="输入问题" /></div>
        <button type="submit" disabled={loading}><WandSparkles />{loading ? stage : '启塔寻卷'}</button>
      </form>

    </section>
  );
}

function nodePath(root: KeywordNode, id: string) {
  return findNodePath(root, id) ?? [root];
}

function deepestConstructedPath(root: KeywordNode): KeywordNode[] {
  let best = [root];
  root.children.forEach(child => {
    if (child.children.length === 0 && child.origin !== 'custom') return;
    const candidate = [root, ...deepestConstructedPath(child)];
    if (candidate.length > best.length) best = candidate;
  });
  return best;
}

function rememberedTreePath(tree: KeywordTree) {
  const remembered = tree.activeNodeId ? findNodePath(tree.root, tree.activeNodeId) : null;
  const constructed = deepestConstructedPath(tree.root);
  return remembered && remembered.length >= constructed.length ? remembered : constructed;
}

function constructedChildAfter(tree: KeywordTree, parentId: string) {
  const constructedPath = rememberedTreePath(tree);
  const parentIndex = constructedPath.findIndex(node => node.id === parentId);
  return parentIndex >= 0 ? constructedPath[parentIndex + 1] : undefined;
}

function sameKeywordLabel(left: string, right: string) {
  return left.trim().replace(/\s+/g, '').toLowerCase() === right.trim().replace(/\s+/g, '').toLowerCase();
}

type DimensionalTowerProps = {
  path: KeywordNode[];
  name: string;
  activeNodeId?: string;
  compact?: boolean;
  rotation?: PagodaRotation;
  onSelect?: (node: KeywordNode) => void;
  onEnter?: (node: KeywordNode) => void;
  onPointerDown?: (event: PointerEvent) => void;
};

type PagodaRotation = { x: number; y: number };

function DimensionalTower({ path, name, activeNodeId, compact = false, rotation = { x: -5, y: -14 }, onSelect, onEnter, onPointerDown }: DimensionalTowerProps) {
  const clickTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
  }, []);
  return (
    <div className={cn('fun-dimensional-tower', compact && 'is-compact')} data-levels={path.length} style={{ '--path-count': path.length, '--storey-height': `${Math.min(4.2, 22 / Math.max(1, path.length))}rem` } as React.CSSProperties}>
      <div className="fun-dimensional-name">{name}</div>
      <Pagoda3D levels={path.length} labels={path.map(node => node.label)} compact={compact} rotation={rotation} ariaLabel={`${name}三维宝塔，共${path.length}层`} />
      {!compact && <div className="fun-dimensional-storeys" style={{ transform: `translateX(-50%) perspective(1000px) rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)` }}>{[...path].reverse().map((node, reverseIndex) => <button key={node.id} type="button" className={cn('fun-dimensional-storey', node.id === activeNodeId && 'active')} style={{ '--storey-order': reverseIndex, '--storey-depth': path.length - reverseIndex } as React.CSSProperties} onPointerDown={onPointerDown} onClick={event => {
        event.stopPropagation();
        if (event.detail > 1) return;
        if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
        clickTimer.current = window.setTimeout(() => { onSelect?.(node); clickTimer.current = null; }, 220);
      }} onDoubleClick={event => {
        event.stopPropagation();
        if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
        clickTimer.current = null;
        onEnter?.(node);
      }} aria-label={`第${path.length - reverseIndex}层：${node.label}，双击进入塔内`}><span>{node.label}</span></button>)}</div>}
    </div>
  );
}

type FunKeywordProps = { cases: PresetBrief[] };

export function FunKeywordScene({ cases }: FunKeywordProps) {
  const [trees, setTrees] = useState<KeywordTree[]>(() => { const stored = loadKeywordTrees(); return stored.length ? stored : [createKeywordTree('旅行摄影')]; });
  const [activeTreeId, setActiveTreeId] = useState(() => trees[0]?.id || '');
  const [activeNodeId, setActiveNodeId] = useState(() => trees[0]?.root.id || '');
  const [rootDraft, setRootDraft] = useState('');
  const [customDraft, setCustomDraft] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [dissolvingId, setDissolvingId] = useState('');
  const [growing, setGrowing] = useState(false);
  const [sceneRotation, setSceneRotation] = useState({ x: -6, y: 0 });
  const [towerPosition, setTowerPosition] = useState({ x: 72, y: 0 });
  const [historyPositions, setHistoryPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [chamberNodeId, setChamberNodeId] = useState('');
  const [chamberRotation, setChamberRotation] = useState(0);
  const [classics, setClassics] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem(FUN_CLASSICS_KEY) || '[]')); } catch { return new Set(); } });
  const [onlinePosts, setOnlinePosts] = useState<ReturnType<typeof keywordPostsFromZhihuSources> | null>(null);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsSearchFailed, setPostsSearchFailed] = useState(false);
  const drag = useRef<{ mode: 'scene' | 'tower'; x: number; y: number } | null>(null);
  const historyDrag = useRef<{ treeId: string; x: number; y: number; moved: boolean } | null>(null);
  const suppressHistoryClick = useRef('');

  const activeTree = trees.find(tree => tree.id === activeTreeId) ?? trees[0];
  const selectedPath = useMemo(() => activeTree ? nodePath(activeTree.root, activeNodeId) : [], [activeTree, activeNodeId]);
  const path = useMemo(() => activeTree ? rememberedTreePath(activeTree) : [], [activeTree]);
  const activeNode = selectedPath.at(-1);
  const chamberPath = useMemo(() => activeTree && chamberNodeId ? nodePath(activeTree.root, chamberNodeId) : selectedPath, [activeTree, chamberNodeId, selectedPath]);
  const chamberQuery = useMemo(() => keywordPathQuery(chamberPath), [chamberPath]);
  const fallbackPosts = useMemo(() => relatedPostsForPath(chamberPath, cases), [chamberPath, cases]);
  const posts = onlinePosts?.length ? onlinePosts : fallbackPosts;
  const backgroundTrees = useMemo(() => trees
    .filter(tree => tree.id !== activeTree?.id)
    .sort((left, right) => {
      const activeRoot = activeTree?.root.label.trim() || '';
      const affinity = (tree: KeywordTree) => tree.root.label.trim() === activeRoot ? 0 : tree.root.label.trim().slice(0, 2) === activeRoot.slice(0, 2) ? 1 : 2;
      return affinity(left) - affinity(right) || right.updatedAt.localeCompare(left.updatedAt);
    })
    .slice(0, 5), [activeTree, trees]);

  useEffect(() => saveKeywordTrees(trees), [trees]);
  useEffect(() => {
    if (!chamberNodeId || !chamberQuery) {
      setOnlinePosts(null);
      setPostsLoading(false);
      setPostsSearchFailed(false);
      return;
    }

    const controller = new AbortController();
    setOnlinePosts(null);
    setPostsLoading(true);
    setPostsSearchFailed(false);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: chamberQuery, count: 10 }),
          signal: controller.signal
        });
        const payload = await response.json();
        if (!response.ok || payload?.ok !== true || !Array.isArray(payload.sources)) {
          setPostsSearchFailed(true);
          return;
        }
        setOnlinePosts(keywordPostsFromZhihuSources(payload.sources));
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setPostsSearchFailed(true);
      } finally {
        if (!controller.signal.aborted) setPostsLoading(false);
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [chamberNodeId, chamberQuery]);
  useEffect(() => {
    if (!activeTree?.activeNodeId || activeTree.activeNodeId === activeNodeId) return;
    if (findNodePath(activeTree.root, activeTree.activeNodeId)) setActiveNodeId(activeTree.activeNodeId);
  }, [activeNodeId, activeTree]);

  function updateActive(updater: (tree: KeywordTree) => KeywordTree) {
    if (!activeTree) return;
    setTrees(current => current.map(tree => tree.id === activeTree.id ? updater(tree) : tree));
  }

  function rememberNode(nodeId: string) {
    setActiveNodeId(nodeId);
    updateActive(tree => ({ ...tree, activeNodeId: nodeId, updatedAt: new Date().toISOString() }));
  }

  function activateTree(tree: KeywordTree) {
    const remembered = rememberedTreePath(tree);
    setActiveTreeId(tree.id);
    setActiveNodeId(remembered.at(-1)?.id || tree.root.id);
    setTowerPosition({ x: 72, y: 0 });
    setGrowing(true);
    window.setTimeout(() => setGrowing(false), 950);
  }

  function createTower(event: FormEvent) {
    event.preventDefault();
    if (!rootDraft.trim()) return;
    const next = createKeywordTree(rootDraft.trim());
    setTrees(current => [next, ...current]);
    setActiveTreeId(next.id); setActiveNodeId(next.root.id); setRootDraft(''); setTowerPosition({ x: 72, y: 0 }); setGrowing(true);
    window.setTimeout(() => setGrowing(false), 1100);
  }

  function chooseNode(node: KeywordNode) {
    if (!activeTree || !activeNode || selectedPath.length >= 7) return;
    const constructedChild = constructedChildAfter(activeTree, activeNode.id);
    if (!constructedChild) {
      const continued = continueKeywordTree(activeTree, activeNode.id, node.id);
      if (!continued) return;
      setTrees(current => current.map(tree => tree.id === activeTree.id ? continued : tree));
      setActiveNodeId(continued.activeNodeId || continued.root.id);
      setGrowing(true);
      window.setTimeout(() => setGrowing(false), 1000);
      return;
    }
    if (constructedChild.id === node.id) {
      rememberNode(node.id);
      return;
    }
    const branch = forkKeywordTree(activeTree, activeNode.id, node.id);
    if (!branch) return;
    setTrees(current => [branch, ...current]);
    setActiveTreeId(branch.id);
    setActiveNodeId(branch.activeNodeId || branch.root.id);
    setTowerPosition({ x: 72, y: 0 });
    setGrowing(true);
    window.setTimeout(() => setGrowing(false), 1000);
  }

  function addChild(event: FormEvent) {
    event.preventDefault();
    if (!activeTree || !activeNode || !customDraft.trim() || selectedPath.length >= 7) return;
    const constructedChild = constructedChildAfter(activeTree, activeNode.id);
    if (!constructedChild) {
      const continued = continueKeywordTreeWithCustomChild(activeTree, activeNode.id, customDraft);
      if (!continued) return;
      setTrees(current => current.map(tree => tree.id === activeTree.id ? continued : tree));
      setActiveNodeId(continued.activeNodeId || continued.root.id);
      setCustomDraft('');
      setGrowing(true);
      window.setTimeout(() => setGrowing(false), 1000);
      return;
    }
    if (sameKeywordLabel(constructedChild.label, customDraft)) {
      rememberNode(constructedChild.id);
      setCustomDraft('');
      return;
    }
    const branch = forkKeywordTreeWithCustomChild(activeTree, activeNode.id, customDraft);
    if (!branch) return;
    setTrees(current => [branch, ...current]);
    setActiveTreeId(branch.id);
    setActiveNodeId(branch.activeNodeId || branch.root.id);
    setTowerPosition({ x: 72, y: 0 });
    setCustomDraft(''); setGrowing(true); window.setTimeout(() => setGrowing(false), 1000);
  }

  function historyPointerDown(event: PointerEvent, treeId: string) {
    event.stopPropagation();
    historyDrag.current = { treeId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function historyPointerMove(event: PointerEvent) {
    const current = historyDrag.current;
    if (!current) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) current.moved = true;
    current.x = event.clientX;
    current.y = event.clientY;
    setHistoryPositions(positions => ({
      ...positions,
      [current.treeId]: {
        x: (positions[current.treeId]?.x || 0) + dx,
        y: (positions[current.treeId]?.y || 0) + dy
      }
    }));
  }

  function historyPointerUp() {
    if (historyDrag.current?.moved) suppressHistoryClick.current = historyDrag.current.treeId;
    historyDrag.current = null;
  }

  function deleteTower(tree: KeywordTree) {
    setDissolvingId(tree.id);
    window.setTimeout(() => {
      setTrees(current => {
        const next = current.filter(item => item.id !== tree.id);
        if (tree.id === activeTreeId) { setActiveTreeId(next[0]?.id || ''); setActiveNodeId(next[0]?.root.id || ''); }
        return next;
      });
      setDissolvingId('');
    }, 880);
  }

  function pointerDown(event: PointerEvent, mode: 'scene' | 'tower') {
    drag.current = { mode, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event: PointerEvent) {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x; const dy = event.clientY - drag.current.y;
    drag.current.x = event.clientX; drag.current.y = event.clientY;
    if (drag.current.mode === 'scene') setSceneRotation(current => ({ x: Math.max(-24, Math.min(18, current.x - dy * .15)), y: current.y + dx * .24 }));
    else setTowerPosition(current => ({ x: current.x + dx, y: current.y + dy }));
  }
  function pointerUp() { drag.current = null; }

  function toggleClassic(id: string) {
    setClassics(current => {
      const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id);
      localStorage.setItem(FUN_CLASSICS_KEY, JSON.stringify([...next])); return next;
    });
  }

  if (!activeTree) return <section className="fun-world fun-tower-builder"><form className="fun-new-tower" onSubmit={createTower}><input value={rootDraft} onChange={event => setRootDraft(event.target.value)} placeholder="输入根词，铸第一层塔身" /><button>铸塔</button></form></section>;

  return (
    <section className="fun-world fun-tower-builder" aria-label="趣味关键词筑塔">
      <div className="fun-mountain fun-mountain-back" /><div className="fun-cloud cloud-c" />
      <header className="fun-builder-heading"><div><span>以词为砖 · 以问为阶</span><h1>筑塔寻脉</h1></div><form className="fun-new-tower" onSubmit={createTower}><input value={rootDraft} onChange={event => setRootDraft(event.target.value)} placeholder="输入根词，铸一座新塔" aria-label="输入根关键词" /><button type="submit"><Plus />铸新塔</button></form></header>

      <div className="fun-tower-archive" aria-label="浮空塔群">
        {backgroundTrees.map((tree, index) => (
          <button key={tree.id} type="button" className={cn('fun-background-tower', dissolvingId === tree.id && 'fun-tower-dissolve')} style={{ '--archive-index': index, '--archive-depth': `${1 - index * .11}`, '--history-x': `${historyPositions[tree.id]?.x || 0}px`, '--history-y': `${historyPositions[tree.id]?.y || 0}px` } as React.CSSProperties} onPointerDown={event => historyPointerDown(event, tree.id)} onPointerMove={historyPointerMove} onPointerUp={historyPointerUp} onPointerCancel={historyPointerUp} onClick={event => {
            if (suppressHistoryClick.current === tree.id) { event.preventDefault(); suppressHistoryClick.current = ''; return; }
            activateTree(tree);
          }} aria-label={`移至前方：${tree.name}`}>
            <DimensionalTower compact path={rememberedTreePath(tree)} name={tree.name} rotation={{ x: -5, y: -18 + index * 11 }} /><span className="fun-history-tower-name" aria-hidden="true">{Array.from(tree.name).map((character, characterIndex) => <i key={`${character}-${characterIndex}`}>{character}</i>)}</span>
          </button>
        ))}
      </div>

      <div className="fun-builder-grid">
        <aside className="fun-tower-inspector">
          <span className="fun-inspector-kicker">当前塔脉</span>
          {renaming ? <form onSubmit={event => { event.preventDefault(); updateActive(tree => renameKeywordTree(tree, nameDraft)); setRenaming(false); }}><input value={nameDraft} onChange={event => setNameDraft(event.target.value)} aria-label="修改塔名" autoFocus /><button>落印</button></form> : <h2>{activeTree.name}</h2>}
          <div className="fun-inspector-actions"><button type="button" onClick={() => { setNameDraft(activeTree.name); setRenaming(true); }}><Edit3 />改塔名</button><button type="button" onClick={() => deleteTower(activeTree)}><Trash2 />散塔</button></div>
          <ol>{path.map((node, index) => <li key={node.id}><button type="button" className={node.id === activeNode?.id ? 'active' : ''} onClick={() => rememberNode(node.id)}><span>{index + 1}</span>{node.label}</button></li>)}</ol>
        </aside>

        <div className="fun-tower-canvas" onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} aria-label="可拖拽观察的宝塔画布">
          <div className="fun-scene-ring">
            <div className="fun-scene-control-zone" aria-label="环视当前塔" onPointerDown={event => { event.stopPropagation(); pointerDown(event, 'scene'); }} />
            <div className={cn('fun-active-path-tower', growing && 'fun-tower-growing', dissolvingId === activeTree.id && 'fun-tower-dissolve')} data-x={Math.round(towerPosition.x)} data-y={Math.round(towerPosition.y)} style={{ transform: `translate3d(${towerPosition.x}px,${towerPosition.y}px,0)`, '--path-count': path.length } as React.CSSProperties}>
              <div className="fun-tower-drag-zone" aria-label="拖动当前塔身" onPointerDown={event => { event.stopPropagation(); pointerDown(event, 'tower'); }} />
              <DimensionalTower path={path} name={activeTree.name} activeNodeId={activeNode?.id} rotation={sceneRotation} onSelect={node => rememberNode(node.id)} onEnter={node => setChamberNodeId(node.id)} onPointerDown={event => { event.stopPropagation(); pointerDown(event, 'tower'); }} />
              {growing && <ParticleField mode="gather" />}
              {dissolvingId === activeTree.id && <ParticleField mode="scatter" />}
            </div>
          </div>
          <div className="fun-canvas-help">拖动当前塔周围环视 · 拖动塔身移塔 · 双击塔层入内</div>
        </div>

        <aside className="fun-recommendations">
          <span className="fun-inspector-kicker">灵识推演</span><h2>{activeNode?.label}</h2><p>首次选择会继续增筑当前塔；返回已有路径改选其他子词时，才会另铸继承此前词脉的分支塔。</p>
          {selectedPath.length < 7 ? <><div>{activeNode?.children.map(child => <button key={child.id} type="button" onClick={() => chooseNode(child)}><Sparkles /><span>{child.label}</span><ChevronRight /></button>)}</div>
          <form onSubmit={addChild}><input value={customDraft} onChange={event => setCustomDraft(event.target.value)} placeholder="自定下一层关键词" aria-label="自定义下一层关键词" /><button type="submit" aria-label="添加自定义子词"><Plus /></button></form></> : <p className="fun-tower-limit" role="status">此塔已达七层上限，可点击任一旧层另开支脉。</p>}
        </aside>
      </div>

      {chamberNodeId && <div className="fun-chamber-overlay" role="dialog" aria-label={`${chamberPath.at(-1)?.label}塔内典籍`}>
        <div className="fun-chamber" onWheel={event => { event.preventDefault(); setChamberRotation(value => value + Math.sign(event.deltaY) * 18); }}>
          <span className="fun-chamber-search-status" role="status">{postsLoading ? `正在循脉检索知乎：${chamberQuery}` : onlinePosts?.length ? `知乎检索到 ${onlinePosts.length} 卷相关典籍` : postsSearchFailed ? `在线检索暂不可用，已展示 ${fallbackPosts.length} 卷本地匹配典籍` : `展示 ${posts.length} 卷相关典籍`}</span>
          <div className="fun-chamber-dome" /><div className="fun-chamber-ring" style={{ transform: `rotateY(${chamberRotation}deg)` }}>
            {(posts.length ? posts : [{ id: 'empty', title: '此层典籍仍在汇聚', author: '守塔老人', url: '#', provider: '前提', caseTitle: '', score: 0 }]).map((post, index, list) => (
              <article key={post.id} className="fun-chamber-scroll" style={{ transform: `rotateY(${index * (360 / list.length)}deg) translateZ(250px)` }}>
                <ScrollText /><h3>{post.title}</h3><span>{post.author}</span>
                <div><a href={post.url} target="_blank" rel="noreferrer">阅原帖</a><button type="button" onClick={() => toggleClassic(post.id)}>{classics.has(post.id) ? <BookmarkCheck /> : <Bookmark />}</button></div>
              </article>
            ))}
          </div>
          <button type="button" className="fun-chamber-door" onClick={() => setChamberNodeId('')}><DoorOpen />推门出塔</button>
          <span className="fun-chamber-tip">滚动鼠标旋转塔内视角</span>
        </div>
      </div>}
    </section>
  );
}

type FunExploreProps = { data: ExploreData; board: ExploreBoard; onSelectBoard: (id: string) => void; onQuestion: (question: string) => void };

export function FunExploreScene({ data, board, onSelectBoard, onQuestion }: FunExploreProps) {
  const items = board.items.slice(0, 9);
  return (
    <section className="fun-world fun-ranking-world" aria-label="九霄问榜">
      <div className="fun-mountain fun-mountain-back" /><div className="fun-cloud cloud-a" /><div className="fun-stars" />
      <header className="fun-ranking-heading"><span>众生所问 · 热念成光</span><h1>九霄问榜</h1><p>塔顶至塔基，热度依次递降；每一道流光都通向一个正在被追问的问题。</p></header>
      <div className="fun-board-tabs" role="tablist" aria-label="问榜分类">{data.boards.map(item => <button key={item.id} type="button" role="tab" aria-selected={item.id === board.id} onClick={() => onSelectBoard(item.id)}>{item.label}</button>)}</div>
      <div className={cn('fun-ranking-stage', `theme-${board.id}`)}>
        <div className="fun-nine-tower" data-color-variant="uniform" aria-label={`${board.label}九层问塔`}>
          <AncientTower layers={9} />
          <div className="fun-nine-hotspots">{items.map((item, index) => <button key={item.id} type="button" className="fun-nine-storey" style={{ '--rank-index': index } as React.CSSProperties} onClick={() => onQuestion(item.question)} aria-label={`第${index + 1}问：${item.question}`}><strong>{String(index + 1).padStart(2, '0')}</strong></button>)}</div>
        </div>
        <svg className="fun-ranking-rays" viewBox="0 0 1400 820" preserveAspectRatio="none" aria-hidden="true">{items.map((_, index) => <line key={index} x1="350" y1={132 + index * 65} x2="742" y2={72 + index * 84} style={{ '--rank-index': index } as React.CSSProperties} />)}</svg>
        <ol className="fun-ranking-list">{items.map((item, index) => <li key={item.id} style={{ '--rank-index': index } as React.CSSProperties}><button type="button" onClick={() => onQuestion(item.question)}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{item.question}</strong><small>{item.categoryLabel}</small></div><ChevronRight /></button></li>)}</ol>
      </div>
    </section>
  );
}
