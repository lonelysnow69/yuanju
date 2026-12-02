const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildAiChatReply, buildAiSummary, buildBrief, buildClaimDigest, buildOnlineBrief, clearDigestCache, contextualChatQuestion, createOAuthClient, getLanAddresses, isSpaRoute, mimeFor, parseBatchDigests, readCases, refineClaimDigests, PRESET_QUESTION } = require('../server/index');
const { createExploreStore } = require('../server/explore');

test('fixed case returns a preset brief', () => {
  const result = buildBrief(PRESET_QUESTION);
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'PRESET');
  assert.equal(result.data.id, 'lens-selection');
  assert.equal(result.data.claims.length, 4);
});

test('case library exposes four distinct briefs with mostly Zhihu sources', () => {
  const cases = readCases();
  assert.equal(cases.length, 4);
  assert.equal(new Set(cases.map(item => item.id)).size, 4);
  assert.ok(cases.every(item => item.relatedQuestions.length === 3));
  assert.ok(cases.slice(1).every(item => item.sources.filter(source => source.provider === '知乎').length >= 2));
});

test('a related question is not silently replaced by its parent preset case', () => {
  const result = buildBrief('充到 80% 和充到 100%，该怎么选？');
  assert.equal(result.ok, false);
  assert.equal(result.mode, 'ONLINE');
  assert.equal(result.code, 'ONLINE_NOT_CONFIGURED');
});

test('empty question returns a user-facing validation error', () => {
  const result = buildBrief('');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'QUESTION_REQUIRED');
});

test('unknown question never pretends to be generated', () => {
  const result = buildBrief('我想买一台相机');
  assert.equal(result.ok, false);
  assert.equal(result.mode, 'ONLINE');
  assert.equal(result.code, 'ONLINE_NOT_CONFIGURED');
  assert.ok(result.fallback);
});

test('AI summary is synthesized only from the supplied brief claims', () => {
  const result = buildAiSummary({
    question: '旅行只带一支镜头怎么选？',
    sourceCount: 2,
    claims: [
      { title: '旅行镜头怎么选 - 知乎', quote: '24–200 mm 可以覆盖大部分旅行场景。' },
      { title: '镜头重量讨论 - 知乎', quote: '长焦镜头的重量会影响长时间步行体验。' },
      { title: '重复帖子标题 - 知乎', quote: '24–200 mm 可以覆盖大部分旅行场景。' }
    ]
  });
  assert.equal(result.mode, 'SOURCE_SYNTHESIS');
  assert.equal(result.sourceCount, 2);
  assert.equal(result.takeaways.length, 2);
  assert.ok(result.takeaways.every(item => !/[。！？!?；;]$/.test(item)));
  assert.match(result.overview, /24–200 mm/);
  assert.doesNotMatch(result.overview, /旅行镜头怎么选/);
  assert.doesNotMatch(result.overview, /综合当前|回到原文|关于“/);
});

test('AI summary keeps a generated answer concise and strips model formatting', () => {
  const result = buildAiSummary({ question: '食盐的主要成分是什么？', sourceCount: 1, claims: [{ quote: '食盐的主要成分是氯化钠。' }] },
    '**食盐的主要成分是氯化钠，化学式为 NaCl。** 可以从几个层面理解： **1. 成分作用** 氯化钠提供食盐的主要咸味。 **2. 额外背景** 这段内容不应进入简短答案。');
  assert.equal(result.mode, 'ZHIHU_DIRECT_ANSWER');
  assert.match(result.overview, /氯化钠.*NaCl/);
  assert.match(result.overview, /主要咸味/);
  assert.doesNotMatch(result.overview, /\*\*|几个机制|成分作用|额外背景|1\./);
  assert.doesNotMatch(result.overview, /。。|^[^“”]+”[，,]/);
  assert.match(result.overview, /[。！？]$/);
  assert.ok(result.overview.length < 180);
});

test('AI chat prefers matching Zhihu claims and reports when no article matches', () => {
  const claims = [{
    title: '长焦镜头的重量会影响步行体验。',
    context: '适合旅行徒步场景',
    source: { id: 'source-1', title: '旅行镜头怎么选', author: '知乎作者', provider: '知乎', url: 'https://www.zhihu.com/question/1' }
  }];
  const matched = buildAiChatReply({ question: '镜头重量会影响徒步吗？', history: ['旅行摄影'], claims });
  assert.equal(matched.hasArticleEvidence, true);
  assert.equal(matched.evidence.length, 1);
  assert.match(matched.answer, /重量/);
  assert.equal(matched.memoryUsed, 1);

  const missing = buildAiChatReply({ question: '租房隔音怎么判断？', history: ['旅行摄影'], claims });
  assert.equal(missing.hasArticleEvidence, false);
  assert.equal(missing.evidence.length, 0);
});

