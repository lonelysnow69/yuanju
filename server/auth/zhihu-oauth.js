const crypto = require('node:crypto');

const AUTHORIZE_URL = 'https://openapi.zhihu.com/authorize';
const TOKEN_URL = 'https://openapi.zhihu.com/access_token';
const DEFAULT_PROFILE_URL = 'https://openapi.zhihu.com/user';

function readOAuthConfig(env = process.env) {
  const appId = String(env.ZHIHU_OAUTH_APP_ID || '').trim();
  const appKey = String(env.ZHIHU_OAUTH_APP_KEY || '').trim();
  const redirectUri = String(env.ZHIHU_OAUTH_REDIRECT_URI || '').trim();
  const profileUrl = String(env.ZHIHU_OAUTH_PROFILE_URL || DEFAULT_PROFILE_URL).trim();
  return { appId, appKey, redirectUri, profileUrl, configured: Boolean(appId && appKey && redirectUri) };
}

function compactProfile(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const name = payload.name || payload.nickname || payload.display_name || '';
  const avatarUrl = payload.avatar_url || payload.avatarUrl || (payload.avatar && payload.avatar.url) || '';
  const url = payload.url || payload.profile_url || (payload.id ? `https://www.zhihu.com/people/${payload.id}` : '');
  if (!name && !avatarUrl) return null;
  return { name: String(name), avatarUrl: String(avatarUrl), url: String(url) };
}

function createOAuthClient(options = {}) {
  const config = options.config || readOAuthConfig();
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const now = options.now || Date.now;
  const sessionTtlMs = Number(options.sessionTtlMs) || 60 * 60 * 1000;
  const sessions = new Map();

  function signature(value) {
    return crypto.createHmac('sha256', config.appKey || 'local-dev').update(String(value)).digest('base64url');
  }

  function issueState() {
    const state = crypto.randomBytes(16).toString('base64url');
    return `${state}.${signature(state)}`;
  }

  function verifyState(value) {
    const raw = String(value || '');
    const separator = raw.lastIndexOf('.');
    if (separator <= 0) return false;
    const state = raw.slice(0, separator);
    const provided = Buffer.from(raw.slice(separator + 1));
    const expected = Buffer.from(signature(state));
    return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
  }

  function buildAuthorizeUrl(state) {
    const query = new URLSearchParams({
      redirect_uri: config.redirectUri,
      app_id: config.appId,
      response_type: 'code'
    });
    if (state) query.set('state', state);
    return `${AUTHORIZE_URL}?${query.toString()}`;
  }

  async function exchangeCode(code) {
    const body = new URLSearchParams({
      app_id: config.appId,
      app_key: config.appKey,
      grant_type: 'authorization_code',
      redirect_uri: config.redirectUri,
      code: String(code || '')
    });
    let response;
    try {
      response = await fetchImpl(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: body.toString()
      });
    } catch (error) {
      return { ok: false, code: 'TOKEN_REQUEST_FAILED', message: error.message };
    }
    if (!response.ok) return { ok: false, code: 'TOKEN_EXCHANGE_FAILED', status: response.status };
    const payload = await response.json().catch(() => null);
    const accessToken = payload && payload.access_token;
    if (!accessToken) return { ok: false, code: 'TOKEN_MISSING' };
    return {
      ok: true,
      accessToken: String(accessToken),
      tokenType: payload.token_type || 'Bearer',
      expiresIn: Number(payload.expires_in) || 3600
    };
  }

  async function fetchProfile(accessToken) {
    const separator = config.profileUrl.includes('?') ? '&' : '?';
    let response;
    try {
      response = await fetchImpl(`${config.profileUrl}${separator}access_token=${encodeURIComponent(accessToken)}`, {
        headers: { Accept: 'application/json' }
      });
    } catch {
      return null;
    }
    if (!response.ok) return null;
    return compactProfile(await response.json().catch(() => null));
  }

  function putSession(profile) {
    const id = crypto.randomBytes(24).toString('base64url');
    sessions.set(id, { profile: profile || null, expiresAt: now() + sessionTtlMs });
    return id;
  }

  function readSession(id) {
    const key = String(id || '');
    if (!key) return null;
    const session = sessions.get(key);
    if (!session) return null;
    if (session.expiresAt <= now()) {
      sessions.delete(key);
      return null;
    }
    return session;
  }

  function dropSession(id) {
    sessions.delete(String(id || ''));
  }

  return {
    config,
    buildAuthorizeUrl,
    dropSession,
    exchangeCode,
    fetchProfile,
    issueState,
    putSession,
    readSession,
    verifyState
  };
}

module.exports = {
  AUTHORIZE_URL,
  DEFAULT_PROFILE_URL,
  TOKEN_URL,
  compactProfile,
  createOAuthClient,
  readOAuthConfig
};
