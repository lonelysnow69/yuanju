import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Eye, EyeOff, Link2, LoaderCircle, MessageCircleMore, Send, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AiConversationTurn, AiEvidence, askAiAssistant } from '@/lib/aiAssistant';
import { AiSummary } from '@/lib/aiSummary';
import { PresetBrief } from '@/lib/caseData';
import { SearchHistoryItem } from '@/lib/userLibrary';
import { cn } from '@/lib/utils';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  evidence?: AiEvidence[];
  hasArticleEvidence?: boolean;
};

type SummaryRequest = { id: string; summary: AiSummary; brief: PresetBrief } | null;

export function AiAssistantPanel({
  open,
  onOpenChange,
  brief,
  history,
  summaryRequest,
  visualMode = 'minimal'
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brief: PresetBrief;
  history: SearchHistoryItem[];
  summaryRequest: SummaryRequest;
  visualMode?: 'minimal' | 'fun';
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeBrief, setActiveBrief] = useState(brief);
  const [activeSummary, setActiveSummary] = useState<AiSummary | null>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showEvidence, setShowEvidence] = useState(true);
  const seenSummaryRequests = useRef(new Set<string>());
  const activeTopicKey = useRef(`${brief.id}:${brief.question}`);
  const messageEnd = useRef<HTMLDivElement | null>(null);
  const interestPrompts = useMemo(() => history.slice(0, 3).map(item => item.question), [history]);

  useEffect(() => {
    const nextTopicKey = `${brief.id}:${brief.question}`;
    if (nextTopicKey === activeTopicKey.current) return;
    activeTopicKey.current = nextTopicKey;
    setActiveBrief(brief);
    setActiveSummary(null);
    setMessages([]);
  }, [brief]);

  useEffect(() => {
    if (!summaryRequest || seenSummaryRequests.current.has(summaryRequest.id)) return;
    seenSummaryRequests.current.add(summaryRequest.id);
    const nextTopicKey = `${summaryRequest.brief.id}:${summaryRequest.brief.question}`;
    const topicChanged = nextTopicKey !== activeTopicKey.current;
    activeTopicKey.current = nextTopicKey;
    setActiveBrief(summaryRequest.brief);
    setActiveSummary(summaryRequest.summary);
    const evidence = summaryRequest.brief.claims.slice(0, 3).flatMap(claim => {
      const source = summaryRequest.brief.sources.find(item => item.id === claim.sourceId);
      return source?.provider === '知乎' ? [{ id: source.id, title: source.title, author: source.author, provider: source.provider, url: source.url }] : [];
    }).filter((item, index, values) => values.findIndex(candidate => candidate.id === item.id) === index);
    const summaryMessage: ChatMessage = {
      id: `summary:${summaryRequest.id}`,
      role: 'assistant',
      content: summaryRequest.summary.overview,
      evidence,
      hasArticleEvidence: evidence.length > 0
    };
    setMessages(current => {
      if (topicChanged) return [summaryMessage];
      return current.some(message => message.role === 'assistant' && message.content === summaryMessage.content)
        ? current
        : [...current, summaryMessage];
    });
  }, [summaryRequest]);

  useEffect(() => {
    if (open) messageEnd.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const question = input.trim();
    if (!question || loading) return;
    const conversation = messages.slice(-10).map(({ role, content }) => ({ role, content })) satisfies AiConversationTurn[];
    const userMessage: ChatMessage = { id: `user:${Date.now()}`, role: 'user', content: question };
    setMessages(current => [...current, userMessage]);
    setInput('');
    setLoading(true);
    try {
      const reply = await askAiAssistant(activeBrief, question, history, {
        topicSummary: activeSummary?.overview,
        conversation
      });
      setMessages(current => [...current, {
        id: `assistant:${Date.now()}`,
        role: 'assistant',
        content: reply.answer,
        evidence: reply.evidence,
        hasArticleEvidence: reply.hasArticleEvidence
      }]);
    } catch (caught) {
      setMessages(current => [...current, {
        id: `assistant:${Date.now()}`,
        role: 'assistant',
        content: caught instanceof Error ? caught.message : 'AI 暂时无法回答',
        evidence: [],
        hasArticleEvidence: false
      }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={cn('fixed bottom-5 left-5 z-[64] grid h-14 w-14 place-items-center rounded-full border border-white/30 text-white transition duration-300 hover:-translate-y-1 hover:scale-105 focus-visible:outline-none focus-visible:ring-4', visualMode === 'fun' ? 'bg-[radial-gradient(circle_at_35%_30%,#5bcbb0,#173c3b_68%)] shadow-[0_18px_45px_rgba(27,101,88,.45)] focus-visible:ring-amber-200' : 'bg-[linear-gradient(145deg,#171923,#4f46e5)] shadow-[0_18px_45px_rgba(49,46,129,.35)] focus-visible:ring-indigo-200')}
        aria-label="打开 AI 助手"
        onClick={() => onOpenChange(true)}
      >
        <MessageCircleMore className="h-6 w-6" />
        <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-lime-400" aria-hidden="true" />
      </button>

      <div className={cn('fixed inset-0 top-20 z-[70] transition', open ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!open}>
        <button type="button" aria-label="关闭 AI 助手遮罩" className={cn('absolute inset-0 bg-slate-950/20 backdrop-blur-[1px] transition-opacity', open ? 'opacity-100' : 'opacity-0')} onClick={() => onOpenChange(false)} />
        <aside
          className={cn('absolute left-0 flex w-full max-w-[27rem] flex-col border-r border-white/70 shadow-[24px_0_70px_rgba(30,41,59,.2)] backdrop-blur-xl transition-transform duration-300', visualMode === 'fun' ? 'fun-ai-scroll-panel inset-y-4 ml-4 overflow-hidden rounded-[1.6rem] border-[#9a6b36]/70 bg-[#f2dfb8]/95' : 'inset-y-0 bg-[#f8f9fd]/95', open ? 'translate-x-0' : '-translate-x-[120%]')}
          role="dialog"
          aria-modal="true"
          aria-label="AI 对话助手"
        >
          <header className="border-b border-slate-200/80 px-5 py-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200"><Bot className="h-5 w-5" /></span>
                <div><strong className="block text-lg text-slate-950">前提 AI</strong><span className="line-clamp-1 text-sm text-slate-500">正在讨论：{activeBrief.shortTitle || activeBrief.title}</span></div>
              </div>
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="关闭 AI 助手" onClick={() => onOpenChange(false)}><X className="h-5 w-5" /></Button>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-white/80 px-3 py-2.5">
              <span className="flex items-center gap-2 text-sm text-slate-600"><Sparkles className="h-4 w-4 text-indigo-500" />已参考 {history.length} 条搜索记录</span>
              <button type="button" role="switch" aria-checked={showEvidence} aria-label="显示回答依据" className="flex items-center gap-2 text-sm font-semibold text-slate-700" onClick={() => setShowEvidence(value => !value)}>
                {showEvidence ? <Eye className="h-4 w-4 text-indigo-600" /> : <EyeOff className="h-4 w-4 text-slate-400" />}
                依据
                <span className={cn('relative h-5 w-9 rounded-full transition', showEvidence ? 'bg-indigo-600' : 'bg-slate-200')} aria-hidden="true"><span className={cn('absolute top-1 h-3 w-3 rounded-full bg-white transition', showEvidence ? 'left-5' : 'left-1')} /></span>
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5" aria-live="polite">
            {messages.length === 0 && (
              <div className="rounded-[1.5rem] border border-slate-200 bg-white p-5 shadow-sm">
                <span className="text-sm font-semibold text-indigo-600">当前简报</span>
                <h2 className="mt-2 text-xl font-semibold leading-8 text-slate-950">{activeBrief.question}</h2>
                <p className="mt-3 text-sm leading-6 text-slate-500">可以继续问结论、适用条件或依据来源。</p>
                {interestPrompts.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <span className="text-xs text-slate-400">结合你的搜索记录</span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {interestPrompts.map(prompt => <button key={prompt} type="button" className="rounded-full bg-indigo-50 px-3 py-1.5 text-left text-xs text-indigo-700 transition hover:bg-indigo-100" onClick={() => setInput(prompt)}>{prompt}</button>)}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-4">
              {messages.map(message => (
                <div key={message.id} className={cn('flex', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={cn('max-w-[88%] rounded-[1.4rem] px-4 py-3 text-[15px] leading-7', message.role === 'user' ? 'rounded-br-md bg-[#171923] text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm')}>
                    <p>{message.content}</p>
                    {message.role === 'assistant' && !message.hasArticleEvidence && <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-amber-700">未找到相关文章，答案由AI思考得出</p>}
                    {message.role === 'assistant' && showEvidence && message.evidence && message.evidence.length > 0 && (
                      <div className="mt-3 space-y-2 border-t border-slate-100 pt-3" aria-label="回答依据">
                        {message.evidence.map(source => (
                          <a key={source.id} href={source.url} target="_blank" rel="noreferrer" className="block rounded-xl bg-slate-50 px-3 py-2.5 transition hover:bg-indigo-50">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600"><Link2 className="h-3.5 w-3.5" />{source.provider} · {source.author}</span>
                            <span className="mt-1 line-clamp-2 block text-xs leading-5 text-slate-600">{source.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && <div className="flex justify-start"><div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />正在查找相关知乎资料</div></div>}
              <div ref={messageEnd} />
            </div>
          </div>

          <form className="border-t border-slate-200/80 bg-white/85 p-4" onSubmit={submit}>
            <div className="flex items-center gap-2 rounded-[1.4rem] border border-slate-200 bg-white p-2 shadow-sm focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100">
              <Input value={input} onChange={event => setInput(event.target.value)} className="border-0 bg-transparent shadow-none focus:ring-0" aria-label="向 AI 提问" placeholder="继续追问这个结论…" />
              <Button type="submit" size="icon" className="shrink-0 rounded-2xl" disabled={!input.trim() || loading} aria-label="发送问题"><Send className="h-4 w-4" /></Button>
            </div>
          </form>
        </aside>
      </div>
    </>
  );
}

