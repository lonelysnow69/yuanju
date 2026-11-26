import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  BookOpenText,
  Check,
  CheckCircle2,
  CircleAlert,
  Compass,
  Eye,
  FileCheck2,
  FileSearch,
  Fingerprint,
  GitCompareArrows,
  Layers3,
  LoaderCircle,
  MessageSquareText,
  Quote,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  WandSparkles
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { generatePresetBrief, loadPresetBrief } from '@/lib/caseData';

type Condition = { label: string; value: string };
type Source = { id: string; author: string; title: string; url: string; version: string };
type Focus = { id: string; label: string };
type Claim = {
  id: string;
  focusId: string;
  author: string;
  sourceId: string | null;
  type: string;
  evidenceForm: string;
  status: 'QUOTE' | 'SUMMARY' | 'UNSTATED' | 'UNVERIFIED';
  statusLabel: string;
  title: string;
  conditions: Condition[];
  quote: string;
  context: string;
  location: string;
  sourceVersion: string;
};
type Brief = {
  id: string;
  title: string;
  mode: string;
  modeLabel: string;
  updatedAt: string;
  question: string;
  sourceCount: number;
  sources: Source[];
  focuses: Focus[];
  claims: Claim[];
};

const statusStyle: Record<Claim['status'], { label: string; className: string; dot: string }> = {
  QUOTE: { label: '原文陈述', className: 'border-emerald-200 bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  SUMMARY: { label: '简报归纳', className: 'border-indigo-200 bg-indigo-50 text-indigo-800', dot: 'bg-indigo-500' },
  UNSTATED: { label: '资料未说明', className: 'border-amber-200 bg-amber-50 text-amber-900', dot: 'bg-amber-500' },
  UNVERIFIED: { label: '依据待核实', className: 'border-rose-200 bg-rose-50 text-rose-800', dot: 'bg-rose-500' }
};

const delay = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));

const trustStates = [
  { status: 'QUOTE', label: '原文陈述', note: '保留可核对原句', color: 'bg-emerald-500' },
  { status: 'SUMMARY', label: '简报归纳', note: '明确标注整理过程', color: 'bg-indigo-500' },
  { status: 'UNSTATED', label: '资料未说明', note: '让缺口直接可见', color: 'bg-amber-500' },
  { status: 'UNVERIFIED', label: '依据待核实', note: '不把线索当事实', color: 'bg-rose-500' }
];

const workflow = [
  { number: '01', icon: ScanSearch, title: '检索相关回答', description: '围绕问题收集候选资料，记录作者、原回答与取得时间。' },
  { number: '02', icon: Layers3, title: '拆成独立断言', description: '把数字、体验、建议和因果判断拆开，避免多个结论混在一句话里。' },
  { number: '03', icon: GitCompareArrows, title: '核对前提边界', description: '逐条检查对象、样本、场景和指标，判断不同回答是否真的可比。' },
  { number: '04', icon: FileCheck2, title: '生成证据简报', description: '输出结论、依据与资料缺口，让读者随时回到原文复核。' }
];