test('AI chat resolves omitted subjects from the active topic and recent conversation', () => {
  const input = {
    question: '还有哪些影响因素？',
    currentQuestion: '下午喝咖啡，晚上一定会睡不好吗？',
    topicTitle: '咖啡与睡眠',
    topicSummary: '睡眠会受到咖啡因剂量、摄入时间和个体代谢差异影响。',
    conversation: [
      { role: 'assistant', content: '下午喝咖啡不一定让所有人都睡不好。' },
      { role: 'user', content: '那睡眠呢？' }
    ],
    claims: [{
      title: '睡眠还会受到咖啡因剂量、代谢速度和入睡时间影响。',
      context: '讨论咖啡与睡眠',
      source: { id: 'sleep-1', title: '咖啡与睡眠', author: '知乎作者', provider: '知乎', url: 'https://www.zhihu.com/question/2' }
    }]
  };
  assert.match(contextualChatQuestion(input), /当前话题是“咖啡与睡眠”/);
  assert.match(contextualChatQuestion(input), /补充式追问.*不要重复上一结论/);
  const reply = buildAiChatReply(input);
  assert.equal(reply.hasArticleEvidence, true);
  assert.equal(reply.conversationUsed, 2);
  assert.match(reply.answer, /睡眠.*剂量.*代谢/);
  assert.equal(contextualChatQuestion({ ...input, question: '租房时怎样判断隔音？' }), '租房时怎样判断隔音？');
});

test('LAN address discovery only returns IPv4 address strings', () => {
  assert.ok(Array.isArray(getLanAddresses()));
  assert.ok(getLanAddresses().every(address => /^\d{1,3}(\.\d{1,3}){3}$/.test(address)));
});

test('direct file opening shows a localhost instruction instead of a blank page', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /window\.location\.protocol === 'file:'/);
  assert.match(html, /dist-standalone\/前提-直接打开\.html/);
});

test('one-click launcher starts the local demo', () => {
  const launcher = fs.readFileSync(path.join(__dirname, '..', '启动前提.bat'), 'utf8');
  const powershellLauncher = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'start-local.ps1'), 'utf8');
  const nodeLauncher = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'start-local.mjs'), 'utf8');
  assert.match(launcher, /start-local\.ps1/);
  assert.match(powershellLauncher, /start-local\.mjs/);
  assert.match(nodeLauncher, /api\/health/);
  assert.match(nodeLauncher, /http:\/\/localhost:4173\/api\/health/);
  assert.match(nodeLauncher, /detached:\s*true/);
  assert.match(nodeLauncher, /windowsHide:\s*true/);
});

test('local launcher reuses a healthy server and only starts a missing one', async () => {
  const { ensureServer } = await import('../scripts/start-local.mjs');
  let starts = 0;
  const healthy = await ensureServer({
    healthCheck: async () => true,
    startServer: async () => { starts += 1; return 1; }
  });
  assert.deepEqual(healthy, { ok: true, started: false, pid: null });
  assert.equal(starts, 0);

  let checks = 0;
  const recovered = await ensureServer({
    healthCheck: async () => { checks += 1; return checks >= 3; },
    startServer: async () => { starts += 1; return 4173; },
    waitOptions: { attempts: 3, intervalMs: 0 }
  });
  assert.deepEqual(recovered, { ok: true, started: true, pid: 4173 });
  assert.equal(starts, 1);
});

test('Windows startup installer launches the local service hidden after sign-in', () => {
  const installer = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'install-startup.ps1'), 'utf8');
  const launcher = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'start-local.ps1'), 'utf8');
  const uninstaller = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'uninstall-startup.ps1'), 'utf8');
  assert.match(installer, /GetFolderPath\('Startup'\)/);
  assert.match(installer, /-WindowStyle Hidden/);
  assert.match(installer, /-NoBrowser/);
  assert.match(installer, /-Watch/);
  assert.match(installer, /Copy-Item -LiteralPath \$nodeSource -Destination \$runtimeNode/);
  assert.match(launcher, /Test-Path -LiteralPath \$runtimeNode/);
  assert.match(launcher, /QianTiLocalServiceWatchdog/);
  assert.match(launcher, /Start-Sleep -Seconds 20/);
  assert.match(installer, /QianTi Local Service\.lnk/);
  assert.match(uninstaller, /Remove-Item -LiteralPath/);
});

