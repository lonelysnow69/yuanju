const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { URL } = require('node:url');
const { createExploreStore } = require('./explore');
const { createZhihuProvider } = require('./zhihu/provider');
const { buildLiveMetrics, feedbackBenchmarks } = require('./zhihu/feedback');


const ROOT = path.resolve(__dirname, '..');
const ENV_FILE = path.join(ROOT, '.env');
if (fs.existsSync(ENV_FILE) && typeof process.loadEnvFile === 'function') process.loadEnvFile(ENV_FILE);
const PUBLIC_DIR = path.join(ROOT, 'dist');
const CASE_DIR = path.join(ROOT, 'data', 'cases');
const CASE_FILES = ['lens-selection.json', 'battery-charging.json', 'caffeine-sleep.json', 'safe-listening.json'];
const PORT = Number(process.env.PORT || 4173);
// Listen on IPv6 unspecified address so localhost works whether it resolves to ::1 or 127.0.0.1.
const HOST = process.env.HOST || '::';
const PRESET_QUESTION = '只带一支镜头，怎么选？';
const exploreStore = createExploreStore();
const defaultZhihuProvider = createZhihuProvider();

function isSpaRoute(pathname) {
  return pathname === '/' || pathname === '/explore' || pathname === '/keyword-explore' || pathname === '/brief';
}

function readCases() {
  return CASE_FILES.map(file => JSON.parse(fs.readFileSync(path.join(CASE_DIR, file), 'utf8')));
}

