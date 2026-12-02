import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// 生成可以上传到知乎 AiWorks / 项目广场的交付包。
// 这个包与本地开发目录分离：不写死 .runtime、不在运行时读写磁盘、不在运行期读环境变量。

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, '.runtime', 'aiworks-package');
const zipPath = path.join(root, '.runtime', 'yuanju-aiworks.zip');

const INCLUDE = [
  'index.html',
  'package.json',
  'package-lock.json',
  'vite.config.mts',
  'tsconfig.json',
  'postcss.config.js',
  'tailwind.config.js',
  'components.json',
  '.env.example',
  'src',
  'server',
  'data',
  'public',
  'dist',
  '.gitignore',
  'README.md'
];

function readEnvFile() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs.readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#') && line.includes('='))
      .map(line => {
        const index = line.indexOf('=');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
      })
  );
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const entry of INCLUDE) {
  const from = path.join(root, entry);
  if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(outDir, entry), { recursive: true });
}

function patchFile(relative, replacers) {
  const file = path.join(outDir, relative);
  let text = fs.readFileSync(file, 'utf8');
  for (const [pattern, replacement] of replacers) {
    if (!pattern.test(text)) throw new Error(`${relative}: pattern not found -> ${pattern}`);
    text = text.replace(pattern, replacement);
  }
  fs.writeFileSync(file, text, 'utf8');
}

// 1) 云函数文件系统只读：排行榜统计只保留在内存。
const exploreFile = path.join(outDir, 'server', 'explore.js');
let exploreText = fs.readFileSync(exploreFile, 'utf8');
exploreText = exploreText.replace(
  /const DEFAULT_STATE_PATH = path\.join\(ROOT, '\.runtime', 'explore-stats\.json'\);/,
  'const DEFAULT_STATE_PATH = null;'
);
exploreText = exploreText.replace(
  /let state = readJson\(statePath, \{ entries: \[\] \}\);/,
  'let state = statePath ? readJson(statePath, { entries: [] }) : { entries: [] };'
);
const persistStart = exploreText.indexOf('function persist() {');
const persistEnd = exploreText.indexOf('\n  }', persistStart);
if (persistStart < 0 || persistEnd < 0) throw new Error('server/explore.js: persist() block not found');
exploreText = `${exploreText.slice(0, persistStart)}function persist() {\n    // 部署环境文件系统只读，统计数据只存在进程内存里。\n  }${exploreText.slice(persistEnd + 4)}`;
fs.writeFileSync(exploreFile, exploreText, 'utf8');

// 2) 运行期不读环境变量：统一走 data/runtime-config.json。
patchFile('server/zhihu/provider.js', [
  [/const env = options\.env \|\| process\.env;/, "const env = options.env || require('../runtime-config').env();"]
]);
patchFile('server/zhihu/answer.js', [
  [/const env = options\.env \|\| process\.env;/, "const env = options.env || require('../runtime-config').env();"]
]);
patchFile('server/auth/zhihu-oauth.js', [
  [/function readOAuthConfig\(env = process\.env\) \{/, "function readOAuthConfig(env = require('../runtime-config').env()) {"]
]);

// 3) 端口契约：监听所有网卡，而不是 loopback。
patchFile('server/index.js', [
  [/const HOST = process\.env\.HOST \|\| '::';/, "const HOST = '0.0.0.0';"]
]);

// 4) 后端独立清单：证明后端依赖闭包（后端只依赖 Node 内置模块）。
fs.writeFileSync(path.join(outDir, 'server', 'package.json'), `${JSON.stringify({
  name: 'qian-ti-server',
  version: '0.1.0',
  private: true,
  description: '前提 / 原据：知乎简报服务端（仅使用 Node 内置模块）',
  main: 'index.js',
  engines: { node: '>=20' }
}, null, 2)}\n`, 'utf8');

// 5) 固定 Node 主版本，避免构建环境漂移。
const manifestPath = path.join(outDir, 'package.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.engines = { ...(manifest.engines || {}), node: '>=20' };
manifest.scripts.build = 'vite build';
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

// 6) 交付用的运行时配置（评委打开就能用，赛后请立刻轮换 Access Secret）。
const env = readEnvFile();
fs.writeFileSync(path.join(outDir, 'data', 'runtime-config.json'), `${JSON.stringify({
  zhihu: {
    accessSecret: env.ZHIHU_ACCESS_SECRET || '',
    apiBaseUrl: env.ZHIHU_API_BASE_URL || 'https://developer.zhihu.com/api/v1/'
  },
  oauth: {
    appId: env.ZHIHU_OAUTH_APP_ID || '',
    appKey: env.ZHIHU_OAUTH_APP_KEY || '',
    redirectUri: env.ZHIHU_OAUTH_REDIRECT_URI || ''
  }
}, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.join(outDir, 'server', 'runtime-config.js'), `const fs = 'node:fs';
const path = require('node:path');

const CONFIG_PATH = path.join(__dirname, '..', 'data', 'runtime-config.json');

const EMPTY = { ZHIHU_ACCESS_SECRET: '', ZHIHU_API_BASE_URL: '', ZHIHU_OAUTH_APP_ID: '', ZHIHU_OAUTH_APP_KEY: '', ZHIHU_OAUTH_REDIRECT_URI: '' };

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function env() {
  const config = readConfig();
  const zhihu = config.zhihu || {};
  const oauth = config.oauth || {};
  return {
    ...EMPTY,
    ZHIHU_ACCESS_SECRET: zhihu.accessSecret || '',
    ZHIHU_API_BASE_URL: zhihu.apiBaseUrl || '',
    ZHIHU_OAUTH_APP_ID: oauth.appId || '',
    ZHIHU_OAUTH_APP_KEY: oauth.appKey || '',
    ZHIHU_OAUTH_REDIRECT_URI: oauth.redirectUri || ''
  };
}

module.exports = { env, readConfig };
`.replace("const fs = 'node:fs';", "const fs = require('node:fs');"), 'utf8');

// 7) 打包。
fs.rmSync(zipPath, { force: true });
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force`], { stdio: 'inherit' });

const size = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(1);
console.log(`package: ${outDir}`);
console.log(`zip: ${zipPath} (${size} MB)`);
