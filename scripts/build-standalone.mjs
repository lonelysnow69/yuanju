import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--config', 'vite.standalone.config.mts'], { cwd: root, stdio: 'inherit' });

const outputDir = path.join(root, 'dist-standalone');
const js = readFileSync(path.join(outputDir, 'assets', 'app.js'), 'utf8');
const cssFile = readdirSync(path.join(outputDir, 'assets')).find(file => file.endsWith('.css'));
if (!cssFile) throw new Error('Standalone CSS asset was not generated');
const css = readFileSync(path.join(outputDir, 'assets', cssFile), 'utf8');
const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="前提：把知乎回答整理成可核对的知识简报" />
    <title>前提｜可核对的知识简报</title>
    <style>${css}</style>
  </head>
  <body><div id="root"></div><script>${js}</script></body>
</html>
`;
writeFileSync(path.join(outputDir, '前提-直接打开.html'), html);
console.log('Standalone file written to dist-standalone/前提-直接打开.html');