function App() {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [question, setQuestion] = useState('');
  const [activeFocus, setActiveFocus] = useState('all');
  const [selectedClaim, setSelectedClaim] = useState<Claim | null>(null);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState('准备资料');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPresetBrief()
      .then(data => setBrief(data as Brief))
      .catch(() => setError('暂时无法读取已整理案例，请重新打开文件或确认本地服务正在运行。'));
  }, []);

  const visibleClaims = useMemo(() => {
    if (!brief) return [];
    const mentionsHike = /徒步|八小时|长时间步行/.test(question);
    return brief.claims.filter(claim => {
      const matchesFocus = activeFocus === 'all' || claim.focusId === activeFocus;
      const canShowGap = claim.status !== 'UNSTATED' || mentionsHike;
      return matchesFocus && canShowGap;
    });
  }, [activeFocus, brief, question]);

  const selectedSource = selectedClaim && brief
    ? brief.sources.find(source => source.id === selectedClaim.sourceId)
    : undefined;

  async function generateBrief(input: string) {
    const normalized = input.trim();
    if (!normalized) {
      setError('请先输入一个具体问题，或者直接打开已整理案例。');
      return;
    }
    setLoading(true);
    setError(null);
    for (const nextStage of ['检索回答', '拆解问题', '核对引文', '整理简报']) {
      setStage(nextStage);
      await delay(220);
    }
    try {
      const result = await generatePresetBrief(normalized);
      setBrief(result.data);
      setActiveFocus('all');
      document.getElementById('brief')?.scrollIntoView({ behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '在线生成未完成');
    } finally {
      setLoading(false);
    }
  }

  function openPreset() {
    setQuestion('只带一支镜头，怎么选？');
    setError(null);
    document.getElementById('brief')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-white/60 bg-[#f6f7fb]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-5 md:px-8">
          <a href="#top" className="flex items-center gap-3" aria-label="前提首页">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#171821] text-white shadow-lg shadow-indigo-950/10">
              <Fingerprint className="h-5 w-5" />
            </span>
            <span>
              <strong className="block text-lg tracking-tight">前提</strong>
              <span className="hidden text-xs text-muted-foreground sm:block">可核对的知识简报</span>
            </span>
          </a>
          <nav className="flex items-center gap-1" aria-label="主导航">
            <a href="#why" className="hidden rounded-full px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-white hover:text-slate-950 md:block">为什么需要</a>
            <a href="#workflow" className="hidden rounded-full px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-white hover:text-slate-950 md:block">如何工作</a>
            <Button variant="outline" size="sm" onClick={openPreset}>查看案例</Button>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="relative isolate border-b border-border/70">
          <div className="hero-grid absolute inset-0 -z-20" />
          <div className="absolute -left-32 top-16 -z-10 h-80 w-80 rounded-full bg-violet-300/25 blur-3xl" />
          <div className="absolute -right-20 bottom-0 -z-10 h-96 w-96 rounded-full bg-lime-200/35 blur-3xl" />
          <div className="mx-auto grid max-w-7xl gap-14 px-5 py-16 md:px-8 md:py-24 lg:grid-cols-[1.07fr_.93fr] lg:items-center lg:py-28">
            <div>
              <Badge variant="outline" className="mb-7 border-indigo-200 bg-white/80 px-3 py-1.5 text-indigo-700">
                <Sparkles className="mr-1.5 h-3.5 w-3.5" /> AI × 知识与探索
              </Badge>
              <h1 className="max-w-3xl text-5xl font-semibold leading-[1.04] tracking-[-0.065em] text-[#11131a] sm:text-6xl lg:text-7xl">
                结论很快，<br /><span className="text-indigo-600">前提要看清。</span>
              </h1>
              <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-600 md:text-xl">
                把分散的知乎回答整理成一份可回到原文核对的简报。看清谁说了什么、在哪些条件下成立，以及资料没有说明什么。
              </p>

              <form
                className="mt-9 rounded-[1.7rem] border border-white/80 bg-white/90 p-2 shadow-lift backdrop-blur md:flex md:items-center md:gap-2"
                onSubmit={event => { event.preventDefault(); generateBrief(question); }}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
                  <Search className="h-5 w-5 shrink-0 text-slate-400" />
                  <Input
                    value={question}
                    onChange={event => setQuestion(event.target.value)}
                    className="border-0 bg-transparent px-1 shadow-none focus:ring-0"
                    placeholder="例如：只带一支镜头，怎么选？"
                    aria-label="输入问题"
                  />
                </div>
                <Button type="submit" size="lg" className="mt-2 w-full md:mt-0 md:w-auto" disabled={loading}>
                  {loading ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <FileSearch className="mr-2 h-4 w-4" />}
                  {loading ? stage : '生成简报'}
                </Button>
              </form>

              {error && (
                <div className="mt-4 flex max-w-2xl items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900" role="alert">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div><strong className="block">当前未生成新简报</strong>{error} <button className="font-semibold underline underline-offset-4" onClick={openPreset}>打开已整理案例</button></div>
                </div>
              )}

              <div className="mt-7 flex flex-wrap gap-x-7 gap-y-3 text-sm text-slate-500">
                <span className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" />固定案例无需密钥</span>
                <span className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" />保留作者与条件</span>
                <span className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" />一键回看原文</span>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-xl">
              <div className="absolute -left-5 -top-5 h-full w-full rounded-[2.2rem] border border-indigo-200/70 bg-indigo-100/70" />
              <Card className="relative overflow-hidden border-white/90 bg-[#151722] text-white shadow-[0_32px_90px_rgba(23,25,45,.28)]">
                <CardContent className="p-6 md:p-8">
                  <div className="flex items-center justify-between gap-4">
                    <Badge className="border-white/15 bg-white/10 text-white">已整理案例</Badge>
                    <span className="text-xs tracking-[.16em] text-white/45">BRIEF 001</span>
                  </div>
                  <h2 className="mt-8 text-3xl font-semibold leading-tight tracking-[-.04em]">旅行只带一支镜头，<br />焦段越长越好吗？</h2>
                  <div className="mt-8 space-y-3">
                    {[
                      ['24–200 mm 覆盖超过九成', 'SUMMARY', 'bg-indigo-400'],
                      ['50–400 mm 重量超过 1 kg', 'QUOTE', 'bg-emerald-400'],
                      ['八小时徒步体验', 'UNSTATED', 'bg-amber-400']
                    ].map(([text, status, color]) => (
                      <div key={status} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[.06] p-4">
                        <span className={cn('h-2.5 w-2.5 rounded-full', color)} />
                        <span className="min-w-0 flex-1 text-sm text-white/85">{text}</span>
                        <span className="text-[11px] font-semibold tracking-wide text-white/40">{status}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-white/45">
                    <span>2 篇回答 · 3 条公开断言</span>
                    <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" />证据边界可见</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section aria-label="简报可信状态" className="border-b border-border bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-2 px-5 md:grid-cols-4 md:px-8">
            {trustStates.map((item, index) => (
              <div key={item.status} className={cn('py-5 md:px-6', index > 0 && 'border-l border-border', index === 0 && 'md:pl-0')}>
                <div className="flex items-center gap-2 text-xs font-bold tracking-[.08em] text-slate-800">
                  <span className={cn('h-2 w-2 rounded-full', item.color)} />{item.status}
                </div>
                <p className="mt-1 text-sm font-semibold">{item.label}</p>
                <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="why" className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
          <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[.18em] text-indigo-600">Why premise matters</p>
              <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-5xl">一句结论，可能省略了最重要的一半。</h2>
              <p className="mt-6 text-base leading-8 text-muted-foreground">知识内容被转述得越短，作者、样本与场景越容易丢失。前提不急着给出一个更响亮的答案，而是先把结论成立的边界补回来。</p>
              <div className="mt-7 flex flex-wrap gap-2">
                {['谁说的', '基于什么', '适用于谁', '还有什么没说'].map(item => (
                  <span key={item} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600">{item}</span>
                ))}
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[2rem] border border-slate-200 bg-white p-5 shadow-lift sm:p-8">
              <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-indigo-100 blur-3xl" />
              <div className="relative grid gap-4 md:grid-cols-2">
                <article className="rounded-[1.5rem] bg-slate-100 p-5 sm:p-6">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-slate-500"><MessageSquareText className="h-4 w-4" />被转述的结论</div>
                  <p className="mt-8 text-2xl font-semibold leading-9 tracking-tight">“24–200 mm 能覆盖超过九成的拍摄需求。”</p>
                  <div className="mt-8 flex items-center gap-2 text-sm text-rose-700"><CircleAlert className="h-4 w-4" />听起来像一条通用规律</div>
                </article>
                <article className="rounded-[1.5rem] bg-[#171923] p-5 text-white sm:p-6">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-indigo-300"><Fingerprint className="h-4 w-4" />补全后的前提</div>
                  <p className="mt-6 text-lg font-semibold leading-8">在王波自己摄影初期拍摄的十几万张照片中，24–200 mm 覆盖超过九成。</p>
                  <div className="mt-6 space-y-2 text-sm text-white/65">
                    <p><span className="text-white/40">样本</span> · 作者个人早期照片</p>
                    <p><span className="text-white/40">指标</span> · 焦段覆盖比例</p>
                    <p><span className="text-white/40">边界</span> · 不代表所有旅行者</p>
                  </div>
                  <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-4 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4" />可以准确理解与复述</div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section id="brief" className="border-y border-border bg-white/60">
          <div className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
          <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[.18em] text-indigo-600">Evidence brief</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">一份能回到原句的简报</h2>
            </div>
            <p className="max-w-xl text-base leading-7 text-muted-foreground">同一问题下的经验经常谈论不同对象。前提把作者、样本、指标和场景一起保留下来，再决定两条结论能否比较。</p>
          </div>

          <Card className="overflow-hidden rounded-[2rem]">
            <div className="border-b border-border bg-white px-5 py-5 md:px-8 md:py-7">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <span className="mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><BookOpenText className="h-5 w-5" /></span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="border-indigo-200 bg-indigo-50 text-indigo-700">预置模式</Badge>
                      <span className="text-sm text-muted-foreground">{brief?.sourceCount ?? 2} 篇回答 · {brief?.updatedAt ?? '正在读取'}</span>
                    </div>
                    <h3 className="mt-2 text-xl font-semibold tracking-tight md:text-2xl">{brief?.question ?? '正在读取案例…'}</h3>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:flex">
                  {[['来源', brief?.sourceCount ?? 0], ['断言', brief?.claims.length ?? 0], ['状态', 3]].map(([label, value]) => (
                    <div key={label} className="min-w-20 rounded-2xl bg-slate-50 px-4 py-3 text-center">
                      <strong className="block text-xl">{value}</strong><span className="text-xs text-muted-foreground">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <CardContent className="bg-[#fafbff] p-4 md:p-8">
              <Tabs value={activeFocus} onValueChange={setActiveFocus}>
                <TabsList className="w-full justify-start overflow-x-auto bg-slate-100 md:w-auto">
                  {(brief?.focuses ?? [{ id: 'all', label: '全部断言' }, { id: 'range', label: '焦段覆盖' }, { id: 'weight', label: '徒步负重' }]).map(focus => (
                    <TabsTrigger value={focus.id} key={focus.id}>{focus.label}</TabsTrigger>
                  ))}
                </TabsList>
                <TabsContent value={activeFocus}>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {visibleClaims.map(claim => {
                      const style = statusStyle[claim.status];
                      return (
                        <article key={claim.id} className="group flex min-h-72 flex-col rounded-[1.6rem] border border-slate-200 bg-white p-5 transition duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lift md:p-6">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-sm font-semibold"><span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-xs">{claim.author.slice(0, 1)}</span>{claim.author}</div>
                            <Badge variant="outline" className={style.className}><span className={cn('mr-1.5 h-1.5 w-1.5 rounded-full', style.dot)} />{claim.status} · {style.label}</Badge>
                          </div>
                          <h4 className="mt-6 text-xl font-semibold leading-8 tracking-[-.025em]">{claim.title}</h4>
                          <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted-foreground">{claim.context}</p>
                          <div className="mt-auto flex items-end justify-between gap-4 border-t border-slate-100 pt-5">
                            <div><span className="block text-xs text-muted-foreground">依据形式</span><strong className="mt-1 block text-sm">{claim.evidenceForm}</strong></div>
                            <Button variant="secondary" size="sm" onClick={() => setSelectedClaim(claim)}>查看依据</Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {!visibleClaims.length && (
                    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-muted-foreground">当前关注点没有可公开展示的断言。</div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              [Layers3, '拆开复合结论', '数字、体验和建议分开呈现，避免一句话混入多个判断。'],
              [ShieldCheck, '保留适用条件', '对象、样本、场景和指标与结论一起显示。'],
              [Quote, '回到支撑原句', '点击断言即可查看上下文、版本和原回答链接。']
            ].map(([Icon, title, description]) => {
              const FeatureIcon = Icon as typeof Layers3;
              return (
                <div key={String(title)} className="rounded-3xl border border-border bg-white p-5">
                  <FeatureIcon className="h-5 w-5 text-indigo-600" />
                  <h3 className="mt-4 font-semibold">{String(title)}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{String(description)}</p>
                </div>
              );
            })}
          </div>
          </div>
        </section>

        <section id="workflow" className="relative overflow-hidden bg-[#171923] text-white">
          <div className="absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
            <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr] lg:items-end">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[.18em] text-indigo-300">From question to evidence</p>
                <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-5xl">不是替你相信，<br />而是帮你核对。</h2>
              </div>
              <p className="max-w-2xl text-base leading-8 text-white/60 lg:justify-self-end">从一个自然语言问题出发，保留每一步的信息来源。AI 负责整理与提示边界，原回答仍然是最终可复核的依据。</p>
            </div>

            <div className="mt-12 grid gap-px overflow-hidden rounded-[2rem] border border-white/10 bg-white/10 md:grid-cols-2 lg:grid-cols-4">
              {workflow.map(({ number, icon: Icon, title, description }) => (
                <article key={number} className="group bg-[#171923] p-6 transition hover:bg-white/[.04] md:p-7">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-[.16em] text-white/30">STEP {number}</span>
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/[.07] text-indigo-300 transition group-hover:bg-indigo-500 group-hover:text-white"><Icon className="h-5 w-5" /></span>
                  </div>
                  <h3 className="mt-12 text-lg font-semibold">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-white/50">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="states" className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-indigo-600">Visible uncertainty</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-5xl">不确定，不该藏在小字里。</h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">前提用四种明确状态区分“原文说了什么”和“系统做了什么”，让每条信息都带着自己的可信边界。</p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { code: 'QUOTE', name: '原文陈述', icon: Quote, tone: 'text-emerald-700 bg-emerald-50', text: '可以在来源中找到直接对应的原句，保留作者归属与上下文。' },
              { code: 'SUMMARY', name: '简报归纳', icon: WandSparkles, tone: 'text-indigo-700 bg-indigo-50', text: '由系统整理或合并表达，不伪装成作者逐字说过的话。' },
              { code: 'UNSTATED', name: '资料未说明', icon: Eye, tone: 'text-amber-800 bg-amber-50', text: '问题关心但当前资料没有回答，缺口本身也是重要结果。' },
              { code: 'UNVERIFIED', name: '依据待核实', icon: ShieldCheck, tone: 'text-rose-700 bg-rose-50', text: '只有线索或证据不足时保持待核实，不抢先输出确定结论。' }
            ].map(({ code, name, icon: Icon, tone, text }) => (
              <article key={code} className="rounded-[1.75rem] border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:shadow-lift">
                <div className={cn('grid h-12 w-12 place-items-center rounded-2xl', tone)}><Icon className="h-5 w-5" /></div>
                <p className="mt-7 text-xs font-bold tracking-[.14em] text-slate-400">{code}</p>
                <h3 className="mt-2 text-xl font-semibold">{name}</h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-border bg-[#eef0ff]">
          <div className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
            <div className="grid gap-10 lg:grid-cols-[.72fr_1.28fr]">
              <div>
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-600 text-white"><Compass className="h-5 w-5" /></div>
                <h2 className="mt-6 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">从一次选镜头，扩展到每个需要判断的问题。</h2>
                <p className="mt-5 leading-8 text-muted-foreground">当前 MVP 用摄影器材验证核心体验。相同的方法也可以迁移到其他知识密集、观点分散的主题。</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { tag: 'MVP · 已整理', title: '摄影器材选择', desc: '比较焦段、重量与使用场景，区分个人经验和可核对数值。', active: true },
                  { tag: '可扩展方向', title: '户外与数码装备', desc: '梳理规格、长期体验和具体使用条件，减少跨场景误用。' },
                  { tag: '可扩展方向', title: '学习与职业决策', desc: '保留经验来源、背景差异与适用人群，不把个案当公式。' },
                  { tag: '可扩展方向', title: '科普与争议话题', desc: '拆分事实、解释与立场，标出资料共识和仍待核实部分。' }
                ].map(item => (
                  <article key={item.title} className={cn('rounded-[1.5rem] border p-5 sm:p-6', item.active ? 'border-indigo-200 bg-white shadow-lift' : 'border-white/70 bg-white/55')}>
                    <Badge variant="outline" className={item.active ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'bg-white/70 text-slate-500'}>{item.tag}</Badge>
                    <h3 className="mt-5 text-lg font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.desc}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
          <div className="relative overflow-hidden rounded-[2.3rem] bg-indigo-600 px-6 py-10 text-white shadow-[0_30px_80px_rgba(79,70,229,.25)] sm:px-10 md:py-14 lg:px-14">
            <div className="absolute -right-16 -top-28 h-80 w-80 rounded-full border-[55px] border-white/[.07]" />
            <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <Badge className="border-white/15 bg-white/10 text-white">当前阶段 · MVP</Badge>
                <h2 className="mt-5 max-w-3xl text-3xl font-semibold tracking-[-.045em] sm:text-5xl">先体验一份真实案例，<br className="hidden sm:block" />再决定答案值不值得相信。</h2>
                <p className="mt-5 max-w-2xl leading-7 text-indigo-100">固定案例已可完整体验；知乎授权接入后，将开放实时检索与更多主题的在线简报。</p>
              </div>
              <Button size="lg" variant="secondary" className="w-full bg-white text-indigo-700 hover:bg-indigo-50 lg:w-auto" onClick={openPreset}>打开镜头案例 <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 md:grid-cols-[1fr_auto] md:items-end md:px-8">
          <div>
            <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#171821] text-white"><Fingerprint className="h-4 w-4" /></span><strong className="text-lg">前提</strong></div>
            <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">把分散回答整理成可回到原文核对的知识简报。固定案例用于验证核心体验。</p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <a href="#why" className="hover:text-slate-950">产品理念</a>
            <a href="#brief" className="hover:text-slate-950">案例简报</a>
            <a href="#workflow" className="hover:text-slate-950">工作方式</a>
            <span>在线检索等待知乎授权</span>
          </div>
        </div>
        <div className="border-t border-border px-5 py-4 text-center text-xs text-muted-foreground">前提 MVP · AI × 知识与探索</div>
      </footer>

      <Sheet open={Boolean(selectedClaim)} onOpenChange={open => !open && setSelectedClaim(null)}>
        <SheetContent>
          {selectedClaim && (
            <>
              <div className="pr-12">
                <Badge variant="outline" className={statusStyle[selectedClaim.status].className}>{selectedClaim.status} · {statusStyle[selectedClaim.status].label}</Badge>
                <SheetTitle className="mt-5">{selectedClaim.status === 'UNSTATED' ? '资料缺口' : '原文依据'}</SheetTitle>
                <SheetDescription className="mt-2">核对作者、条件和来源版本，不把原文说法扩大为通用事实。</SheetDescription>
              </div>
              <div className="mt-8">
                <p className="text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">断言</p>
                <p className="mt-3 text-lg font-semibold leading-8">{selectedClaim.title}</p>
              </div>
              <blockquote className="mt-7 rounded-3xl border border-indigo-100 bg-indigo-50/70 p-5 text-base leading-8 text-indigo-950">
                <Quote className="mb-3 h-5 w-5 text-indigo-500" />{selectedClaim.quote}
              </blockquote>
              <div className="mt-7 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">成立条件</p>
                {selectedClaim.conditions.map(condition => (
                  <div key={condition.label} className="grid gap-1 rounded-2xl border border-border bg-white p-4 sm:grid-cols-[7rem_1fr]">
                    <span className="text-sm text-muted-foreground">{condition.label}</span><strong className="text-sm leading-6">{condition.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-7 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                <strong className="block text-slate-900">来源定位</strong>{selectedClaim.location} · {selectedClaim.sourceVersion}
              </div>
              {selectedSource ? (
                <a href={selectedSource.url} target="_blank" rel="noreferrer" className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90">
                  打开知乎原回答 <ArrowUpRight className="ml-2 h-4 w-4" />
                </a>
              ) : (
                <p className="mt-7 text-sm text-muted-foreground">该事项来自资料范围核对，没有单独的原文链接。</p>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default App;
