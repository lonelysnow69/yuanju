const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE_FULL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'zhihu-search.json'), 'utf8'));
const FIXTURE_MIN = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'zhihu-search-minimal.json'), 'utf8'));

const { normalizeSearchResponse, isSummaryOnly } = require(path.join(ROOT, 'server', 'zhihu', 'normalize.js'));
const { buildSearchUrl, createZhihuProvider, normalizeCount, platformError } = require(path.join(ROOT, 'server', 'zhihu', 'provider.js'));
const { analyzeSelectedComments, buildLiveMetrics, commentSentiment, feedbackBenchmarks } = require(path.join(ROOT, 'server', 'zhihu', 'feedback.js'));
const { buildMessages, createZhidaProvider } = require(path.join(ROOT, 'server', 'zhihu', 'answer.js'));

test('normalize keeps the documented Code / Message / Data shape', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.ok, true);
  assert.equal(result.code, 0);
  assert.equal(result.message, 'success');
  assert.equal(result.hasMore, false);
  assert.equal(result.items.length, 2);
});

test('normalize preserves ids, source URLs and summary boundaries', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.items[0].contentId, '48391107693');
  assert.equal(result.items[1].contentId, '-2697607268607915718');
  assert.ok(result.items[0].url.includes('utm_medium=openapi_platform'));
  result.items.forEach(item => {
    assert.equal(item.textKind, 'SUMMARY');
    assert.equal(item.isFullText, false);
    assert.equal(isSummaryOnly(item), true);
  });
});

test('normalize strips highlight tags and keeps optional metadata', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.items[0].summary.includes('<em>'), false);
  assert.match(result.items[0].summary, /夜景/);
  assert.equal(result.items[0].voteUpCount, 2);
  assert.equal(result.items[0].commentCount, 1);
  assert.equal(result.items[0].comments.length, 1);
  assert.equal(result.items[0].favoriteCount, null);
  assert.equal(result.items[0].shareCount, null);
  assert.deepEqual(result.items[0].feedbackAvailability, { comments: true, votes: true, favorites: false, shares: false });
  assert.equal(result.items[1].authorBadgeText, '已认证机构号');
});

test('feedback analysis uses selected comments and never invents unavailable counters', () => {
  assert.equal(commentSentiment('这个回答很严谨，也很有用'), 'positive');
  assert.equal(commentSentiment('结论片面而且可能误导'), 'negative');
  assert.equal(commentSentiment('补充一个使用场景'), 'neutral');
  assert.deepEqual(analyzeSelectedComments([
    { content: '很专业，支持' },
    { content: '这个说法不准确' },
    { content: '补充案例' }
  ]), { positive: 1, negative: 1, neutral: 1 });

  const item = normalizeSearchResponse(FIXTURE_FULL).items[0];
  const metrics = buildLiveMetrics(item, feedbackBenchmarks([item]));
  assert.equal(metrics.credibility.factorMeta.favorites.label, '赞同认可');
  assert.match(metrics.credibility.factorMeta.favorites.rawLabel, /2 个赞同/);
  assert.equal(metrics.credibility.factorMeta.shares.available, false);
  assert.match(metrics.credibility.factorMeta.shares.rawLabel, /未提供分享数/);
});

test('normalize tolerates missing optional fields and drops malformed items', () => {
  const minimal = normalizeSearchResponse(FIXTURE_MIN).items[0];
  assert.equal(minimal.headline, '');
  assert.equal(minimal.createTime, null);
  assert.deepEqual(minimal.comments, []);
  const mixed = normalizeSearchResponse({ Code: 0, Data: { Items: [null, { Title: 'no id' }, FIXTURE_FULL.Data.Items[0]] } });
  assert.equal(mixed.items.length, 1);
});

test('normalize returns service errors without exposing fake items', () => {
  const result = normalizeSearchResponse({ Code: 20001, Message: 'invalid secret', Data: { Items: FIXTURE_FULL.Data.Items } });
  assert.equal(result.ok, false);
  assert.equal(result.code, 20001);
  assert.deepEqual(result.items, []);
});

