import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiAssistantPanel } from './AiAssistantPanel';
import { AiSummary } from '@/lib/aiSummary';
import { bundledCases } from '@/lib/caseData';

const summary = (overview: string): AiSummary => ({
  overview,
  takeaways: [overview],
  sourceCount: 2,
  mode: 'SOURCE_SYNTHESIS'
});

describe('AiAssistantPanel topic memory', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the active summary as conversational context and resets immediately for a new brief', async () => {
    const caffeine = bundledCases.find(item => item.id === 'caffeine-sleep')!;
    const listening = bundledCases.find(item => item.id === 'safe-listening')!;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: { answer: '这是结合当前话题生成的回答。', evidence: [], hasArticleEvidence: false, memoryUsed: 0 } })
    });
    vi.stubGlobal('fetch', fetchMock);
    const caffeineSummary = summary('咖啡因摄入时间、剂量和个体代谢会共同影响睡眠。');
    const listeningSummary = summary('听力风险与音量、时长和耳道刺激共同相关。');
    const { rerender } = render(
      <AiAssistantPanel
        open
        onOpenChange={() => undefined}
        brief={caffeine}
        history={[]}
        summaryRequest={{ id: 'caffeine:1', brief: caffeine, summary: caffeineSummary }}
      />
    );

    let assistant = await screen.findByRole('dialog', { name: 'AI 对话助手' });
    expect(within(assistant).getByText('正在讨论：咖啡与睡眠')).toBeInTheDocument();
    fireEvent.change(within(assistant).getByRole('textbox', { name: '向 AI 提问' }), { target: { value: '还有哪些影响因素？' } });
    fireEvent.click(within(assistant).getByRole('button', { name: '发送问题' }));
    expect(await within(assistant).findByText('这是结合当前话题生成的回答。')).toBeInTheDocument();
    const firstBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(firstBody.topicSummary).toContain('共同影响睡眠');
    expect(firstBody.conversation[0].content).toContain('共同影响睡眠');

    rerender(
      <AiAssistantPanel
        open
        onOpenChange={() => undefined}
        brief={listening}
        history={[]}
        summaryRequest={{ id: 'listening:1', brief: listening, summary: listeningSummary }}
      />
    );
    assistant = await screen.findByRole('dialog', { name: 'AI 对话助手' });
    expect(within(assistant).getByText('正在讨论：耳机与听力')).toBeInTheDocument();
    expect(within(assistant).getByText(listeningSummary.overview)).toBeInTheDocument();
    expect(within(assistant).queryByText(caffeineSummary.overview)).not.toBeInTheDocument();
    expect(within(assistant).queryByText('还有哪些影响因素？')).not.toBeInTheDocument();
  });
});
