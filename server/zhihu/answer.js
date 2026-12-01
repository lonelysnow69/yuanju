const DEFAULT_ANSWER_URL = 'https://developer.zhihu.com/v1/chat/completions';
const DEFAULT_MODEL = 'zhida-fast-1p5';
const DEFAULT_TIMEOUT_MS = 30_000;

function compact(value, maxLength = 520) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function buildMessages({ question, claims = [], mode = 'summary', topicTitle = '', currentQuestion = '', topicSummary = '', conversation = [] } = {}) {
  const excerpts = claims
    .map(claim => compact(claim?.quote || claim?.context || '', 520))
    .filter(Boolean)
    .slice(0, 8);
  if (mode === 'digest') {
    return [
      {
        role: 'system',
        content: '你是“前提”的单篇内容总结器：把这一篇知乎摘要浓缩成卡片正文。第一句直接说清这篇帖子对当前问题的结论；如果摘要给了理由、数字或适用条件，第二句保留最关键的一项。只写摘要里出现过的内容，摘要只谈到局部就只写局部，不评价帖子质量、不和其他帖子比较、不补充建议。禁止出现“这篇回答”“作者认为”“根据摘要”“本文”这类话术，也不复述标题。数字必须与摘要完全一致，不得换算、四舍五入或新增。全文 40 至 90 个汉字，一到两句，输出纯文本，不用列表、不用 Markdown、不加引号。'
      },
      {
        role: 'user',
        content: [
          `当前问题：${compact(question, 160)}`,
          topicTitle ? `帖子标题：${compact(topicTitle, 120)}` : '',
          `帖子摘要：\n${compact(claims[0]?.quote || claims[0]?.context || '', 900)}`
        ].filter(Boolean).join('\n\n')
      }
    ];
  }
  return [
    {
      role: 'system',
      content: mode === 'chat'
        ? '你是“前提”的对话助手。结合当前话题、最近对话和知乎摘要理解省略的主语与指代；第一句话直接回答用户真正追问的内容，不要复述帖子标题，也不要说“根据帖子”。对“还有”“其他”“除此之外”一类补充式追问，必须给出上一条回答尚未覆盖的新因素，不能重复上一结论。用户明确提出新对象时立即切换话题，不沿用旧主语。优先使用知乎摘要；摘要不足时可以用可靠常识补充，但不要编造具体数据。全文控制在 80 至 180 个汉字，输出纯文本。'
        : '你是“前提”的回答生成器。只根据用户提供的知乎摘要回答问题。第一句话直接给答案，不要说“根据帖子”“资料显示”或复述帖子标题；随后用一到两句补充原因、条件或分歧。全文控制在 80 至 180 个汉字。不要编造摘要中没有的信息。若证据不足，直接说明缺少什么。输出纯文本，不使用标题、列表或 Markdown。'
    },
    {
      role: 'user',
      content: [
        topicTitle || currentQuestion ? `当前话题：${compact(topicTitle || currentQuestion, 120)}` : '',
        topicSummary ? `当前结论：${compact(topicSummary, 280)}` : '',
        Array.isArray(conversation) && conversation.length
          ? `最近对话：\n${conversation.slice(-8).map(turn => `${turn.role === 'assistant' ? 'AI' : '用户'}：${compact(turn.content, 180)}`).join('\n')}`
          : '',
        `问题：${compact(question, 160)}`,
        `知乎摘要：\n${excerpts.map((excerpt, index) => `[${index + 1}] ${excerpt}`).join('\n')}`
      ].filter(Boolean).join('\n\n')
    }
  ];
}

function createZhidaProvider(options = {}) {
  const env = options.env || process.env;
  const accessSecret = options.accessSecret || env.ZHIHU_ACCESS_SECRET || '';
  const answerUrl = options.answerUrl || env.ZHIHU_ANSWER_URL || DEFAULT_ANSWER_URL;
  const model = options.model || env.ZHIHU_ANSWER_MODEL || DEFAULT_MODEL;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const defaultTimeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

  async function answer(input = {}) {
    const question = String(input.question || '').trim();
    const claims = Array.isArray(input.claims) ? input.claims : [];
    if (!question) return { ok: false, code: 'QUESTION_REQUIRED', message: '缺少需要回答的问题。' };
    if (!claims.some(claim => String(claim?.quote || claim?.context || '').trim())) {
      return { ok: false, code: 'SOURCE_REQUIRED', message: '缺少可用于回答的知乎摘要。' };
    }
    if (!accessSecret) return { ok: false, code: 'AUTH_NOT_CONFIGURED', message: '知乎直答尚未配置。' };
    if (typeof fetchImpl !== 'function') return { ok: false, code: 'FETCH_UNAVAILABLE', message: '当前环境无法请求知乎直答。' };

    const controller = new AbortController();
    // 单篇摘要改写可以给更短的预算，避免一张简报等满 30 秒。
    const timeoutMs = Number.isFinite(input.timeoutMs) && input.timeoutMs > 0 ? input.timeoutMs : defaultTimeoutMs;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(answerUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessSecret}`,
          'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ model, messages: buildMessages({ ...input, question, claims }), stream: false }),
        signal: controller.signal
      });
    } catch (error) {
      return {
        ok: false,
        code: error?.name === 'AbortError' ? 'ZHIHU_ANSWER_TIMEOUT' : 'ZHIHU_ANSWER_NETWORK_ERROR',
        message: error?.name === 'AbortError' ? '知乎直答超时。' : '暂时无法连接知乎直答。'
      };
    } finally {
      clearTimeout(timer);
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      return { ok: false, code: 'ZHIHU_ANSWER_INVALID_RESPONSE', message: '知乎直答返回了无法解析的数据。' };
    }
    const content = compact(payload?.choices?.[0]?.message?.content, 800);
    if (!response.ok || !content) {
      return { ok: false, code: payload?.error?.code || 'ZHIHU_ANSWER_ERROR', message: payload?.error?.message || '知乎直答暂时不可用。' };
    }
    return { ok: true, answer: content, model };
  }

  return { answer, configured: Boolean(accessSecret), model, transport: 'zhihu-direct-answer' };
}

module.exports = { buildMessages, createZhidaProvider, DEFAULT_ANSWER_URL, DEFAULT_MODEL };
