const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { URL } = require('node:url');
const { createExploreStore } = require('./explore');
const { createZhihuProvider } = require('./zhihu/provider');
const { buildLiveMetrics, feedbackBenchmarks } = require('./zhihu/feedback');
const { createZhidaProvider } = require('./zhihu/answer');
const { buildClaimDigest, digestFallback, hasUnsupportedNumbers } = require('./digest');
const { createOAuthClient, readOAuthConfig } = require('./auth/zhihu-oauth');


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
const defaultZhidaProvider = createZhidaProvider();
const defaultOAuthClient = createOAuthClient();
const OAUTH_STATE_COOKIE = 'qt_zhihu_state';
const OAUTH_SESSION_COOKIE = 'qt_zhihu_sid';

function readCookie(req, name) {
  const header = String(req.headers.cookie || '');
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return '';
}

function oauthCookie(req, name, value, maxAge) {
  const secure = /^https/i.test(String(req.headers['x-forwarded-proto'] || '')) ||
    /^https/i.test(String(req.headers.origin || ''));
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function redirect(res, location, cookies = []) {
  const headers = { Location: location, 'Cache-Control': 'no-store' };
  if (cookies.length) headers['Set-Cookie'] = cookies;
  res.writeHead(302, headers);
  res.end();
}

async function handleZhihuCallback(req, res, url, oauthClient) {
  const state = url.searchParams.get('state') || '';
  const stateCookie = readCookie(req, OAUTH_STATE_COOKIE);
  const code = url.searchParams.get('authorization_code') || url.searchParams.get('code') || '';
  const clearState = oauthCookie(req, OAUTH_STATE_COOKIE, '', 0);
  if (!state || state !== stateCookie || !oauthClient.verifyState(state)) {
    return redirect(res, '/?zhihu_login=invalid_state', [clearState]);
  }
  if (!code) return redirect(res, '/?zhihu_login=denied', [clearState]);
  const token = await oauthClient.exchangeCode(code);
  if (!token.ok) return redirect(res, `/?zhihu_login=${encodeURIComponent(token.code)}`, [clearState]);
  const profile = await oauthClient.fetchProfile(token.accessToken);
  const sessionId = oauthClient.putSession(profile);
  return redirect(res, '/?zhihu_login=ok', [clearState, oauthCookie(req, OAUTH_SESSION_COOKIE, sessionId, 3600)]);
}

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
  // 只有主问题可以直接打开固定案例；关联问题必须重新检索并生成独立简报。
  const caseData = cases.find(item => [item.question, item.title]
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

function answerSentenceScore(sentence, question) {
  const causalMarkers = ['因为', '原因', '本质', '核心', '意味着', '是', '在于', '导致', '所以', '关键'];
  const units = matchUnits(question);
  return causalMarkers.reduce((score, marker) => score + (sentence.includes(marker) ? 3 : 0), 0)
    + units.reduce((score, unit) => score + (sentence.includes(unit) ? 1 : 0), 0);
}

function directAnswerFromClaims(question, claims) {
  const candidates = claims
    .flatMap((claim, claimIndex) => {
      const content = compactText(claim?.quote || claim?.context || claim?.title, 520);
      return content.split(/[。！？!?；;\n]+/u)
        .map((sentence, sentenceIndex) => ({
          sentence: sentence.trim(),
          score: answerSentenceScore(sentence, question),
          order: claimIndex * 20 + sentenceIndex
        }));
    })
    .filter(item => item.sentence.length >= 8 && !/知乎\s*$/u.test(item.sentence))
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const selected = candidates
    .filter((item, index, values) => values.findIndex(candidate => candidate.sentence === item.sentence) === index)
    .slice(0, 2)
    .sort((a, b) => a.order - b.order)
    .map(item => item.sentence.replace(/^答主(?:认为|指出|表示)?[，,:：]?/u, ''));
  return selected.length ? `${selected.join('；')}。` : '';
}

function conciseGeneratedAnswer(value) {
  const sourceText = String(value || '').replace(
    /\s*\*\*\s*(?:(?:\d+|[一二三四五六七八九十]+)[.、]|第[一二三四五六七八九十]+(?:点|层|个))\s*[^*]{2,30}\*\*\s*/gu,
    '\n'
  );
  const rawLines = sourceText.split(/\r?\n/u);
  const usefulLines = rawLines.map(line => {
    const cleaned = line
      .replace(/\*\*|__|`|#{1,6}/g, '')
      .replace(/^\s*(?:(?:\d+|[一二三四五六七八九十]+)[.、]|第[一二三四五六七八九十]+(?:点|层|个))\s*/u, '')
      .trim();
    const wasNumbered = cleaned !== line.replace(/\*\*|__|`|#{1,6}/g, '').trim();
    // 丢掉“1. 心理唤醒机制”这类章节标题，但保留它后面的解释正文。
    if (wasNumbered && cleaned.length <= 24 && !/[。！？!?；;：:]/u.test(cleaned)) return '';
    if (/[：:]$/u.test(cleaned) && !/[。！？!?；;]/u.test(cleaned) && /结合|材料|资料|如下|几个|机制|原因|结果/u.test(cleaned)) return '';
    return cleaned;
  }).filter(Boolean);
  let text = usefulLines.join(' ')
    .replace(/\s+(?:(?:\d+|[一二三四五六七八九十]+)[.、]|第[一二三四五六七八九十]+(?:点|层|个))\s*/gu, '。')
    .replace(/(?:结合|综合|可以从)[^。！？!?]{0,40}(?:几个层面|如下|几个机制|结果|理解)[^：:。！？!?]*[：:]\s*/gu, '')
    .replace(/^\s*[“”"']|[“”"']\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = text.split(/(?<=[。！？!?；;])/u)
    .map(item => item.trim())
    .filter(item => {
      if (!item) return false;
      const core = item.replace(/[。！？!?；;]+$/u, '').trim();
      return !(/[：:]$/u.test(core) && /结合|如下|几个层面|可以从|材料|机制|结果|原因/u.test(core));
    });
  let answer = '';
  for (const sentence of sentences) {
    if (answer && answer.length + sentence.length > 260) break;
    answer += sentence;
    if (sentences.length > 1 && answer.split(/[。！？!?；;]/u).filter(Boolean).length >= 2) break;
  }
  answer = (answer || text)
    .replace(/^([^“”]{1,80})”([，,])/u, '$1$2')
    .replace(/([。！？!?；;])\s*[。；]+/gu, '$1')
    .replace(/[：:，,、；;\s]+$/u, '')
    .trim();
  if (answer && !/[。！？!?]$/u.test(answer)) answer += '。';
  return compactText(answer, 280);
}

function buildAiSummary(input = {}, generatedAnswer = '') {
  const question = compactText(input.question, 80);
  const claims = Array.isArray(input.claims) ? input.claims : [];
  const overview = conciseGeneratedAnswer(generatedAnswer) || directAnswerFromClaims(question, claims);
  const takeaways = overview.split(/[。！？!?；;]+/u)
    .map(item => compactText(item, 80))
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .slice(0, 3);
  const sourceCount = Math.max(0, Number(input.sourceCount) || 0);
  return {
    overview: overview || `现有摘要不足以直接回答“${question}”。`,
    takeaways,
    sourceCount,
    mode: generatedAnswer ? 'ZHIHU_DIRECT_ANSWER' : 'SOURCE_SYNTHESIS'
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

function isContextDependentQuestion(question) {
  return /^(这个|那个|那|还有|还会|其他|除此之外|为什么|有什么|都有哪些|依据|来源|靠谱吗|可信吗|适合我吗)/u.test(String(question || '').trim());
}

function conversationFrom(input = {}) {
  return (Array.isArray(input.conversation) ? input.conversation : [])
    .filter(turn => turn && (turn.role === 'user' || turn.role === 'assistant'))
    .map(turn => ({ role: turn.role, content: compactText(turn.content, 180) }))
    .filter(turn => turn.content)
    .slice(-10);
}

function contextualChatQuestion(input = {}) {
  const question = compactText(input.question, 100);
  if (!isContextDependentQuestion(question)) return question;
  const conversation = conversationFrom(input);
  const recentUserQuestion = [...conversation].reverse().find(turn => turn.role === 'user')?.content || '';
  const topic = compactText(input.topicTitle || input.currentQuestion || input.topicSummary || recentUserQuestion, 120);
  const expansion = /^(还有|其他|除此之外|都有哪些)/u.test(question)
    ? '这是补充式追问，请回答上一结论尚未覆盖的新因素，不要重复上一结论。'
    : '';
  return topic ? `当前话题是“${topic}”。用户省略了主语，请承接当前话题回答“${question}”。${expansion}` : question;
}

function buildAiChatReply(input = {}, generatedAnswer = '') {
  const question = compactText(input.question, 100);
  const claims = Array.isArray(input.claims) ? input.claims : [];
  const history = Array.isArray(input.history) ? input.history : [];
  const conversation = conversationFrom(input);
  const contextDependent = isContextDependentQuestion(question);
  const lookupQuestion = contextDependent
    ? [input.currentQuestion, input.topicTitle, input.topicSummary, ...conversation.map(turn => turn.content), question].filter(Boolean).join(' ')
    : question;
  const units = matchUnits(lookupQuestion);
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
      answer: conciseGeneratedAnswer(generatedAnswer) || `当前资料不足以可靠回答“${question}”，需要补充更具体的对象、场景或限制条件。`,
      evidence: [],
      hasArticleEvidence: false,
      memoryUsed: history.length,
      conversationUsed: conversation.length
    };
  }
  const evidence = candidates.map(claim => claim.source)
    .filter((source, index, values) => values.findIndex(candidate => candidate.id === source.id) === index);
  return {
    answer: conciseGeneratedAnswer(generatedAnswer) || `${candidates.map(claim => compactText(claim.title, 90).replace(/[。！？!?；;]+$/u, '')).join('；')}。`,
    evidence,
    hasArticleEvidence: true,
    memoryUsed: history.length,
    conversationUsed: conversation.length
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
    const digest = buildClaimDigest({ question: requested, title: item.title, summary: item.summary || item.text });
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
        { label: '正文来源', value: '卡片正文为本条摘要的内容总结，不是逐字引文' },
        { label: '核对边界', value: '当前展示搜索摘要，需回到知乎原文确认完整语境' }
      ],
      quote: summary,
      context: digest || digestFallback(item),
      digestSource: digest ? '摘要内容总结' : '无可总结内容',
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

/**
 * 用知乎直答把每张卡片的正文改写成针对当前问题的内容总结。
 * 知乎直答对并发有限制（三条并发即全部 rate_limit_exceeded，两条并发可用），所以最多两条并发；
 * 直答不可用、超时、跑题或凭空补数字时保留本地压缩结果，绝不让卡片退回固定说明文案。
 */
const DIGEST_MAX_LENGTH = 96;
// 知乎直答每人每天只有 100 次，一次问题最多改写两条，其余走本地摘要，留给更多评委试用。
const DIGEST_CLAIM_LIMIT = 2;
const DIGEST_CONCURRENCY = 2;
const DIGEST_TIMEOUT_MS = 12_000;
const DIGEST_CACHE_TTL = 30 * 60 * 1000;
const digestCache = new Map();

function plainDigest(value) {
  const text = String(value || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*#{1,6}\s*/gmu, '')
    .replace(/^\s*[-*+•]\s+/gmu, '')
    .replace(/^\s*\d+[.)]\s+/gmu, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/（[^）]{0,40}(?:网|医生|来源|资料|解答|公众号)[^）]{0,40}）/gu, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // 直答偶尔会越过字数约束并附加分点补充。只保留前两句结论，避免卡片正文被长文撑破。
  const sentences = text.split(/(?<=[。！？!?])/u).map(part => part.trim()).filter(Boolean);
  const kept = [];
  let length = 0;
  for (const sentence of sentences) {
    if (kept.length >= 2) break;
    // 宁可少一句，也不要把句子截断在半途——残句会让读者误解结论。
    if (kept.length && length + sentence.length > DIGEST_MAX_LENGTH) break;
    kept.push(sentence);
    length += sentence.length;
    if (length >= 56) break;
  }
  const digest = compactText(kept.join('') || text, DIGEST_MAX_LENGTH);
  // 太短基本是「抱歉」「不知道」这类空转，而且一句话 12 字以上才算说到点上。
  return digest.length >= 18 && !/^(抱歉|无法|暂无|没有找到|无法确定)/u.test(digest) ? digest : '';
}

/** 直答偶尔会把问题复述成正文，这类开头等于没总结。 */
function looksRestated(digest, question) {
  const head = String(digest || '').slice(0, 12);
  return Boolean(head) && String(question || '').includes(head);
}

/** 同一条摘要重复请求时直接复用上一次的改写，演示时翻回同一问题不再等待。 */
function cachedDigest(key) {
  const hit = digestCache.get(key);
  if (!hit) return '';
  if (Date.now() - hit.at > DIGEST_CACHE_TTL) {
    digestCache.delete(key);
    return '';
  }
  return hit.digest;
}

function rememberDigest(key, digest) {
  if (digestCache.size > 400) digestCache.clear();
  digestCache.set(key, { digest, at: Date.now() });
}

/** 测试用：清掉改写缓存，保证每次断言都走真实的调用分支。 */
function clearDigestCache() {
  digestCache.clear();
}

async function refineOneDigest(claim, question, zhidaProvider) {
  const quote = String(claim.quote || '');
  if (claim.digestSource === '无可总结内容' || quote.length < 16) return claim;
  const cacheKey = `${question}|${claim.id}`;
  const cached = cachedDigest(cacheKey);
  if (cached) return { ...claim, context: cached, digestSource: '知乎直答内容总结' };
  let generated;
  try {
    generated = await zhidaProvider.answer({
      mode: 'digest',
      question,
      topicTitle: claim.title,
      claims: [{ quote, context: quote }],
      timeoutMs: DIGEST_TIMEOUT_MS
    });
  } catch {
    return claim;
  }
  const digest = generated?.ok ? plainDigest(generated.answer) : '';
  if (!digest) return claim;
  if (looksRestated(digest, question)) return claim;
  // 数值必须能在原摘要里找到：改写可以换说法，不能编数据。
  if (hasUnsupportedNumbers(digest, quote)) return claim;
  rememberDigest(cacheKey, digest);
  return { ...claim, context: digest, digestSource: '知乎直答内容总结' };
}

async function refineClaimDigests(brief, question, zhidaProvider) {
  if (!zhidaProvider || typeof zhidaProvider.answer !== 'function' || zhidaProvider.configured !== true) return brief;
  // 直答限流是按分钟算的，六条容易后三条全部失败；只改前四条，其余保留本地压缩。
  const claims = brief.claims.slice(0, DIGEST_CLAIM_LIMIT);
  const refined = new Array(claims.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(DIGEST_CONCURRENCY, claims.length) }, async () => {
    while (cursor < claims.length) {
      const index = cursor;
      cursor += 1;
      refined[index] = await refineOneDigest(claims[index], question, zhidaProvider);
    }
  });
  await Promise.all(workers);
  return { ...brief, claims: [...refined, ...brief.claims.slice(claims.length)] };
}

async function generateBrief(question, zhihuProvider, zhidaProvider) {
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
  const data = await refineClaimDigests(buildOnlineBrief(question, result), question, zhidaProvider);
  return { ok: true, mode: 'ONLINE', data };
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
  const zhidaProvider = options.zhidaProvider || defaultZhidaProvider;
  const oauthClient = options.oauthClient || defaultOAuthClient;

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
    if (url.pathname === '/api/auth/zhihu/status' && req.method === 'GET') {
      const session = oauthClient.readSession(readCookie(req, OAUTH_SESSION_COOKIE));
      return sendJson(res, 200, {
        ok: true,
        configured: oauthClient.config.configured,
        login: session ? { loggedIn: true, profile: session.profile } : { loggedIn: false, profile: null }
      });
    }
    if (url.pathname === '/api/auth/zhihu/start' && req.method === 'GET') {
      if (!oauthClient.config.configured) {
        return sendJson(res, 503, {
          ok: false,
          code: 'OAUTH_NOT_CONFIGURED',
          message: '尚未配置知乎 OAuth：需要 app_id、app_key 与回调地址。'
        });
      }
      const state = oauthClient.issueState();
      return redirect(res, oauthClient.buildAuthorizeUrl(state), [oauthCookie(req, OAUTH_STATE_COOKIE, state, 600)]);
    }
    if (url.pathname === '/api/auth/zhihu/callback' && req.method === 'GET') {
      handleZhihuCallback(req, res, url, oauthClient).catch(() => {
        if (!res.headersSent) redirect(res, '/?zhihu_login=failed');
      });
      return;
    }
    if (url.pathname === '/api/auth/zhihu/logout' && req.method === 'POST') {
      oauthClient.dropSession(readCookie(req, OAUTH_SESSION_COOKIE));
      const payload = JSON.stringify({ ok: true });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(payload),
        'Set-Cookie': oauthCookie(req, OAUTH_SESSION_COOKIE, '', 0)
      });
      return res.end(payload);
    }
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
        .then(async body => {
          const question = String(body?.question ?? '').trim();
          if (!question) return sendJson(res, 400, { ok: false, code: 'QUESTION_REQUIRED', message: '缺少需要总结的问题。' });
          const generated = await zhidaProvider.answer(body);
          return sendJson(res, 200, { ok: true, data: buildAiSummary(body, generated.ok ? generated.answer : '') });
        })
        .catch(error => sendJson(res, error.message === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, code: error.message }));
      return;
    }
    if (url.pathname === '/api/summary') return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });

    if (url.pathname === '/api/chat' && req.method === 'POST') {
      readJsonBody(req)
        .then(async body => {
          const question = String(body?.question ?? '').trim();
          if (!question) return sendJson(res, 400, { ok: false, code: 'QUESTION_REQUIRED', message: '请输入想继续追问的问题。' });
          const generated = await zhidaProvider.answer({ ...body, mode: 'chat', question: contextualChatQuestion(body) });
          return sendJson(res, 200, { ok: true, data: buildAiChatReply(body, generated.ok ? generated.answer : '') });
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
      generateBrief(url.searchParams.get('question'), zhihuProvider, zhidaProvider)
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

module.exports = { buildAiChatReply, buildAiSummary, buildBrief, buildClaimDigest, buildOnlineBrief, contextualChatQuestion, createOAuthClient, clearDigestCache, createServer, exploreStore, generateBrief, getLanAddresses, hasUnsupportedNumbers, isSpaRoute, mimeFor, plainDigest, readCases, readOAuthConfig, refineClaimDigests, PRESET_QUESTION };