test('buildSearchUrl follows the official API query casing and count limit', () => {
  const url = buildSearchUrl({ query: '如何选择适合夜景拍摄的镜头？', count: 99, sortBy: 'VoteUpCount:desc' });
  assert.equal(url.origin, 'https://developer.zhihu.com');
  assert.equal(url.pathname, '/api/v1/content/zhihu_search');
  assert.equal(url.searchParams.get('Query'), '如何选择适合夜景拍摄的镜头？');
  assert.equal(url.searchParams.get('Count'), '10');
  assert.equal(url.searchParams.get('SortBy'), 'VoteUpCount:desc');
  assert.equal(url.search.includes('secret'), false);
  assert.equal(normalizeCount(0), 1);
  assert.equal(normalizeCount(undefined), 10);
});

test('buildSearchUrl rejects an empty query', () => {
  assert.throws(() => buildSearchUrl({ query: '   ' }), /QUERY_REQUIRED/);
});

test('provider calls Zhihu over HTTP with Bearer auth and a unix timestamp', async () => {
  const calls = [];
  const provider = createZhihuProvider({
    accessSecret: 'test-secret-value',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, status: 200, json: async () => FIXTURE_FULL };
    }
  });
  const result = await provider.search({ query: '夜景镜头', count: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.items.length, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get('Count'), '5');
  assert.equal(calls[0].url.toString().includes('test-secret-value'), false);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-secret-value');
  assert.match(calls[0].options.headers['X-Request-Timestamp'], /^\d{10}$/);
});

test('provider reports missing auth without making a network request', async () => {
  let called = false;
  const provider = createZhihuProvider({ env: {}, fetchImpl: async () => { called = true; } });
  const result = await provider.search({ query: '夜景镜头' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'AUTH_NOT_CONFIGURED');
  assert.equal(called, false);
});

test('provider converts platform auth and rate-limit errors', async () => {
  assert.equal(platformError(20001).code, 'AUTH_FAILED');
  assert.equal(platformError(30001).code, 'RATE_LIMITED');
  const provider = createZhihuProvider({
    accessSecret: 'bad-secret',
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ Code: 20001, Message: 'invalid' }) })
  });
  const result = await provider.search({ query: '夜景镜头' });
  assert.equal(result.code, 'AUTH_FAILED');
  assert.doesNotMatch(result.message, /bad-secret/);
});

test('provider converts network failures and invalid JSON into stable errors', async () => {
  const offline = createZhihuProvider({ accessSecret: 'x', fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal((await offline.search({ query: '夜景镜头' })).code, 'ZHIHU_NETWORK_ERROR');
  const invalid = createZhihuProvider({ accessSecret: 'x', fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } }) });
  assert.equal((await invalid.search({ query: '夜景镜头' })).code, 'ZHIHU_INVALID_RESPONSE');
});

test('Zhihu direct-answer provider receives excerpts and returns a direct answer', async () => {
  const calls = [];
  const provider = createZhidaProvider({
    accessSecret: 'test-secret-value',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '食盐的主要成分是氯化钠，化学式为 NaCl。' } }] }) };
    }
  });
  const result = await provider.answer({
    question: '食盐的主要成分是什么？',
    claims: [{ title: '帖子标题', quote: '食盐的主要成分是氯化钠。' }]
  });
  assert.equal(result.ok, true);
  assert.match(result.answer, /NaCl/);
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.model, 'zhida-fast-1p5');
  assert.equal(body.stream, false);
  assert.match(body.messages[1].content, /氯化钠/);
  assert.equal(calls[0].url.includes('test-secret-value'), false);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-secret-value');
  assert.match(buildMessages({ question: '为什么？', claims: [{ quote: '因为焦虑。' }] })[0].content, /第一句话直接给答案/);
  const contextual = buildMessages({
    mode: 'chat',
    question: '还有哪些影响因素？',
    topicTitle: '咖啡与睡眠',
    topicSummary: '咖啡因摄入时间会影响睡眠。',
    conversation: [{ role: 'user', content: '下午喝咖啡会睡不好吗？' }],
    claims: [{ quote: '个体敏感度存在差异。' }]
  });
  assert.match(contextual[0].content, /理解省略的主语/);
  assert.match(contextual[0].content, /上一条回答尚未覆盖的新因素/);
  assert.match(contextual[1].content, /当前话题：咖啡与睡眠/);
  assert.match(contextual[1].content, /最近对话/);
});