test('standalone build is configured as a single HTML handoff', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-standalone.mjs'), 'utf8');
  assert.match(script, /前提-直接打开\.html/);
  assert.match(script, /style=|<style>/);
});

test('ranking pagodas keep one consistent gold color across every board', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
  assert.match(css, /\.fun-ranking-stage \.fun-nine-tower>\.fun-tower\{filter:drop-shadow/);
  assert.doesNotMatch(css, /\.theme-(?:tech|health|daily) \.fun-nine-tower>\.fun-tower/);
});

test('tower scene only captures pointer input inside the focused control zones', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
  assert.match(css, /\.fun-tower-canvas \{ pointer-events:none; \}/);
  assert.match(css, /\.fun-scene-control-zone \{[^}]*pointer-events:auto;/);
  assert.match(css, /\.fun-tower-drag-zone \{[^}]*pointer-events:auto;/);
});

test('library pavilion generator preserves the pagoda and saves a separate detailed asset', () => {
  const generator = fs.readFileSync(path.join(__dirname, '..', 'pagoda', 'build_library_pavilion.py'), 'utf8');
  const verifier = fs.readFileSync(path.join(__dirname, '..', 'pagoda', 'verify_library_pavilion.py'), 'utf8');
  assert.match(generator, /SOURCE\s*=\s*ROOT\s*\/\s*"celestial_pagoda\.blend"/);
  assert.match(generator, /TARGET\s*=\s*ROOT\s*\/\s*"celestial_library_pavilion\.blend"/);
  assert.match(generator, /bpy\.ops\.wm\.open_mainfile\(filepath=str\(SOURCE\)\)/);
  assert.match(generator, /bpy\.ops\.wm\.save_as_mainfile\(filepath=str\(TARGET\)/);
  assert.match(generator, /Grand Library Plaque \| 藏书阁 relief title/);
  assert.match(generator, /Grand Library Entrance \| left carved door/);
  assert.match(generator, /Grand Library Entrance \| right carved door/);
  assert.match(generator, /Grand Library Entrance \| gold lintel/);
  assert.match(generator, /Scripture Galleries \| book spines/);
  assert.match(generator, /Scroll Archive \| hanging manuscripts/);
  assert.match(generator, /Open Book Crest/);
  assert.match(generator, /Reading Desk \{index \+ 1:02d\}/);
  assert.match(verifier, /source_sha256/);
  assert.match(verifier, /No external reference image planes/);
  assert.doesNotMatch(generator, /save_as_mainfile\(filepath=str\(SOURCE\)/);
});

test('built assets are served with browser-executable MIME types', () => {
  assert.equal(mimeFor('index.html'), 'text/html; charset=utf-8');
  assert.equal(mimeFor('assets/app.js'), 'text/javascript; charset=utf-8');
  assert.equal(mimeFor('assets/app.css'), 'text/css; charset=utf-8');
});

test('all navigation pages use the SPA entry point on direct visits', () => {
  assert.equal(isSpaRoute('/'), true);
  assert.equal(isSpaRoute('/explore'), true);
  assert.equal(isSpaRoute('/keyword-explore'), true);
  assert.equal(isSpaRoute('/brief'), true);
  assert.equal(isSpaRoute('/assets/app.js'), false);
  assert.equal(isSpaRoute('/unknown'), false);
});

test('explore starts at zero and exposes rank without search counts', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'qian-ti-explore-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const statePath = path.join(directory, 'stats.json');
  const store = createExploreStore({ statePath });
  const data = store.getBoards();

  assert.equal(fs.existsSync(statePath), false);
  assert.equal(data.mode, 'DEMO_SEED');
  assert.equal(data.boards[0].items.length, 15);
  assert.deepEqual(data.boards[0].items.map(item => item.rank), Array.from({ length: 15 }, (_, index) => index + 1));
  assert.ok(data.boards[0].items.every(item => !Object.hasOwn(item, 'count') && !Object.hasOwn(item, 'score')));
});

test('explore merges paraphrases and reorders category heat from real searches', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'qian-ti-explore-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const statePath = path.join(directory, 'stats.json');
  const store = createExploreStore({ statePath });

  const first = store.recordSearch('手机通宵充电会损伤电池吗？');
  const second = store.recordSearch('手机整夜充电会伤电池吗？');
  assert.equal(first.matchedId, 'tech-battery');
  assert.equal(second.matchedId, first.matchedId);

  store.recordSearch('怎么看一篇论文靠不靠谱？');
  store.recordSearch('读论文时，怎样快速判断一项研究是否可靠？');
  store.recordSearch('如何快速判断研究质量？');
  const data = store.getBoards();
  assert.equal(data.mode, 'MIXED');
  assert.equal(data.boards[1].id, 'academic');
  assert.equal(data.boards[0].items[0].id, 'academic-paper-quality');

  const stored = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  assert.equal(stored.entries.find(entry => entry.seedId === 'tech-battery').count, 2);
  assert.equal(stored.entries.find(entry => entry.seedId === 'academic-paper-quality').count, 3);
});