function readCase(caseId = 'lens-selection') {
  return readCases().find(item => item.id === caseId) || null;
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

function sendText(res, status, body, contentType) {
  res.writeHead(status, { 'Content-Type': contentType, 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 16_384) reject(new Error('BODY_TOO_LARGE'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function normalized(value) {
  return String(value || '').trim().replace(/[？?。！!]/g, '').replace(/\s+/g, '');
}

function buildBrief(question) {
  const cases = readCases();
  const requested = String(question || '').trim();
  if (!requested) {
    return { ok: false, mode: 'ERROR', code: 'QUESTION_REQUIRED', message: '请输入问题或打开已整理案例。' };
  }
  const caseData = cases.find(item => [item.question, item.title, ...(item.relatedQuestions || []).map(entry => entry.question)]
    .some(candidate => normalized(candidate) === normalized(requested)));
  if (!caseData) {
    return {
      ok: false,
      mode: 'ONLINE',
      code: 'ONLINE_NOT_CONFIGURED',
      message: '在线生成尚未配置知乎授权与 Agent 能力，本次未发布任何未经核对的断言。',
      fallback: { caseId: cases[0].id, label: '打开已整理案例' }
    };
  }
  return { ok: true, mode: 'PRESET', data: caseData };
}

function compactText(value, maxLength = 180) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function buildAiSummary(input = {}) {
  const question = compactText(input.question, 80);
  const claims = Array.isArray(input.claims) ? input.claims : [];
  const takeaways = claims
    .map(claim => compactText(claim?.title, 54).replace(/[。！？!?；;]+$/u, ''))
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .slice(0, 3);
  const joined = takeaways.slice(0, 2).join('；');
  const sourceCount = Math.max(0, Number(input.sourceCount) || 0);
  return {
    overview: joined
      ? `${joined}。这些结论会随使用场景、样本范围和来源语境变化。`
      : `当前资料不足以对“${question}”形成稳定结论。`,
    takeaways,
    sourceCount,
    mode: 'SOURCE_SYNTHESIS'
  };
}

function matchUnits(value) {
  const text = String(value || '').replace(/[？?。！!，“”'"、：:；;（）()\s]/g, '');
  const ignored = new Set(['这个', '那个', '什么', '怎么', '为什么', '是否', '可以', '结论', '依据', '真的', '哪些']);
  const units = [];
  for (let index = 0; index < text.length - 1; index += 1) {
    const unit = text.slice(index, index + 2);
    if (!ignored.has(unit)) units.push(unit);
  }
  return Array.from(new Set(units));
}

function buildAiChatReply(input = {}) {
  const question = compactText(input.question, 100);
  const claims = Array.isArray(input.claims) ? input.claims : [];
  const history = Array.isArray(input.history) ? input.history : [];
  const units = matchUnits(question);
  const contextDependent = /^(这个|那|为什么|有什么|依据|来源|靠谱吗|可信吗|适合我吗)/u.test(question) || units.length < 2;
  const candidates = claims
    .filter(claim => claim?.source?.provider === '知乎')
    .map(claim => {
      const searchable = `${claim.title || ''}${claim.context || ''}`;
      const score = units.reduce((total, unit) => total + (searchable.includes(unit) ? 1 : 0), 0);
      return { ...claim, score };
    })
    .filter(claim => contextDependent || claim.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  if (!candidates.length) {
    return {
      answer: `当前资料不足以可靠回答“${question}”，需要补充更具体的对象、场景或限制条件。`,
      evidence: [],
      hasArticleEvidence: false,
      memoryUsed: history.length
    };
  }
  const evidence = candidates.map(claim => claim.source)
    .filter((source, index, values) => values.findIndex(candidate => candidate.id === source.id) === index);
  return {
    answer: `${candidates.map(claim => compactText(claim.title, 90).replace(/[。！？!?；;]+$/u, '')).join('；')}。`,
    evidence,
    hasArticleEvidence: true,
    memoryUsed: history.length
  };
}

function stableId(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 16);
}

function buildOnlineBrief(question, searchResult) {
  const requested = String(question || '').trim();
  const retrievedAt = new Date();
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(retrievedAt);
  const version = `知乎在线搜索 · ${date}`;
  const benchmarks = feedbackBenchmarks(searchResult.items);
  const sources = searchResult.items.map((item, index) => ({
    id: `zhihu-${stableId(item.contentId || item.url || index)}`,
    author: item.authorName || '知乎用户',
    provider: '知乎',
    title: compactText(item.title || '知乎内容', 90),
    url: item.url,
    version
  }));
  const claims = searchResult.items.map((item, index) => {
    const source = sources[index];
    const summary = compactText(item.summary || item.text || item.title, 220);
    const contentType = item.contentType || 'content';
    return {
      id: `claim-${stableId(`${requested}:${item.contentId || item.url}`)}`,
      focusId: 'all',
      author: source.author,
      sourceId: source.id,
      type: contentType === 'answer' ? '知乎回答摘要' : '知乎内容摘要',
      evidenceForm: '知乎开放平台搜索摘要',
      status: 'SUMMARY',
      statusLabel: '搜索摘要',
      title: compactText(item.title || summary, 110),
      conditions: [
        { label: '来源类型', value: contentType },
        { label: '检索问题', value: requested },
        { label: '核对边界', value: '当前展示搜索摘要，需回到知乎原文确认完整语境' }
      ],
      quote: summary,
      context: '这是知乎开放平台返回的搜索摘要，不是回答全文，也不作为逐字引文。页面保留作者与原文链接，方便继续核对。',
      location: '知乎开放平台搜索结果摘要',
      sourceVersion: version,
      metrics: buildLiveMetrics(item, benchmarks)
    };
  });

  return {
    id: `online-${stableId(requested)}`,
    title: compactText(requested, 36),
    shortTitle: compactText(requested, 12),
    category: '知乎检索',
    mode: 'ONLINE',
    modeLabel: '知乎在线检索',
    updatedAt: date,
    question: requested,
    sourceCount: sources.length,
    sources,
    focuses: [{ id: 'all', label: '全部来源' }],
    relatedQuestions: [
      { question: `${requested} 有哪些相反观点？`, note: '继续寻找不同结论与适用条件' },
      { question: `${requested} 在什么条件下结论会变化？`, note: '补充对象、场景和限制条件' },
      { question: `${requested} 还有哪些信息需要核对？`, note: '检查搜索摘要未覆盖的资料缺口' }
    ],
    claims
  };
}

async function generateBrief(question, zhihuProvider) {
  const preset = buildBrief(question);
  if (preset.ok || preset.code === 'QUESTION_REQUIRED') return preset;
  const result = await zhihuProvider.search({ query: question, count: 6 });
  if (!result.ok) return { ok: false, mode: 'ONLINE', code: result.code, message: result.message, fallback: preset.fallback };
  if (!result.items.length) {
    return {
      ok: false,
      mode: 'ONLINE',
      code: 'NO_ZHIHU_RESULTS',
      message: '知乎暂未返回与这个问题相关的内容，请换一种更具体的问法。',
      fallback: preset.fallback
    };
  }
  return { ok: true, mode: 'ONLINE', data: buildOnlineBrief(question, result) };
}

function mimeFor(file) {
  const extension = path.extname(file).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
  };
  return mimeTypes[extension] || 'application/octet-stream';
}

function createServer(options = {}) {
  const activeExploreStore = options.exploreStore || exploreStore;
  const zhihuProvider = options.zhihuProvider || defaultZhihuProvider;

  return http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, service: 'qian-ti-mvp' });
    if (url.pathname === '/api/integrations/zhihu' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        configured: zhihuProvider.configured === true,
        transport: zhihuProvider.transport || 'custom'
      });
    }
    if (url.pathname === '/api/integrations/zhihu') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    if (url.pathname === '/api/cases') return sendJson(res, 200, readCases());
    if (url.pathname === '/api/explore' && req.method === 'GET') return sendJson(res, 200, activeExploreStore.getBoards());
    if (url.pathname === '/api/explore' && req.method !== 'GET') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    if (url.pathname === '/api/explore/search' && req.method === 'POST') {
      readJsonBody(req)
        .then(body => {
          const result = activeExploreStore.recordSearch(body.question);
          return result.ok
            ? sendJson(res, 200, result.data)
            : sendJson(res, 400, result);
        })
        .catch(error => sendJson(res, error.message === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, code: error.message }));
      return;
    }
    if (url.pathname === '/api/explore/search') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    if (url.pathname === '/api/search' && req.method === 'POST') {
      readJsonBody(req)
        .then(async body => {
          const query = String(body?.query ?? '').trim();
          if (!query) return sendJson(res, 400, { ok: false, code: 'QUERY_REQUIRED', message: '请输入检索问题。' });
          const result = await zhihuProvider.search({ query, count: body?.count });
          if (!result.ok) {
            const statuses = { AUTH_NOT_CONFIGURED: 503, AUTH_FAILED: 401, RATE_LIMITED: 429, INVALID_REQUEST: 400 };
            return sendJson(res, statuses[result.code] || 502, {
              ok: false,
              code: result.code,
              message: result.message
            });
          }
          // 只返回标准化来源；摘要标记为 SUMMARY，不产出原文断言。
          return sendJson(res, 200, {
            ok: true,
            mode: 'ONLINE_SOURCES',
            query,
            provider: '知乎',
            sourceCount: result.items.length,
            hasMore: result.hasMore,
            sources: result.items
          });
        })
        .catch(error => sendJson(res, error.message === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, code: error.message }));
      return;
    }
    if (url.pathname === '/api/search') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });

    if (url.pathname === '/api/summary' && req.method === 'POST') {
      readJsonBody(req)
        .then(body => {
          const question = String(body?.question ?? '').trim();
          if (!question) return sendJson(res, 400, { ok: false, code: 'QUESTION_REQUIRED', message: '缺少需要总结的问题。' });
          return sendJson(res, 200, { ok: true, data: buildAiSummary(body) });
        })
        .catch(error => sendJson(res, error.message === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, code: error.message }));
      return;
    }
    if (url.pathname === '/api/summary') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });

    if (url.pathname === '/api/chat' && req.method === 'POST') {
      readJsonBody(req)
        .then(body => {
          const question = String(body?.question ?? '').trim();
          if (!question) return sendJson(res, 400, { ok: false, code: 'QUESTION_REQUIRED', message: '请输入想继续追问的问题。' });
          return sendJson(res, 200, { ok: true, data: buildAiChatReply(body) });
        })
        .catch(error => sendJson(res, error.message === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, code: error.message }));
      return;
    }
    if (url.pathname === '/api/chat') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });

    if (url.pathname === '/api/cases/lens-selection') return sendJson(res, 200, readCase());
    if (url.pathname.startsWith('/api/cases/')) {
      const caseData = readCase(url.pathname.slice('/api/cases/'.length));
      return caseData ? sendJson(res, 200, caseData) : sendJson(res, 404, { ok: false, code: 'CASE_NOT_FOUND' });
    }
    if (url.pathname === '/api/brief' && req.method === 'GET') {
      generateBrief(url.searchParams.get('question'), zhihuProvider)
        .then(result => sendJson(res, result.ok ? 200 : result.code === 'QUESTION_REQUIRED' ? 400 : result.code === 'AUTH_FAILED' ? 401 : result.code === 'RATE_LIMITED' ? 429 : result.code === 'AUTH_NOT_CONFIGURED' ? 503 : 502, result))
        .catch(() => sendJson(res, 500, { ok: false, code: 'BRIEF_GENERATION_FAILED', message: '在线简报生成失败，请稍后重试。' }));
      return;
    }
    if (url.pathname === '/api/brief' && req.method !== 'GET') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });

    const requested = isSpaRoute(url.pathname) ? '/index.html' : url.pathname;
    const safePath = path.normalize(path.join(PUBLIC_DIR, requested));
    if (!safePath.startsWith(PUBLIC_DIR)) return sendText(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
    if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) return sendText(res, 404, 'Not found', 'text/plain; charset=utf-8');
    return sendText(res, 200, fs.readFileSync(safePath), mimeFor(safePath));
  });
}

function getLanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter(info => info && info.family === 'IPv4' && !info.internal)
    .map(info => info.address);
}

if (require.main === module) {
  createServer().listen(PORT, HOST, () => {
    console.log(`前提 Demo running at http://localhost:${PORT}/`);
    const lanAddresses = getLanAddresses();
    if (lanAddresses.length) {
      console.log('手机请与电脑连接同一 Wi-Fi，并访问：');
      lanAddresses.forEach(address => console.log(`  http://${address}:${PORT}/`));
    } else {
      console.log('未检测到局域网 IPv4 地址；手机访问需要配置公网 HTTPS 地址。');
    }
  });
}

module.exports = { buildAiChatReply, buildAiSummary, buildBrief, buildOnlineBrief, createServer, exploreStore, generateBrief, getLanAddresses, isSpaRoute, mimeFor, readCases, PRESET_QUESTION };
