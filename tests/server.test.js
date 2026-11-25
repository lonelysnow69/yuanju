const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { buildBrief, getLanAddresses, PRESET_QUESTION } = require('../server/index');

test('fixed case returns a preset brief', () => {
  const result = buildBrief(PRESET_QUESTION);
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'PRESET');
  assert.equal(result.data.id, 'lens-selection');
  assert.equal(result.data.claims.length, 4);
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

test('demo page has valid inline JavaScript', () => {
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'demo', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Function(script));
});

test('LAN address discovery only returns IPv4 address strings', () => {
  assert.ok(Array.isArray(getLanAddresses()));
  assert.ok(getLanAddresses().every(address => /^\d{1,3}(\.\d{1,3}){3}$/.test(address)));
});