test('online claim body summarizes the post instead of repeating a fixed notice', () => {
  const brief = buildOnlineBrief('咖啡因是助眠还是提神？', {
    items: [{
      contentId: '-123',
      url: 'https://www.zhihu.com/question/1/answer/2?utm_medium=openapi_platform',
      title: '咖啡里面的咖啡因是助眠的还是提神的? - 知乎',
      summary: '咖啡里面的咖啡因是助眠的还是提神的? 咖啡因本质是腺苷受体拮抗剂，所以它阻断困意而不是制造睡意。代谢慢的人下午饮用，夜间入睡会明显变难。少数人喝完反而犯困，原因是本身已经严重睡眠不足。点赞关注我，更多优惠券后下单',
      contentType: 'answer',
      comments: [],
      commentCount: 3,
      voteUpCount: 40
    }]
  });
  const claim = brief.claims[0];
  assert.ok(!claim.context.includes('不作为逐字引文'));
  assert.match(claim.context, /腺苷受体拮抗剂|阻断困意/);
  assert.ok(!claim.context.includes('点赞关注我'));
  assert.ok(!claim.context.startsWith('咖啡里面的咖啡因是助眠的还是提神的?'));
  assert.equal(claim.digestSource, '摘要内容总结');
  assert.ok(claim.conditions.some(condition => condition.value.includes('不是逐字引文')));
});

test('claim digest stays empty for unusable summaries and falls back honestly', () => {
  assert.equal(buildClaimDigest({ question: '咖啡', title: 'x', summary: '' }), '');
  const brief = buildOnlineBrief('咖啡因', {
    items: [{ contentId: '9', url: 'https://www.zhihu.com/p/9', title: '标题', summary: '规格', contentType: 'article', comments: [] }]
  });
  assert.equal(brief.claims[0].digestSource, '无可总结内容');
  assert.match(brief.claims[0].context, /请点开原文核对/);
});

test('zhida digest rewrites claim bodies and keeps local digest when it fails', async () => {
  const search = {
    items: [
      { contentId: '1', url: 'https://www.zhihu.com/p/1', title: '甲', summary: '甲的说法是咖啡因会阻断腺苷受体，所以让人更难入睡。', contentType: 'answer', comments: [] },
      { contentId: '2', url: 'https://www.zhihu.com/p/2', title: '乙', summary: '乙提到代谢速度存在个体差异，下午饮用影响更大。', contentType: 'answer', comments: [] }
    ]
  };
  const base = buildOnlineBrief('咖啡因影响睡眠吗？', search);

  const okProvider = { configured: true, answer: async () => ({ ok: true, answer: '咖啡因会阻断腺苷受体，因此让人更难入睡。' }) };
  clearDigestCache();
  const refined = await refineClaimDigests(base, '咖啡因影响睡眠吗？', okProvider);
  assert.equal(refined.claims[0].context, '咖啡因会阻断腺苷受体，因此让人更难入睡。');
  assert.equal(refined.claims[0].digestSource, '知乎直答内容总结');

  const failing = { configured: true, answer: async () => { throw new Error('boom'); } };
  clearDigestCache();
  const kept = await refineClaimDigests(base, '咖啡因影响睡眠吗？', failing);
  assert.equal(kept.claims[0].context, base.claims[0].context);
  assert.equal(kept.claims[0].digestSource, '摘要内容总结');

  clearDigestCache();
  const unconfigured = await refineClaimDigests(base, '咖啡因影响睡眠吗？', { configured: false, answer: async () => ({ ok: true, answer: 'x' }) });
  assert.equal(unconfigured.claims[0].context, base.claims[0].context);
});

