import { CSSProperties, FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BrainCircuit,
  Check,
  ChevronRight,
  FolderTree,
  GitBranch,
  Eye,
  EyeOff,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  TextCursorInput,
  Trash2,
  X
} from 'lucide-react';
import type { PresetBrief } from '@/lib/caseData';
import {
  KeywordNode,
  KeywordTree,
  addCustomChild,
  addRecommendedChildren,
  createKeywordTree,
  deleteSubtree,
  findNodePath,
  keywordLevelFontSizes,
  keywordPathQuery,
  keywordPostsFromZhihuSources,
  keywordTreeFitScale,
  loadVisitedKeywordNodeIds,
  loadKeywordTrees,
  relatedPostsForPath,
  renameKeywordTree,
  saveKeywordTrees,
  saveVisitedKeywordNodeIds,
  setSubtreeVisibility,
  zoomKeywordTreeAtPoint
} from '@/lib/keywordExplore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type KeywordExplorerProps = { cases: PresetBrief[] };

type KeywordTreeNodeViewProps = {
  node: KeywordNode;
  depth: number;
  activeId: string;
  visitedNodeIds: Set<string>;
  hideUnusedNodes: boolean;
  revealedUnusedParents: Set<string>;
  levelFontSizes: number[];
  onActivate: (node: KeywordNode) => void;
  onVisit: (node: KeywordNode) => void;
  onDeleteSubtree: (node: KeywordNode) => void;
  onGenerate: (node: KeywordNode) => void;
  onSetVisibility: (node: KeywordNode, visible: boolean) => void;
  onRevealUnusedChildren: (node: KeywordNode) => void;
  onHideChildren: (node: KeywordNode) => void;
};

function KeywordTreeNodeView({ node, depth, activeId, visitedNodeIds, hideUnusedNodes, revealedUnusedParents, levelFontSizes, onActivate, onVisit, onDeleteSubtree, onGenerate, onSetVisibility, onRevealUnusedChildren, onHideChildren }: KeywordTreeNodeViewProps) {
  const hasChildren = node.children.length > 0;
  const subtreeVisible = hasChildren && !node.childrenHidden;
  const unusedChildrenRevealed = revealedUnusedParents.has(node.id);
  const visibleChildren = hideUnusedNodes && !unusedChildrenRevealed
    ? node.children.filter(child => child.origin === 'custom' || visitedNodeIds.has(child.id))
    : node.children;
  const hasHiddenUnusedChildren = hideUnusedNodes && visibleChildren.length < node.children.length;
  const canHideChildren = subtreeVisible && visibleChildren.length > 0;
  const canShowChildren = hasChildren && (!subtreeVisible || hasHiddenUnusedChildren);
  const fontSize = levelFontSizes[depth] ?? Math.max(8, 16 - depth * 1.5);
  const nodeWidth = depth === 0 ? 148 : Math.max(76, Math.min(144, fontSize * 7.4));
  const nodeStyle = {
    '--keyword-font-size': `${fontSize}px`,
    '--keyword-node-width': `${nodeWidth}px`
  } as CSSProperties;

  return (
    <li data-keyword-tree-depth={depth}>
      <div className="keyword-node-shell">
        <button
          type="button"
          className={cn('keyword-node', depth === 0 && 'keyword-node-root', depth > 0 && !visitedNodeIds.has(node.id) && 'keyword-node-unvisited', node.id === activeId && 'keyword-node-active')}
          onMouseEnter={() => onActivate(node)}
          onFocus={() => onActivate(node)}
          onClick={() => {
            onActivate(node);
            onVisit(node);
            if (!hasChildren) onGenerate(node);
          }}
          aria-pressed={node.id === activeId}
          aria-expanded={hasChildren ? subtreeVisible : undefined}
          style={nodeStyle}
          data-testid="keyword-node"
          data-keyword-depth={depth}
        >
          <span>{node.label}</span>
          <small>{hasChildren ? `${node.children.length} 个分支${subtreeVisible ? '' : ' · 已隐藏'}` : '叶节点'}</small>
        </button>
        {hasChildren && (
          <div
            className="keyword-node-menu keyword-node-menu-light keyword-node-menu-compact keyword-node-menu-hover-stable"
            role="menu"
            aria-label={`${node.label}子树显示设置`}
          >
            <button type="button" role="menuitem" disabled={!canHideChildren} onClick={event => { event.stopPropagation(); onHideChildren(node); }}>隐藏子树</button>
            <button type="button" role="menuitem" disabled={!canShowChildren} onClick={event => { event.stopPropagation(); hideUnusedNodes ? onRevealUnusedChildren(node) : onSetVisibility(node, true); }}>展现子树</button>
            <button type="button" role="menuitem" className="keyword-node-menu-danger" onClick={event => { event.stopPropagation(); onDeleteSubtree(node); }}>删除子树</button>
          </div>
        )}
      </div>
      {subtreeVisible && visibleChildren.length > 0 && (
        <ul>{visibleChildren.map(child => <KeywordTreeNodeView key={child.id} node={child} depth={depth + 1} activeId={activeId} visitedNodeIds={visitedNodeIds} hideUnusedNodes={hideUnusedNodes} revealedUnusedParents={revealedUnusedParents} levelFontSizes={levelFontSizes} onActivate={onActivate} onVisit={onVisit} onDeleteSubtree={onDeleteSubtree} onGenerate={onGenerate} onSetVisibility={onSetVisibility} onRevealUnusedChildren={onRevealUnusedChildren} onHideChildren={onHideChildren} />)}</ul>
      )}
    </li>
  );
}

