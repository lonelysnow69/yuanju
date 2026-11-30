import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const RUNTIME_DIR = path.join(ROOT, '.runtime');
const SERVER_FILE = path.join(ROOT, 'server', 'index.js');
export const LOCAL_URL = 'http://localhost:4173/';
// 与服务端的 IPv6 双栈监听保持一致；Windows 上直接探测 127.0.0.1
// 可能绕过 ::1，造成“服务已启动但启动器误判失败”。
export const HEALTH_URL = 'http://localhost:4173/api/health';

export function checkHealth(url = HEALTH_URL, timeoutMs = 900) {
  return new Promise(resolve => {
    const request = http.get(url, { timeout: timeoutMs }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => {
        try {
          const payload = JSON.parse(body);
          resolve(response.statusCode === 200 && payload?.ok === true && payload?.service === 'qian-ti-mvp');
        } catch {
          resolve(false);
        }
      });
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(false));
  });
}

export async function waitForHealth({
  healthCheck = checkHealth,
  attempts = 40,
  intervalMs = 250
} = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (await healthCheck()) return true;
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  return false;
}

function startDetachedServer() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  const stdout = fs.openSync(path.join(RUNTIME_DIR, 'server.log'), 'a');
  const stderr = fs.openSync(path.join(RUNTIME_DIR, 'server-error.log'), 'a');
  const child = spawn(process.execPath, [SERVER_FILE], {
    cwd: ROOT,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', stdout, stderr]
  });
  child.unref();
  fs.closeSync(stdout);
  fs.closeSync(stderr);
  return child.pid;
}

export async function ensureServer({
  healthCheck = checkHealth,
  startServer = startDetachedServer,
  waitOptions = {}
} = {}) {
  if (await healthCheck()) return { ok: true, started: false, pid: null };
  const pid = await startServer();
  const ready = await waitForHealth({ healthCheck, ...waitOptions });
  return ready
    ? { ok: true, started: true, pid }
    : { ok: false, started: true, pid };
}

function openBrowser() {
  const child = spawn('cmd.exe', ['/d', '/c', 'start', '', LOCAL_URL], {
    detached: true,
    windowsHide: true,
    stdio: 'ignore'
  });
  child.unref();
}

async function main() {
  const noBrowser = process.argv.includes('--no-browser');
  const result = await ensureServer();
  if (!result.ok) {
    fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    const message = `${new Date().toISOString()} 本地服务未能在 10 秒内启动，请查看 server-error.log。\n`;
    fs.appendFileSync(path.join(RUNTIME_DIR, 'launcher-error.log'), message);
    console.error(message.trim());
    process.exitCode = 1;
    return;
  }
  if (!noBrowser) openBrowser();
  console.log(result.started ? `本地服务已启动：${LOCAL_URL}` : `本地服务已在运行：${LOCAL_URL}`);
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) await main();