test('digest refuses short, restated or invented-number rewrites', async () => {
  const search = {
    items: [
      { contentId: '1', url: 'https://www.zhihu.com/p/1', title: '甲', summary: '甲的说法是咖啡因会阻断腺苷受体，所以让人更难入睡，半衰期约五小时。', contentType: 'answer', comments: [] }
    ]
  };
  const base = buildOnlineBrief('咖啡因影响睡眠吗？', search);

  for (const answer of ['好。', '咖啡因影响睡眠吗？', '咖啡因半衰期约 12 小时，所以晚上别喝。']) {
    const provider = { configured: true, answer: async () => ({ ok: true, answer }) };
    clearDigestCache();
    const refined = await refineClaimDigests(base, '咖啡因影响睡眠吗？', provider);
    assert.equal(refined.claims[0].context, base.claims[0].context, `应回退本地摘要：${answer}`);
    assert.equal(refined.claims[0].digestSource, '摘要内容总结');
  }

  const faithful = { configured: true, answer: async () => ({ ok: true, answer: '咖啡因会阻断腺苷受体，让人更难入睡，半衰期约五小时。' }) };
  clearDigestCache();
  const refined = await refineClaimDigests(base, '咖啡因影响睡眠吗？', faithful);
  assert.equal(refined.claims[0].digestSource, '知乎直答内容总结');
});

test('digest cache reuses a rewritten body instead of calling zhida again', async () => {
  const search = {
    items: [{ contentId: '1', url: 'https://www.zhihu.com/p/1', title: '甲', summary: '甲的说法是咖啡因会阻断腺苷受体，所以让人更难入睡，半衰期约五小时。', contentType: 'answer', comments: [] }]
  };
  const base = buildOnlineBrief('咖啡因影响睡眠吗？', search);
  let calls = 0;
  const provider = { configured: true, answer: async () => { calls += 1; return { ok: true, answer: '咖啡因会阻断腺苷受体，让人更难入睡。' }; } };
  clearDigestCache();
  await refineClaimDigests(base, '咖啡因影响睡眠吗？', provider);
  const second = await refineClaimDigests(base, '咖啡因影响睡眠吗？', provider);
  assert.equal(calls, 1);
  assert.equal(second.claims[0].digestSource, '知乎直答内容总结');
});

test('claim digest stays within the card budget and drops the disclaimer', () => {
  const long = Array.from({ length: 12 }, (_, index) => `第${index + 1}句说明咖啡因在下午饮用后对入睡时间的影响，并给出了一个很长的解释。`).join('');
  const digest = buildClaimDigest({ question: '咖啡因影响睡眠吗？', title: '咖啡因', summary: long });
  assert.ok(digest.length <= 96, `摘要过长：${digest.length}`);
  assert.ok(digest.length >= 16);
  assert.doesNotMatch(digest, /不作为逐字引文/);

  const brief = buildOnlineBrief('咖啡因影响睡眠吗？', {
    items: [{ contentId: '1', url: 'https://www.zhihu.com/p/1', title: '咖啡因', summary: '咖啡因会阻断腺苷受体，所以让人更难入睡，下午饮用影响更明显。', contentType: 'answer', comments: [] }]
  });
  assert.doesNotMatch(brief.claims[0].context, /这是知乎开放平台返回的搜索摘要/);
  assert.match(brief.claims[0].conditions.map(item => item.value).join(' '), /内容总结/);
});

function listenOn(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function httpGet(port, pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = require('node:http').request({ host: '127.0.0.1', port, path: pathname, method: 'GET', headers }, response => {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { data += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, raw: data }));
    });
    request.on('error', reject);
    request.end();
  });
}

function cookieFrom(headers, name) {
  const raw = [].concat(headers['set-cookie'] || []).find(item => item.startsWith(`${name}=`));
  return raw ? raw.split(';')[0] : '';
}

const OAUTH_CONFIG = { appId: '100', appKey: 'secret', redirectUri: 'https://demo.example/api/auth/zhihu/callback', profileUrl: 'https://openapi.zhihu.com/user', configured: true };

