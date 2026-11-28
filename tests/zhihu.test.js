const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE_FULL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'zhihu-search.json'), 'utf8'));
const FIXTURE_MIN = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'zhihu-search-minimal.json'), 'utf8'));

const { normalizeSearchResponse, isSummaryOnly } = require(path.join(ROOT, 'server', 'zhihu', 'normalize.js'));
const { createZhihuProvider, resolveBinaryPath, buildSearchArgs } = require(path.join(ROOT, 'server', 'zhihu', 'provider.js'));

// ---------- normalize ----------

test('normalize keeps the top-level Code / Message / Data shape', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.ok, true);
  assert.equal(result.code, 0);
  assert.equal(result.message, 'success');
  assert.equal(result.hasMore, false);
  assert.equal(result.items.length, 2);
});

test('normalize keeps ContentID as a string, including negative ids', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(typeof result.items[0].contentId, 'string');
  assert.equal(result.items[0].contentId, '48391107693');
  assert.equal(typeof result.items[1].contentId, 'string');
  assert.equal(result.items[1].contentId, '-2697607268607915718');
  assert.ok(result.items.every(item => typeof item.contentId === 'string'));
});

test('normalize preserves the Url verbatim, including UTM tracking params', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  const original = FIXTURE_FULL.Data.Items.map(item => item.Url);
  assert.deepEqual(result.items.map(item => item.url), original);
  assert.ok(result.items[0].url.includes('utm_medium=openapi_platform'));
});

test('normalize marks ContentText as a summary and never as a quote', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  result.items.forEach(item => {
    assert.equal(item.textKind, 'SUMMARY');
    assert.notEqual(item.textKind, 'QUOTE');
    assert.equal(item.isFullText, false);
    assert.equal(typeof item.summary, 'string');
  });
  assert.equal(isSummaryOnly(result.items[0]), true);
});

test('normalize strips <em> highlight tags but keeps the words', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.items[0].summary.includes('<em>'), false);
  assert.match(result.items[0].summary, /夜景/);
});

test('normalize tolerates missing optional fields instead of throwing', () => {
  const result = normalizeSearchResponse(FIXTURE_MIN);
  assert.equal(result.items.length, 1);
  const item = result.items[0];
  assert.equal(item.headline, '');
  assert.equal(item.authorSignature, '');
  assert.equal(item.createTime, null);
  assert.deepEqual(item.comments, []);
  assert.equal(item.authorBadge, '');
});

test('normalize keeps optional fields when the server does send them', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.items[0].headline, '示例简介。');
  assert.equal(result.items[0].authorSignature, 'example-author-token');
  assert.equal(result.items[0].createTime, 1733356800);
  assert.equal(result.items[0].comments.length, 1);
  assert.equal(result.items[1].authorBadgeText, '已认证机构号');
});

test('normalize maps authority level and vote/comment counts', () => {
  const result = normalizeSearchResponse(FIXTURE_FULL);
  assert.equal(result.items[0].voteUpCount, 2);
  assert.equal(result.items[0].commentCount, 1);
  assert.equal(result.items[0].authorityLevel, '4');
  assert.equal(result.items[1].voteUpCount, 135);
});

