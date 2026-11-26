const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildBrief, getLanAddresses, mimeFor, readCases, PRESET_QUESTION } = require('../server/index');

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

test('a related question resolves to its parent preset case', () => {
  const result = buildBrief('充到 80% 和充到 100%，该怎么选？');
  assert.equal(result.ok, true);
  assert.equal(result.data.id, 'battery-charging');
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

test('LAN address discovery only returns IPv4 address strings', () => {
  assert.ok(Array.isArray(getLanAddresses()));
  assert.ok(getLanAddresses().every(address => /^\d{1,3}(\.\d{1,3}){3}$/.test(address)));
});

test('direct file opening shows a localhost instruction instead of a blank page', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /window\.location\.protocol === 'file:'/);
  assert.match(html, /http:\/\/localhost:4173\//);
});

test('standalone build is configured as a single HTML handoff', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-standalone.mjs'), 'utf8');
  assert.match(script, /前提-直接打开\.html/);
  assert.match(script, /style=|<style>/);
});

test('built assets are served with browser-executable MIME types', () => {
  assert.equal(mimeFor('index.html'), 'text/html; charset=utf-8');
  assert.equal(mimeFor('assets/app.js'), 'text/javascript; charset=utf-8');
  assert.equal(mimeFor('assets/app.css'), 'text/css; charset=utf-8');
});