test('zhihu oauth reports itself unconfigured without credentials', async t => {
  const { createServer } = require('../server/index');
  const server = createServer({ oauthClient: createOAuthClient({ config: { appId: '', appKey: '', redirectUri: '', profileUrl: '', configured: false } }) });
  const port = await listenOn(server);
  t.after(() => server.close());

  const status = await httpGet(port, '/api/auth/zhihu/status');
  assert.equal(status.status, 200);
  assert.equal(JSON.parse(status.raw).configured, false);

  const start = await httpGet(port, '/api/auth/zhihu/start');
  assert.equal(start.status, 503);
  assert.equal(JSON.parse(start.raw).code, 'OAUTH_NOT_CONFIGURED');
});

test('zhihu oauth start redirects to the authorize page with a signed state cookie', async t => {
  const { createServer } = require('../server/index');
  const server = createServer({ oauthClient: createOAuthClient({ config: OAUTH_CONFIG }) });
  const port = await listenOn(server);
  t.after(() => server.close());

  const response = await httpGet(port, '/api/auth/zhihu/start');
  assert.equal(response.status, 302);
  const location = new URL(response.headers.location);
  assert.equal(location.origin + location.pathname, 'https://openapi.zhihu.com/authorize');
  assert.equal(location.searchParams.get('app_id'), '100');
  assert.equal(location.searchParams.get('response_type'), 'code');
  assert.equal(location.searchParams.get('redirect_uri'), OAUTH_CONFIG.redirectUri);
  const state = location.searchParams.get('state');
  assert.ok(state && state.includes('.'));
  assert.match(cookieFrom(response.headers, 'qt_zhihu_state'), new RegExp(`qt_zhihu_state=${state.split('.')[0]}`));
});

test('zhihu oauth callback rejects a forged state', async t => {
  const { createServer } = require('../server/index');
  const server = createServer({ oauthClient: createOAuthClient({ config: OAUTH_CONFIG }) });
  const port = await listenOn(server);
  t.after(() => server.close());

  const response = await httpGet(port, '/api/auth/zhihu/callback?state=forged.signature&authorization_code=abc', { cookie: 'qt_zhihu_state=forged.signature' });
  assert.equal(response.status, 302);
  assert.match(response.headers.location, /zhihu_login=invalid_state/);
});

test('zhihu oauth callback exchanges the code and keeps a server-side session', async t => {
  const { createServer } = require('../server/index');
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, body: init.body || '' });
    if (String(url).startsWith('https://openapi.zhihu.com/access_token')) {
      return { ok: true, status: 200, json: async () => ({ access_token: 'zhihu-token', token_type: 'Bearer', expires_in: 3600 }) };
    }
    return { ok: true, status: 200, json: async () => ({ id: 'zhihu-user', name: '测试用户', avatar_url: 'https://pic.example/a.png' }) };
  };
  const server = createServer({ oauthClient: createOAuthClient({ config: OAUTH_CONFIG, fetchImpl }) });
  const port = await listenOn(server);
  t.after(() => server.close());

  const start = await httpGet(port, '/api/auth/zhihu/start');
  const stateCookie = cookieFrom(start.headers, 'qt_zhihu_state');
  const state = new URL(start.headers.location).searchParams.get('state');
  const callback = await httpGet(port, `/api/auth/zhihu/callback?state=${encodeURIComponent(state)}&authorization_code=code-123`, { cookie: stateCookie });
  assert.equal(callback.status, 302);
  assert.match(callback.headers.location, /zhihu_login=ok/);

  const tokenCall = calls.find(call => call.url === 'https://openapi.zhihu.com/access_token');
  const body = new URLSearchParams(tokenCall.body);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(body.get('code'), 'code-123');
  assert.equal(body.get('redirect_uri'), OAUTH_CONFIG.redirectUri);
  assert.ok(!String(callback.headers.location).includes('zhihu-token'), '令牌不应出现在重定向地址里');

  const sessionCookie = cookieFrom(callback.headers, 'qt_zhihu_sid');
  const status = await httpGet(port, '/api/auth/zhihu/status', { cookie: sessionCookie });
  const payload = JSON.parse(status.raw);
  assert.equal(payload.login.loggedIn, true);
  assert.equal(payload.login.profile.name, '测试用户');
  assert.ok(!status.raw.includes('zhihu-token'), '响应里不应泄露 access_token');
});