test('normalize reports a service-level error without pretending success', () => {
  const result = normalizeSearchResponse({ Code: 40001, Message: 'quota exceeded' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 40001);
  assert.equal(result.message, 'quota exceeded');
  assert.deepEqual(result.items, []);
});

test('normalize treats an empty item list as a successful empty result', () => {
  const result = normalizeSearchResponse({ Code: 0, Message: 'success', Data: { HasMore: false, Items: [] } });
  assert.equal(result.ok, true);
  assert.deepEqual(result.items, []);
});

test('normalize drops malformed items instead of failing the whole response', () => {
  const result = normalizeSearchResponse({ Code: 0, Data: { Items: [null, { Title: 'no id' }, FIXTURE_FULL.Data.Items[0]] } });
  assert.equal(result.ok, true);
  assert.equal(result.items.length, 1);
});

// ---------- provider ----------

test('buildSearchArgs builds the documented search invocation', () => {
  const args = buildSearchArgs({ query: '如何选择适合夜景拍摄的镜头？', count: 10 });
  assert.deepEqual(args, ['search', 'zhihu', '--query', '如何选择适合夜景拍摄的镜头？', '--count', '10']);
});

test('buildSearchArgs clamps count into the documented 1..10 range', () => {
  assert.deepEqual(buildSearchArgs({ query: 'a', count: 99 }).slice(-1), ['10']);
  assert.deepEqual(buildSearchArgs({ query: 'a', count: 0 }).slice(-1), ['1']);
  assert.deepEqual(buildSearchArgs({ query: 'a' }).slice(-1), ['10']);
});

test('buildSearchArgs rejects an empty query', () => {
  assert.throws(() => buildSearchArgs({ query: '   ' }), /QUERY_REQUIRED/);
});

test('resolveBinaryPath prefers an explicit binary path', () => {
  assert.equal(resolveBinaryPath({ binaryPath: '/custom/zhihu-cli' }), '/custom/zhihu-cli');
});

test('resolveBinaryPath does not invent a binary path when none is configured', () => {
  const previous = process.env.ZHIHU_CLI_BIN;
  delete process.env.ZHIHU_CLI_BIN;
  try {
    assert.equal(resolveBinaryPath({}), null);
  } finally {
    if (previous !== undefined) process.env.ZHIHU_CLI_BIN = previous;
  }
});

test('resolveBinaryPath reads ZHIHU_CLI_BIN from the environment', () => {
  const previous = process.env.ZHIHU_CLI_BIN;
  process.env.ZHIHU_CLI_BIN = '/env/zhihu-cli';
  try {
    assert.equal(resolveBinaryPath({}), '/env/zhihu-cli');
  } finally {
    if (previous === undefined) delete process.env.ZHIHU_CLI_BIN;
    else process.env.ZHIHU_CLI_BIN = previous;
  }
});

test('provider parses stdout from an injected runner without touching the network', async () => {
  const calls = [];
  const provider = createZhihuProvider({
    binaryPath: '/fake/zhihu-cli',
    run: async (args, options) => {
      calls.push({ args, options });
      return { stdout: JSON.stringify(FIXTURE_FULL), stderr: '', code: 0 };
    }
  });
  const result = await provider.search({ query: '夜景镜头', count: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.items.length, 2);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args, ['search', 'zhihu', '--query', '夜景镜头', '--count', '5']);
  assert.equal(calls[0].options.binaryPath, '/fake/zhihu-cli');
});

test('provider never passes a secret on the command line', async () => {
  const seen = [];
  const provider = createZhihuProvider({
    binaryPath: '/fake/zhihu-cli',
    run: async args => {
      seen.push(args.join(' '));
      return { stdout: JSON.stringify(FIXTURE_FULL), stderr: '', code: 0 };
    }
  });
  await provider.search({ query: '夜景镜头' });
  // 参数里只允许出现搜索命令本身，不允许出现任何凭据开关或 40 位十六进制串。
  assert.ok(seen.every(line => !/--secret|access.?secret/i.test(line)));
  assert.ok(seen.every(line => !/[0-9a-f]{40}/i.test(line)));
});

test('provider surfaces a missing binary as CLI_UNAVAILABLE, not a crash', async () => {
  const provider = createZhihuProvider({
    binaryPath: '/fake/zhihu-cli',
    run: async () => { const error = new Error('spawn ENOENT'); error.code = 'ENOENT'; throw error; }
  });
  const result = await provider.search({ query: '夜景镜头' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'CLI_UNAVAILABLE');
});

test('provider surfaces invalid JSON on stdout as CLI_INVALID_OUTPUT', async () => {
  const provider = createZhihuProvider({
    binaryPath: '/fake/zhihu-cli',
    run: async () => ({ stdout: 'not json', stderr: '', code: 0 })
  });
  const result = await provider.search({ query: '夜景镜头' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'CLI_INVALID_OUTPUT');
});

test('provider surfaces a non-zero exit code with its stderr', async () => {
  const provider = createZhihuProvider({
    binaryPath: '/fake/zhihu-cli',
    run: async () => ({ stdout: '', stderr: 'boom', code: 3 })
  });
  const result = await provider.search({ query: '夜景镜头' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'CLI_FAILED');
  assert.match(result.message, /boom/);
});

test('provider reports NOT_CONFIGURED when no binary path is known', async () => {
  const provider = createZhihuProvider({ env: {} });
  const result = await provider.search({ query: '夜景镜头' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'CLI_NOT_CONFIGURED');
});

// ---------- real CLI (opt-in) ----------

const REAL_CLI = process.env.ZHIHU_CLI_BIN;
const realTest = REAL_CLI ? test : test.skip;

realTest('real CLI returns normalized Zhihu search items', async () => {
  const provider = createZhihuProvider({ binaryPath: REAL_CLI });
  const result = await provider.search({ query: '如何选择适合夜景拍摄的镜头？', count: 10 });
  assert.equal(result.ok, true);
  assert.ok(Array.isArray(result.items));
  result.items.forEach(item => {
    assert.equal(typeof item.contentId, 'string');
    assert.equal(item.textKind, 'SUMMARY');
    assert.match(item.url, /^https:\/\//);
  });
});

// ---------- /api/search route ----------

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function postJson(port, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const request = require('node:http').request(
      { host: '127.0.0.1', port, path: pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } },
      response => {
        let data = '';
        response.setEncoding('utf8');
        response.on('data', chunk => { data += chunk; });
        response.on('end', () => resolve({ status: response.statusCode, body: data ? JSON.parse(data) : null }));
      }
    );
    request.on('error', reject);
    request.end(payload);
  });
}

test('POST /api/search returns normalized sources from the injected provider', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const provider = createZhihuProvider({
    binaryPath: '/fake/zhihu-cli',
    run: async () => ({ stdout: JSON.stringify(FIXTURE_FULL), stderr: '', code: 0 })
  });
  const server = createServer({ zhihuProvider: provider });
  const port = await listen(server);
  t.after(() => server.close());

  const response = await postJson(port, '/api/search', { query: '夜景镜头', count: 10 });
  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.query, '夜景镜头');
  assert.equal(response.body.sources.length, 2);
  const source = response.body.sources[0];
  assert.equal(source.contentId, '48391107693');
  assert.equal(source.textKind, 'SUMMARY');
  assert.ok(source.url.includes('utm_medium=openapi_platform'));
});

test('POST /api/search rejects an empty query with 400', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const provider = createZhihuProvider({ binaryPath: '/fake/zhihu-cli', run: async () => ({ stdout: '{}', stderr: '', code: 0 }) });
  const server = createServer({ zhihuProvider: provider });
  const port = await listen(server);
  t.after(() => server.close());

  const response = await postJson(port, '/api/search', { query: '  ' });
  assert.equal(response.status, 400);
  assert.equal(response.body.code, 'QUERY_REQUIRED');
});

test('POST /api/search reports an unconfigured CLI with a clear code', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const provider = createZhihuProvider({ env: {} });
  const server = createServer({ zhihuProvider: provider });
  const port = await listen(server);
  t.after(() => server.close());

  const response = await postJson(port, '/api/search', { query: '夜景镜头' });
  assert.equal(response.status, 503);
  assert.equal(response.body.ok, false);
  assert.equal(response.body.code, 'CLI_NOT_CONFIGURED');
});

test('GET /api/search is rejected as a method misuse', async t => {
  const { createServer } = require(path.join(ROOT, 'server', 'index.js'));
  const server = createServer({});
  const port = await listen(server);
  t.after(() => server.close());

  const status = await new Promise((resolve, reject) => {
    require('node:http').get({ host: '127.0.0.1', port, path: '/api/search' }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(status, 405);
});
