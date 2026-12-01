import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  BookOpenText,
  Bookmark,
  CircleHelp,
  FileSearch,
  LibraryBig,
  SearchCheck,
  Sparkles,
  TowerControl,
  X
} from 'lucide-react';
import { cn } from '@/lib/utils';

type VisualMode = 'minimal' | 'fun';
type AppPage = 'search' | 'explore' | 'keywords';

type UsageGuideDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visualMode: VisualMode;
  page: AppPage;
};

const pageNames: Record<VisualMode, Record<AppPage, string>> = {
  fun: { search: '问道塔', keywords: '筑塔寻脉', explore: '九霄问榜' },
  minimal: { search: '搜索', keywords: '关键词探索', explore: '热门探索' }
};

const funSections = [
  {
    title: '问道塔 · 寻找典籍',
    icon: FileSearch,
    steps: ['在下方输入具体问题，点击「启塔寻卷」', '卷轴展开后可阅览原帖、收藏典籍', '点击「收卷入塔」收起本次结果']
  },
  {
    title: '筑塔寻脉 · 拆解问题',
    icon: TowerControl,
    steps: ['输入根关键词并「铸新塔」，最多七层', '从「灵识推演」选择子词，或自定下一层', '单击塔层选词；双击塔层进入塔内典籍']
  },
  {
    title: '塔内典籍 · 回到原文',
    icon: LibraryBig,
    steps: ['滚轮旋转视角，点击卷轴阅览知乎原帖', '每卷可单独收藏；点击「推门出塔」返回', '历史塔可点击切换，也可拖动调整位置']
  },
  {
    title: '九霄问榜 · 发现问题',
    icon: Sparkles,
    steps: ['切换主题榜单，选择塔层编号或右侧问题', '问题会自动带入问道塔，可继续寻卷']
  }
];

const minimalSections = [
  {
    title: '生成简报',
    icon: FileSearch,
    steps: ['在搜索框输入问题，点击「生成简报」', '查看回答标题、作者、摘要和资料状态']
  },
  {
    title: '核对来源',
    icon: SearchCheck,
    steps: ['点击「查看依据」核对条件与原文位置', '点击「阅览原帖」返回知乎原内容']
  },
  {
    title: 'AI 总结',
    icon: Sparkles,
    steps: ['打开「AI总结」，归纳共同观点与分歧', '重要结论仍需结合依据和原帖核对']
  },
  {
    title: '收藏与记录',
    icon: Bookmark,
    steps: ['收藏需要保留的内容', '从「我的」查看搜索记录、收藏和关注']
  }
];

export function UsageGuideDialog({ open, onOpenChange, visualMode, page }: UsageGuideDialogProps) {
  const isFun = visualMode === 'fun';
  const sections = isFun ? funSections : minimalSections;
  const modeName = isFun ? '趣味模式' : '简约模式';

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn('fixed inset-0 z-[80] backdrop-blur-sm', isFun ? 'bg-[#020b0f]/75' : 'bg-slate-950/45')} />
        <DialogPrimitive.Content
          data-visual-mode={visualMode}
          className={cn(
            'fixed left-1/2 top-1/2 z-[81] max-h-[82vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[1.75rem] border p-5 shadow-[0_30px_100px_rgba(2,8,23,.35)] outline-none sm:p-7',
            isFun
              ? 'border-amber-300/25 bg-[radial-gradient(circle_at_top_right,rgba(179,121,44,.18),transparent_34%),linear-gradient(145deg,#10252b,#07161c)] text-amber-50 shadow-black/60'
              : 'border-white/80 bg-[#f8f9fc] text-slate-950'
          )}
          aria-describedby="usage-guide-description"
        >
          <div className="pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('grid h-10 w-10 place-items-center rounded-2xl', isFun ? 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/20' : 'bg-indigo-600 text-white')}>
                <CircleHelp className="h-5 w-5" />
              </span>
              <span className={cn('rounded-full px-3 py-1 text-sm font-semibold', isFun ? 'bg-amber-300/10 text-amber-200' : 'bg-indigo-50 text-indigo-700')}>{modeName}</span>
              <span className={cn('text-sm', isFun ? 'text-amber-100/60' : 'text-slate-500')}>当前页面：{pageNames[visualMode][page]}</span>
            </div>
            <DialogPrimitive.Title className={cn('mt-5 text-2xl font-semibold tracking-tight sm:text-3xl', isFun && 'font-serif text-amber-100')}>如何使用{isFun ? '问塔' : '原据'}</DialogPrimitive.Title>
            <DialogPrimitive.Description id="usage-guide-description" className={cn('mt-2 text-base leading-7', isFun ? 'text-amber-100/65' : 'text-slate-600')}>
              提出问题，查看知乎资料，再回到原帖核对。下面只展示当前模式的操作方法。
            </DialogPrimitive.Description>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {sections.map(({ title, icon: Icon, steps }) => (
              <section key={title} className={cn('rounded-2xl border p-4', isFun ? 'border-amber-200/15 bg-black/15' : 'border-slate-200 bg-white shadow-sm')}>
                <div className="flex items-center gap-2.5">
                  <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', isFun ? 'bg-amber-300/10 text-amber-300' : 'bg-indigo-50 text-indigo-600')}><Icon className="h-4 w-4" /></span>
                  <h3 className={cn('font-semibold', isFun && 'font-serif text-amber-100')}>{title}</h3>
                </div>
                <ol className={cn('mt-3 space-y-2 pl-5 text-sm leading-6', isFun ? 'text-amber-50/72' : 'text-slate-600')}>
                  {steps.map(step => <li key={step} className="list-decimal pl-1 marker:font-semibold">{step}</li>)}
                </ol>
              </section>
            ))}
          </div>

          <div className={cn('mt-5 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm leading-6', isFun ? 'bg-amber-300/10 text-amber-100/75' : 'bg-indigo-50 text-indigo-900')}>
            <BookOpenText className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{isFun ? '推荐顺序：问道塔寻卷 → 筑塔寻脉拆词 → 双击塔层读原帖。' : '推荐顺序：生成简报 → 查看依据 → 阅览原帖；AI 总结仅作辅助。'}</p>
          </div>

          <DialogPrimitive.Close className={cn('absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full transition focus:outline-none focus:ring-2', isFun ? 'bg-white/5 text-amber-100/70 hover:bg-white/10 hover:text-amber-50 focus:ring-amber-300/40' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-950 focus:ring-indigo-300')}>
            <X className="h-4 w-4" />
            <span className="sr-only">关闭使用说明</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