const REAL_SECRET = process.env.ZHIHU_ACCESS_SECRET;
const realTest = REAL_SECRET ? test : test.skip;

realTest('real Zhihu API returns normalized search summaries', async () => {
  const provider = createZhihuProvider({ accessSecret: REAL_SECRET });
  const result = await provider.search({ query: '如何选择适合夜景拍摄的镜头？', count: 3 });
  assert.equal(result.ok, true);
  assert.ok(result.items.length > 0);
  result.items.forEach(item => {
    assert.equal(item.textKind, 'SUMMARY');
    assert.match(item.url, /^https:\/\//);
  });
});

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function requestJson(port, pathname, { method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const request = require('node:http').request({
      host: '127.0.0.1',
      port,
      path: pathname,
      method,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}
    }, response => {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { data += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body: data ? JSON.parse(data) : null }));
    });
    request.on('error', reject);
    request.end(payload || undefined);
  });
}

test('POST /api/search returns normalized online sources', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const provider = createZhihuProvider({ accessSecret: 'x', fetchImpl: async () => ({ ok: true, status: 200, json: async () => FIXTURE_FULL }) });
  const server = createServer({ zhihuProvider: provider });
  const port = await listen(server);
  t.after(() => server.close());
  const response = await requestJson(port, '/api/search', { method: 'POST', body: { query: '夜景镜头', count: 10 } });
  assert.equal(response.status, 200);
  assert.equal(response.body.sources.length, 2);
  assert.equal(response.body.sources[0].textKind, 'SUMMARY');
});

test('POST /api/summary synthesizes the supplied brief posts', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const server = createServer({
    zhihuProvider: createZhihuProvider({ env: {} }),
    zhidaProvider: { answer: async () => ({ ok: true, answer: '旅行镜头应在焦段覆盖和携带重量之间取舍。' }) }
  });
  const port = await listen(server);
  t.after(() => server.close());
  const response = await requestJson(port, '/api/summary', {
    method: 'POST',
    body: {
      question: '旅行镜头怎么选？',
      sourceCount: 2,
      claims: [
        { title: '帖子一', quote: '焦段需要结合拍摄场景。' },
        { title: '帖子二', quote: '重量会影响长时间步行体验。' }
      ]
    }
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.data.sourceCount, 2);
  assert.equal(response.body.data.mode, 'ZHIHU_DIRECT_ANSWER');
  assert.match(response.body.data.overview, /焦段覆盖和携带重量/);
  assert.doesNotMatch(response.body.data.overview, /帖子一|帖子二/);
});

test('POST /api/chat returns a direct answer with Zhihu evidence', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const answerCalls = [];
  const server = createServer({
    zhihuProvider: createZhihuProvider({ env: {} }),
    zhidaProvider: {
      answer: async input => {
        answerCalls.push(input);
        return { ok: true, answer: '镜头重量越大，长时间徒步时越容易增加负担。' };
      }
    }
  });
  const port = await listen(server);
  t.after(() => server.close());
  const response = await requestJson(port, '/api/chat', {
    method: 'POST',
    body: {
      question: '镜头重量会影响徒步吗？',
      currentQuestion: '旅行只带一支镜头，焦段是不是越长越好？',
      topicTitle: '旅行镜头',
      topicSummary: '镜头选择要兼顾焦段和重量。',
      conversation: [{ role: 'assistant', content: '长焦并不一定更适合旅行。' }],
      history: ['旅行摄影'],
      claims: [{ title: '镜头重量会影响徒步体验', context: '旅行场景', source: { id: 'z1', title: '旅行镜头', author: '答主', provider: '知乎', url: 'https://www.zhihu.com/question/1' } }]
    }
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.data.hasArticleEvidence, true);
  assert.equal(response.body.data.evidence[0].provider, '知乎');
  assert.match(response.body.data.answer, /重量/);
  assert.equal(response.body.data.conversationUsed, 1);
  assert.equal(answerCalls[0].mode, 'chat');
  assert.equal(answerCalls[0].question, '镜头重量会影响徒步吗？');
});

