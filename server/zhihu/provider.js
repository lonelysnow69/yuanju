/**
 * 知乎开放平台站内搜索 provider。
 *
 * 安全约束：
 * - Access Secret 只从服务端环境变量或显式的测试注入读取；
 * - Secret 只出现在 Authorization 请求头中，不进入 URL、日志或响应；
 * - 请求使用超时控制，平台错误会转换为稳定的业务错误码。
 */

const { normalizeSearchResponse } = require('./normalize');

const DEFAULT_API_BASE_URL = 'https://developer.zhihu.com/api/v1/';
const DEFAULT_TIMEOUT_MS = 30_000;
const MIN_COUNT = 1;
const MAX_COUNT = 10;

function normalizeCount(value) {
  const requested = Number(value);
  return Number.isFinite(requested)
    ? Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.trunc(requested)))
    : MAX_COUNT;
}

function buildSearchUrl({ query, count, sortBy, apiBaseUrl = DEFAULT_API_BASE_URL } = {}) {
  const text = String(query ?? '').trim();
  if (!text) throw new Error('QUERY_REQUIRED');
  const base = String(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/?$/, '/');
  const url = new URL('content/zhihu_search', base);
  url.searchParams.set('Query', text);
  url.searchParams.set('Count', String(normalizeCount(count)));
  if (String(sortBy || '').trim()) url.searchParams.set('SortBy', String(sortBy).trim());
  return url;
}

function platformError(code, fallback = '知乎开放平台请求失败。') {
  const numericCode = Number(code);
  if (numericCode === 20001) return { code: 'AUTH_FAILED', message: '知乎 Access Secret 无效或已失效。' };
  if (numericCode === 30001) return { code: 'RATE_LIMITED', message: '知乎接口调用过于频繁，请稍后再试。' };
  if (numericCode === 10001) return { code: 'INVALID_REQUEST', message: '知乎接口拒绝了当前检索参数。' };
  return { code: 'ZHIHU_API_ERROR', message: fallback };
}

function createZhihuProvider(options = {}) {
  const env = options.env || process.env;
  const accessSecret = options.accessSecret || env.ZHIHU_ACCESS_SECRET || '';
  const apiBaseUrl = options.apiBaseUrl || env.ZHIHU_API_BASE_URL || DEFAULT_API_BASE_URL;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

  async function search({ query, count, sortBy } = {}) {
    let url;
    try {
      url = buildSearchUrl({ query, count, sortBy, apiBaseUrl });
    } catch (error) {
      return { ok: false, code: error.message, message: '请输入检索问题。', items: [] };
    }

    if (!accessSecret) {
      return {
        ok: false,
        code: 'AUTH_NOT_CONFIGURED',
        message: '尚未配置知乎 Access Secret，请在服务端设置 ZHIHU_ACCESS_SECRET。',
        items: []
      };
    }
    if (typeof fetchImpl !== 'function') {
      return { ok: false, code: 'FETCH_UNAVAILABLE', message: '当前 Node 环境不支持服务端 HTTP 请求。', items: [] };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessSecret}`,
          'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
    } catch (error) {
      const timedOut = error && error.name === 'AbortError';
      return {
        ok: false,
        code: timedOut ? 'ZHIHU_TIMEOUT' : 'ZHIHU_NETWORK_ERROR',
        message: timedOut ? '知乎检索超时，请稍后重试。' : '暂时无法连接知乎开放平台。',
        items: []
      };
    } finally {
      clearTimeout(timer);
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      return { ok: false, code: 'ZHIHU_INVALID_RESPONSE', message: '知乎开放平台返回了无法解析的数据。', items: [] };
    }

    const normalized = normalizeSearchResponse(payload);
    if (!response.ok || !normalized.ok) {
      const failure = platformError(normalized.code, normalized.message || `知乎接口返回 HTTP ${response.status}`);
      return { ok: false, ...failure, items: [] };
    }
    return normalized;
  }

  return {
    search,
    configured: Boolean(accessSecret),
    transport: 'http-api',
    apiBaseUrl
  };
}

module.exports = {
  DEFAULT_API_BASE_URL,
  DEFAULT_TIMEOUT_MS,
  buildSearchUrl,
  createZhihuProvider,
  normalizeCount,
  platformError
};
