const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { URL } = require('node:url');
const { createExploreStore } = require('./explore');
const { createZhihuProvider } = require('./zhihu/provider');


const ROOT = path.resolve(__dirname, '..');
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
            const unavailable = result.code === 'CLI_NOT_CONFIGURED' || result.code === 'CLI_UNAVAILABLE';
            return sendJson(res, unavailable ? 503 : 502, {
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

    if (url.pathname === '/api/cases/lens-selection') return sendJson(res, 200, readCase());
    if (url.pathname.startsWith('/api/cases/')) {
      const caseData = readCase(url.pathname.slice('/api/cases/'.length));
      return caseData ? sendJson(res, 200, caseData) : sendJson(res, 404, { ok: false, code: 'CASE_NOT_FOUND' });
    }
    if (url.pathname === '/api/brief' && req.method === 'GET') return sendJson(res, 200, buildBrief(url.searchParams.get('question')));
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

module.exports = { buildBrief, createServer, exploreStore, getLanAddresses, isSpaRoute, mimeFor, readCases, PRESET_QUESTION };
