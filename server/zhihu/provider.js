/**
 * 知乎站内搜索的 provider 层。
 *
 * 设计约束：
 * - 凭据只经由子进程环境继承（CLI 自己从系统密钥链或 ZHIHU_ACCESS_SECRET 读取），
 *   本模块既不读取也不传递、更不记录 Access Secret；
 * - 一律用 execFile 直接 spawn，不经过 shell，避免命令拼接注入；
 * - 二进制路径来自显式配置（参数或 ZHIHU_CLI_BIN），不做 PATH 猜测。
 */

const { execFile } = require('node:child_process');
const { normalizeSearchResponse } = require('./normalize');

const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;
const MIN_COUNT = 1;
const MAX_COUNT = 10;

function resolveBinaryPath(options = {}) {
  const explicit = options.binaryPath || process.env.ZHIHU_CLI_BIN;
  return explicit ? String(explicit) : null;
}

function buildSearchArgs({ query, count } = {}) {
  const text = String(query ?? '').trim();
  if (!text) throw new Error('QUERY_REQUIRED');
  const requested = Number(count);
  const size = Number.isFinite(requested) ? Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.trunc(requested))) : MAX_COUNT;
  return ['search', 'zhihu', '--query', text, '--count', String(size)];
}

/**
 * 默认 runner：直接 spawn 二进制，参数以数组传入。
 * 子进程继承当前进程环境，因此 CLI 自己能拿到密钥链/环境变量中的凭据；
 * 这里从不构造、读取或回显密钥本身。
 */
function defaultRun(args, { binaryPath, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      binaryPath,
      args,
      { timeout: timeoutMs, maxBuffer: MAX_OUTPUT_BYTES, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error) {
          const wrapped = new Error(String(stderr || error.message).trim() || 'CLI_EXEC_FAILED');
          wrapped.code = error.code || 'CLI_EXEC_FAILED';
          wrapped.stderr = String(stderr || '');
          reject(wrapped);
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || ''), code: 0 });
      }
    );
  });
}

function createZhihuProvider(options = {}) {
  const env = options.env || process.env;
  const binaryPath = options.binaryPath || env.ZHIHU_CLI_BIN || null;
  const run = options.run || defaultRun;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

  async function search({ query, count } = {}) {
    const args = buildSearchArgs({ query, count });

    if (!binaryPath) {
      return {
        ok: false,
        code: 'CLI_NOT_CONFIGURED',
        message: '未找到 zhihu-cli 可执行文件，请设置 ZHIHU_CLI_BIN。',
        items: []
      };
    }

    let result;
    try {
      result = await run(args, { binaryPath, timeoutMs });
    } catch (error) {
      const missing = error.code === 'ENOENT';
      return {
        ok: false,
        code: missing ? 'CLI_UNAVAILABLE' : 'CLI_FAILED',
        message: missing ? 'zhihu-cli 无法执行，请检查二进制路径与执行权限。' : String(error.message || 'CLI_FAILED').slice(0, 500),
        items: []
      };
    }

    if (result && result.code && result.code !== 0) {
      return {
        ok: false,
        code: 'CLI_FAILED',
        message: String(result.stderr || `zhihu-cli exited with ${result.code}`).slice(0, 500),
        items: []
      };
    }

    let parsed;
    try {
      parsed = JSON.parse(result.stdout);
    } catch {
      return { ok: false, code: 'CLI_INVALID_OUTPUT', message: 'zhihu-cli 返回了非 JSON 输出。', items: [] };
    }

    return normalizeSearchResponse(parsed);
  }

  return { search, binaryPath };
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  buildSearchArgs,
  createZhihuProvider,
  defaultRun,
  resolveBinaryPath
};