test('GET /api/brief turns Zhihu search results into a traceable online brief', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const provider = createZhihuProvider({ accessSecret: 'x', fetchImpl: async () => ({ ok: true, status: 200, json: async () => FIXTURE_FULL }) });
  // 直答置为未配置：本用例验证离线链路，卡片正文应来自本地摘要总结，不依赖外部接口。
  const server = createServer({ zhihuProvider: provider, zhidaProvider: { configured: false, answer: async () => ({ ok: false }) } });
  const port = await listen(server);
  t.after(() => server.close());
  const response = await requestJson(port, `/api/brief?question=${encodeURIComponent('夜景拍摄应该如何选择镜头？')}`);
  assert.equal(response.status, 200);
  assert.equal(response.body.mode, 'ONLINE');
  assert.equal(response.body.data.modeLabel, '知乎在线检索');
  assert.equal(response.body.data.sources.length, 2);
  assert.equal(response.body.data.claims[0].status, 'SUMMARY');
  const body = response.body.data.claims[0];
  // 正文是这条帖子的内容总结，不再是所有卡片共用的固定说明。
  assert.ok(!body.context.includes('不是回答全文'));
  assert.equal(body.digestSource, '摘要内容总结');
  assert.ok(body.context.length > 0 && body.context.length <= 121);
  assert.ok(body.conditions.some(condition => condition.value.includes('不是逐字引文')));
  assert.notEqual(body.context, response.body.data.claims[1].context);
  assert.equal(response.body.data.claims[0].metrics.credibility.mode, 'ZHIHU_AI');
  assert.equal(response.body.data.claims[0].metrics.credibility.signals.favorites, 2);
  assert.equal(response.body.data.claims[0].metrics.credibility.signals.shares, null);
  assert.equal(response.body.data.claims[0].metrics.credibility.factorMeta.shares.available, false);
  assert.match(response.body.data.sources[0].url, /^https:\/\//);
});

test('integration status exposes configuration state without exposing a secret', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const server = createServer({ zhihuProvider: createZhihuProvider({ accessSecret: 'never-return-me', fetchImpl: async () => ({}) }) });
  const port = await listen(server);
  t.after(() => server.close());
  const response = await requestJson(port, '/api/integrations/zhihu');
  assert.equal(response.status, 200);
  assert.equal(response.body.configured, true);
  assert.equal(response.body.transport, 'http-api');
  assert.equal(JSON.stringify(response.body).includes('never-return-me'), false);
});

test('routes return clear auth and validation errors', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const server = createServer({ zhihuProvider: createZhihuProvider({ env: {} }) });
  const port = await listen(server);
  t.after(() => server.close());
  const empty = await requestJson(port, '/api/search', { method: 'POST', body: { query: '  ' } });
  assert.equal(empty.status, 400);
  const missing = await requestJson(port, '/api/search', { method: 'POST', body: { query: '夜景镜头' } });
  assert.equal(missing.status, 503);
  assert.equal(missing.body.code, 'AUTH_NOT_CONFIGURED');
  const misuse = await requestJson(port, '/api/search');
  assert.equal(misuse.status, 405);
});

test('GET /api/brief strips markdown from Zhida-generated claim digests', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const provider = createZhihuProvider({ accessSecret: 'x', fetchImpl: async () => ({ ok: true, status: 200, json: async () => FIXTURE_FULL }) });
  const zhidaProvider = {
    configured: true,
    answer: async () => ({ ok: true, answer: '**优先选大光圈**，这样快门更快。其次看焦段和防抖。\n\n- 补充：夜景还要考虑手持稳定性。' })
  };
  const server = createServer({ zhihuProvider: provider, zhidaProvider });
  const port = await listen(server);
  t.after(() => server.close());
  const response = await requestJson(port, `/api/brief?question=${encodeURIComponent('夜景拍摄应该如何选择镜头？')}`);
  const body = response.body.data.claims[0];
  assert.equal(body.digestSource, '知乎直答内容总结');
  assert.ok(!/[*#`]/.test(body.context));
  assert.ok(!body.context.includes('- '));
  assert.match(body.context, /优先选大光圈/);
});