export function KeywordExplorer({ cases }: KeywordExplorerProps) {
  const [trees, setTrees] = useState<KeywordTree[]>(() => {
    const stored = loadKeywordTrees();
    return stored.length ? stored : [createKeywordTree('旅行摄影')];
  });
  const [activeTreeId, setActiveTreeId] = useState(() => trees[0]?.id || '');
  const [activeNodeId, setActiveNodeId] = useState(() => trees[0]?.root.id || '');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rootKeyword, setRootKeyword] = useState('');
  const [customKeyword, setCustomKeyword] = useState('');
  const [renamingTreeId, setRenamingTreeId] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [visitedNodeIds, setVisitedNodeIds] = useState<Set<string>>(() => new Set([...loadVisitedKeywordNodeIds(), ...trees.map(tree => tree.root.id)]));
  const [hideUnusedNodes, setHideUnusedNodes] = useState(false);
  const [revealedUnusedParents, setRevealedUnusedParents] = useState<Set<string>>(() => new Set());
  const [visiblePostCount, setVisiblePostCount] = useState(5);
  const [onlinePosts, setOnlinePosts] = useState<ReturnType<typeof keywordPostsFromZhihuSources> | null>(null);
  const [postsLoading, setPostsLoading] = useState(false);
  const treeCanvasRef = useRef<HTMLDivElement>(null);
  const treeViewportRef = useRef<HTMLDivElement>(null);
  const treeContentRef = useRef<HTMLDivElement>(null);
  const [treeCanvasWidth, setTreeCanvasWidth] = useState(() => Math.max(320, Math.min(920, window.innerWidth - 48)));
  const [treeScale, setTreeScale] = useState(1);
  const [treeZoom, setTreeZoom] = useState(1);
  const [treeOffset, setTreeOffset] = useState({ x: 0, y: 0 });

  const activeTree = trees.find(tree => tree.id === activeTreeId) ?? trees[0];
  const activePath = useMemo(() => activeTree ? (findNodePath(activeTree.root, activeNodeId) ?? [activeTree.root]) : [], [activeNodeId, activeTree]);
  const activeNode = activePath.at(-1);
  const fallbackPosts = useMemo(() => relatedPostsForPath(activePath, cases), [activePath, cases]);
  const pathQuery = useMemo(() => keywordPathQuery(activePath), [activePath]);
  const posts = onlinePosts ?? fallbackPosts;
  const visiblePosts = posts.slice(0, visiblePostCount);
  const hasMorePosts = visiblePostCount < posts.length;
  const levelFontSizes = useMemo(() => activeTree ? keywordLevelFontSizes(activeTree.root, treeCanvasWidth) : [], [activeTree, treeCanvasWidth]);

  useEffect(() => saveKeywordTrees(trees), [trees]);
  useEffect(() => saveVisitedKeywordNodeIds(visitedNodeIds), [visitedNodeIds]);

  useEffect(() => setVisiblePostCount(5), [activeNodeId, activeTreeId]);

  useEffect(() => {
    if (!pathQuery) {
      setOnlinePosts(null);
      setPostsLoading(false);
      return;
    }

    setOnlinePosts(null);
    setPostsLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: pathQuery, count: 10 }),
          signal: controller.signal
        });
        const payload = await response.json();
        if (!response.ok || payload?.ok !== true || !Array.isArray(payload.sources)) {
          setOnlinePosts(null);
          return;
        }
        setOnlinePosts(keywordPostsFromZhihuSources(payload.sources));
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setOnlinePosts(null);
      } finally {
        if (!controller.signal.aborted) setPostsLoading(false);
      }
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pathQuery]);

  useEffect(() => {
    const canvas = treeCanvasRef.current;
    if (!canvas) return;
    const updateWidth = () => setTreeCanvasWidth(Math.max(320, canvas.clientWidth - 48));
    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [sidebarOpen]);

  useLayoutEffect(() => {
    const viewport = treeViewportRef.current;
    const content = treeContentRef.current;
    if (!viewport || !content) return;

    const updateScale = () => {
      const next = keywordTreeFitScale(content.scrollWidth, content.scrollHeight, viewport.clientWidth, viewport.clientHeight);
      setTreeScale(next);
      setTreeZoom(1);
      setTreeOffset({ x: Math.max(0, (viewport.clientWidth - content.scrollWidth * next) / 2), y: 0 });
    };
    const frame = window.requestAnimationFrame(updateScale);
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateScale);
      return () => {
        window.cancelAnimationFrame(frame);
        window.removeEventListener('resize', updateScale);
      };
    }
    const observer = new ResizeObserver(updateScale);
    observer.observe(viewport);
    observer.observe(content);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [activeTree, hideUnusedNodes, revealedUnusedParents, sidebarOpen, levelFontSizes]);

  useEffect(() => {
    const viewport = treeViewportRef.current;
    if (!viewport) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const bounds = viewport.getBoundingClientRect();
      const pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      const factor = Math.exp(-event.deltaY * .0025);
      const nextZoom = Math.min(4, Math.max(.5, treeZoom * factor));
      const currentScale = treeScale * treeZoom;
      const nextScale = treeScale * nextZoom;
      setTreeOffset(current => zoomKeywordTreeAtPoint(current, currentScale, nextScale, pointer));
      setTreeZoom(nextZoom);
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [treeScale, treeZoom]);

  function resetTreeZoom() {
    const viewport = treeViewportRef.current;
    const content = treeContentRef.current;
    if (!viewport || !content) return;
    const next = keywordTreeFitScale(content.scrollWidth, content.scrollHeight, viewport.clientWidth, viewport.clientHeight);
    setTreeScale(next);
    setTreeZoom(1);
    setTreeOffset({ x: Math.max(0, (viewport.clientWidth - content.scrollWidth * next) / 2), y: 0 });
  }

  useEffect(() => {
    if (!activeTree) {
      setActiveTreeId('');
      setActiveNodeId('');
      return;
    }
    setActiveTreeId(activeTree.id);
    if (!findNodePath(activeTree.root, activeNodeId)) setActiveNodeId(activeTree.root.id);
    setVisitedNodeIds(current => new Set(current).add(activeTree.root.id));
  }, [activeTree?.id]);

  function createTree(event: FormEvent) {
    event.preventDefault();
    if (!rootKeyword.trim()) return;
    const next = createKeywordTree(rootKeyword);
    setTrees(current => [next, ...current]);
    setActiveTreeId(next.id);
    setActiveNodeId(next.root.id);
    setVisitedNodeIds(current => new Set(current).add(next.root.id));
    setRootKeyword('');
  }

  function updateActiveTree(updater: (tree: KeywordTree) => KeywordTree) {
    if (!activeTree) return;
    setTrees(current => current.map(tree => tree.id === activeTree.id ? updater(tree) : tree));
  }

  function selectTree(tree: KeywordTree) {
    setActiveTreeId(tree.id);
    setActiveNodeId(tree.root.id);
    setVisitedNodeIds(current => new Set(current).add(tree.root.id));
  }

  function deleteTree(treeId: string) {
    setTrees(current => {
      const next = current.filter(tree => tree.id !== treeId);
      if (treeId === activeTreeId) {
        setActiveTreeId(next[0]?.id || '');
        setActiveNodeId(next[0]?.root.id || '');
      }
      if (treeId === renamingTreeId) setRenamingTreeId('');
      return next;
    });
  }

  function saveName(event: FormEvent, treeId: string) {
    event.preventDefault();
    const clean = renameDraft.trim();
    if (!clean) return;
    setTrees(current => current.map(tree => tree.id === treeId ? renameKeywordTree(tree, clean) : tree));
    setRenamingTreeId('');
    setRenameDraft('');
  }

  function beginRename(tree: KeywordTree) {
    setRenamingTreeId(tree.id);
    setRenameDraft(tree.name);
  }

  function visitNode(node: KeywordNode) {
    setVisitedNodeIds(current => {
      const next = new Set(current).add(node.id);
      saveVisitedKeywordNodeIds(next);
      return next;
    });
  }

  function revealUnusedChildren(node: KeywordNode) {
    setRevealedUnusedParents(current => new Set(current).add(node.id));
    updateActiveTree(tree => setSubtreeVisibility(tree, node.id, true));
  }

  function hideChildren(node: KeywordNode) {
    setRevealedUnusedParents(current => {
      const next = new Set(current);
      next.delete(node.id);
      return next;
    });
    updateActiveTree(tree => setSubtreeVisibility(tree, node.id, false));
  }

  function toggleUnusedNodes() {
    setHideUnusedNodes(current => {
      const next = !current;
      if (!next) setRevealedUnusedParents(new Set());
      return next;
    });
  }

  function addCustomKeyword(event: FormEvent) {
    event.preventDefault();
    if (!activeNode || !customKeyword.trim()) return;
    updateActiveTree(tree => addCustomChild(tree, activeNode.id, customKeyword));
    setCustomKeyword('');
  }

  function removeSubtree(node: KeywordNode) {
    if (!window.confirm(`确定删除“${node.label}”下面的全部子词吗？`)) return;
    updateActiveTree(tree => deleteSubtree(tree, node.id));
    setActiveNodeId(node.id);
  }

  return (
    <section className="relative min-h-[calc(100vh-5rem)] overflow-hidden bg-[#f3f5fb]" aria-label="关键词探索">
      <div className="hero-grid absolute inset-0 opacity-55" />
      <div className="absolute -left-32 top-12 h-96 w-96 rounded-full bg-indigo-300/20 blur-3xl" />
      <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-lime-200/35 blur-3xl" />
      <div className="relative mx-auto max-w-[100rem] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-6 xl:grid-cols-[minmax(15rem,1fr)_minmax(32rem,52rem)_minmax(15rem,1fr)] xl:items-end">
          <div>
            <Badge variant="outline" className="border-indigo-200 bg-white/80 px-3 py-1.5 text-indigo-700"><BrainCircuit className="mr-1.5 h-4 w-4" />从一个词，长出一条知识路径</Badge>
            <h1 className="mt-5 text-4xl font-semibold tracking-[-.055em] text-slate-950 sm:text-5xl">关键词探索</h1>
          </div>
          <form className="flex w-full gap-2 rounded-[1.5rem] border border-white bg-white/85 p-2 shadow-lift backdrop-blur xl:col-start-2" onSubmit={createTree} data-testid="new-tree-form">
            <Input value={rootKeyword} onChange={event => setRootKeyword(event.target.value)} placeholder="输入一个根关键词，例如：手机电池" aria-label="输入根关键词" className="border-0 bg-transparent shadow-none" />
            <Button type="submit"><Plus className="mr-2 h-4 w-4" />新建探索树</Button>
          </form>
        </div>

        <div className={cn('mt-8 grid gap-5 lg:items-start', sidebarOpen ? 'lg:grid-cols-[15rem_minmax(0,1fr)_23rem]' : 'lg:grid-cols-[4.5rem_minmax(0,1fr)_23rem]')}>
          <aside className="z-20 overflow-hidden rounded-[1.75rem] border border-white/80 bg-white/85 shadow-[0_20px_60px_rgba(30,41,59,.09)] backdrop-blur lg:sticky lg:top-24" aria-label="探索树侧边栏">
            <div className={cn('flex items-center border-b border-slate-100 p-3', sidebarOpen ? 'justify-between' : 'justify-center')}>
              {sidebarOpen && <strong className="flex items-center gap-2 text-sm"><FolderTree className="h-4 w-4 text-indigo-600" />我的探索树</strong>}
              <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(value => !value)} aria-label={sidebarOpen ? '隐藏探索树侧边栏' : '显示探索树侧边栏'}>
                {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
              </Button>
            </div>
            {sidebarOpen && (
              <div className="max-h-[65vh] space-y-2 overflow-y-auto p-3">
                {trees.length ? trees.map(tree => (
                  <div key={tree.id} className={cn('group flex items-center gap-2 rounded-2xl border p-2 transition', tree.id === activeTree?.id ? 'border-indigo-200 bg-indigo-50' : 'border-transparent hover:border-slate-200 hover:bg-slate-50')}>
                    {renamingTreeId === tree.id ? (
                      <form className="flex min-w-0 flex-1 items-center gap-1" onSubmit={event => saveName(event, tree.id)}>
                        <Input autoFocus value={renameDraft} onChange={event => setRenameDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setRenamingTreeId(''); }} aria-label={`重命名探索树：${tree.name}`} className="h-9 min-w-0 bg-white px-2 text-sm font-semibold" />
                        <Button type="submit" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-indigo-600" aria-label={`保存探索树名称：${tree.name}`}><Check className="h-4 w-4" /></Button>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-slate-400" onClick={() => setRenamingTreeId('')} aria-label={`取消重命名：${tree.name}`}><X className="h-4 w-4" /></Button>
                      </form>
                    ) : (
                      <>
                        <button type="button" className="min-w-0 flex-1 px-2 py-1 text-left" onClick={() => selectTree(tree)}>
                          <strong className="block truncate text-sm">{tree.name}</strong>
                          <span className="mt-1 block text-xs text-slate-400">根词：{tree.root.label}</span>
                        </button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-slate-400 hover:text-indigo-600" onClick={() => beginRename(tree)} aria-label={`重命名探索树：${tree.name}`}><TextCursorInput className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-slate-400 hover:text-rose-600" onClick={() => deleteTree(tree.id)} aria-label={`删除探索树：${tree.name}`}><Trash2 className="h-4 w-4" /></Button>
                      </>
                    )}
                  </div>
                )) : <div className="p-5 text-center text-sm leading-6 text-slate-500">输入关键词，新建第一棵探索树。</div>}
              </div>
            )}
          </aside>

          <main className="min-w-0 overflow-hidden rounded-[2rem] border border-white bg-white/80 shadow-[0_24px_70px_rgba(30,41,59,.08)] backdrop-blur">
            {activeTree ? (
              <div ref={treeCanvasRef} className="relative h-[min(48rem,calc(100svh-8rem))] min-h-[34rem] overflow-hidden p-4 sm:p-6" data-testid="keyword-tree-canvas">
                <div className="absolute left-4 top-4 z-50 flex w-fit rounded-xl border border-slate-200/80 bg-white/90 p-1 shadow-sm backdrop-blur sm:left-6 sm:top-6">
                  <Button type="button" variant={hideUnusedNodes ? 'default' : 'ghost'} size="sm" aria-pressed={hideUnusedNodes} onClick={toggleUnusedNodes} data-testid="unused-node-toggle">
                    {hideUnusedNodes ? <Eye className="mr-2 h-4 w-4" /> : <EyeOff className="mr-2 h-4 w-4" />}
                    {hideUnusedNodes ? '显示全部节点' : '隐藏未用节点'}
                  </Button>
                </div>
                <Button type="button" variant="ghost" size="sm" className="absolute right-4 top-4 z-50 rounded-xl border border-slate-200/80 bg-white/90 text-xs shadow-sm backdrop-blur sm:right-6 sm:top-6" onClick={resetTreeZoom} aria-label="重置树缩放" title="在画布内滚动鼠标滚轮缩放">
                  {Math.round(treeZoom * 100)}%
                </Button>
                <div ref={treeViewportRef} className="absolute inset-x-4 bottom-4 top-[4.75rem] touch-none overflow-hidden overscroll-none sm:inset-x-6 sm:bottom-6 sm:top-[5.25rem]" data-testid="keyword-tree-viewport" tabIndex={0} aria-label="关键词树画布，在画布内滚动鼠标滚轮缩放">
                  <div ref={treeContentRef} className={cn('keyword-tree keyword-tree-fit-stage', hideUnusedNodes && 'keyword-tree-filtered')} style={{ '--keyword-tree-scale': treeScale * treeZoom, '--keyword-tree-x': `${treeOffset.x}px`, '--keyword-tree-y': `${treeOffset.y}px` } as CSSProperties} data-testid="keyword-tree-fit-stage" data-tree-scale={(treeScale * treeZoom).toFixed(3)} data-tree-zoom={treeZoom.toFixed(3)}>
                    <ul><KeywordTreeNodeView node={activeTree.root} depth={0} activeId={activeNode?.id || ''} visitedNodeIds={visitedNodeIds} hideUnusedNodes={hideUnusedNodes} revealedUnusedParents={revealedUnusedParents} levelFontSizes={levelFontSizes} onActivate={node => setActiveNodeId(node.id)} onVisit={visitNode} onDeleteSubtree={removeSubtree} onGenerate={node => updateActiveTree(tree => addRecommendedChildren(tree, node.id))} onSetVisibility={(node, visible) => updateActiveTree(tree => setSubtreeVisibility(tree, node.id, visible))} onRevealUnusedChildren={revealUnusedChildren} onHideChildren={hideChildren} /></ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid min-h-[34rem] place-items-center p-8 text-center"><div><GitBranch className="mx-auto h-8 w-8 text-slate-300" /><strong className="mt-4 block text-lg">还没有探索树</strong><p className="mt-2 text-sm text-slate-500">从上方输入一个关键词开始。</p></div></div>
            )}
          </main>

          <aside className="flex max-h-[calc(100svh-6.5rem)] flex-col overflow-hidden rounded-[2rem] border border-slate-200/80 bg-[#171923] text-white shadow-[0_25px_70px_rgba(15,23,42,.22)] lg:sticky lg:top-16 lg:-mt-12 lg:h-[calc(100vh-7rem)]" aria-label="关键词关联内容" data-testid="keyword-related-panel">
            {activeNode ? (
              <>
                <div className="shrink-0 border-b border-white/10 p-5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-white/45">
                    {activePath.map((node, index) => <span key={node.id} className="flex items-center gap-1.5">{index > 0 && <ChevronRight className="h-3 w-3" />}{node.label}</span>)}
                  </div>
                  <h2 className="mt-3 text-2xl font-semibold tracking-tight">{activeNode.label}</h2>
                  <form className="mt-3 flex gap-2" onSubmit={addCustomKeyword}>
                    <Input value={customKeyword} onChange={event => setCustomKeyword(event.target.value)} placeholder="自定义下一个子词" aria-label="自定义子词" className="border-white/10 bg-white/10 text-white placeholder:text-white/35" />
                    <Button type="submit" variant="secondary" size="icon" aria-label="添加自定义子词"><Plus className="h-4 w-4" /></Button>
                  </form>
                </div>
                <div className="flex min-h-0 flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-3"><strong className="text-sm">关联热门内容</strong><Badge className="border-white/10 bg-white/10 text-white/55">完整路径匹配</Badge></div>
                  <p className="mt-2 text-xs leading-5 text-white/40" aria-live="polite">{postsLoading ? `正在检索：${pathQuery}` : onlinePosts ? `知乎结果 · ${pathQuery}` : `案例匹配 · ${pathQuery}`}</p>
                  <div className="keyword-post-scroll mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-1" aria-label="关联热门帖子" data-testid="related-post-list">
                    {visiblePosts.map((post, index) => (
                      <a key={post.url} href={post.url} target="_blank" rel="noreferrer" className="group block rounded-2xl border border-white/10 bg-white/[.055] p-4 transition hover:border-indigo-400/60 hover:bg-white/[.09]">
                        <div className="flex items-center justify-between gap-3 text-xs text-white/40"><span>{String(index + 1).padStart(2, '0')} · {post.provider}</span><span>{post.caseTitle}</span></div>
                        <strong className="mt-2 block text-sm leading-6 text-white/85 group-hover:text-white">{post.title}</strong>
                        <span className="mt-2 flex items-center gap-1.5 text-xs text-indigo-300">{post.author}<Link2 className="h-3 w-3" /></span>
                      </a>
                    ))}
                    {hasMorePosts ? (
                      <button type="button" className="mx-auto block px-4 py-3 text-xs font-medium text-indigo-300 transition hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400" onClick={() => setVisiblePostCount(current => Math.min(current + 10, posts.length))}>探索更多</button>
                    ) : posts.length > 0 ? (
                      <p className="py-3 text-center text-xs text-white/35">到底线了</p>
                    ) : (
                      <p className="py-6 text-center text-sm text-white/45">暂时没有相关帖子</p>
                    )}
                  </div>
                </div>
              </>
            ) : <div className="p-6 text-sm text-white/50">选择一个词查看关联内容。</div>}
          </aside>
        </div>
      </div>
    </section>
  );
}
