/* global URL */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { stagedMcpOverrides } from './first-call/http.mjs';
import { assertTokenlessNpm, planPackage, writeFirstCallPlan } from './publish-trusted-alpha.mjs';

const pack = (version) => ({ name: 'next-ai-ready', version, integrity: 'candidate' });
const registry = {
  'dist-tags': { alpha: '0.1.0-alpha.24', latest: '0.1.0-alpha.22' },
  versions: {
    '0.1.0-alpha.24': { dist: { integrity: 'registered' } },
    '0.1.0-alpha.23': { dist: { integrity: 'older' } },
    '0.1.0-alpha.26': { dist: { integrity: 'without-tag' } },
  },
};

test('refuses static credentials including the setup-node v6 placeholder', () => {
  assert.doesNotThrow(() => assertTokenlessNpm({}));
  for (const key of ['NODE_AUTH_TOKEN', 'NPM_TOKEN', 'NPM_ID_TOKEN']) {
    assert.throws(() => assertTokenlessNpm({ [key]: 'XXXXX-XXXXX-XXXXX-XXXXX' }), new RegExp(key + ' must be absent'));
  }
});

test('alpha workflow leaves npm authentication to OIDC and preflights before upload', () => {
  const flow = readFileSync(new URL('../.github/workflows/release-alpha.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(flow, /^\s*(registry-url|NODE_AUTH_TOKEN|NPM_TOKEN|NPM_ID_TOKEN)\s*:/m);
  const [prepare, publish] = flow.split(/^ {2}publish:$/m);
  const preflight = prepare.indexOf('publish-trusted-alpha.mjs preflight "$RUNNER_TEMP/npm-alpha" --first-call-plan');
  const firstCall = prepare.indexOf('first-call/verify.mjs --planned "$RUNNER_TEMP/npm-alpha"');
  const http = prepare.indexOf('first-call/http.mjs --planned "$RUNNER_TEMP/npm-alpha"');
  const smoke = prepare.indexOf('pnpm verify:release');
  assert.ok(smoke >= 0 && preflight > smoke && firstCall > preflight && http > firstCall);
  assert.ok(prepare.indexOf('actions/upload-artifact') > http);
  assert.doesNotMatch(prepare, /id-token:\s*write|publish-trusted-alpha\.mjs publish /);
  assert.match(publish, /if: inputs\.confirmation == 'publish-alpha'/);
  assert.match(publish, /id-token:\s*write/);
});

test('publishes a fresh alpha and records the current latest', () => {
  assert.deepEqual(planPackage(pack('0.1.0-alpha.25'), registry), {
    publish: true, latest: '0.1.0-alpha.22', integrity: 'candidate',
  });
});

test('an existing alpha uses the public package integrity instead of republishing', () => {
  assert.deepEqual(planPackage(pack('0.1.0-alpha.24'), registry), {
    publish: false, latest: '0.1.0-alpha.22', integrity: 'registered',
  });
});

test('rejects non-alpha versions, old releases and existing untagged versions', () => {
  assert.throws(() => planPackage(pack('0.1.0'), registry));
  assert.throws(() => planPackage(pack('0.1.0-alpha.23'), registry), /backwards/);
  assert.throws(() => planPackage(pack('0.1.0-alpha.26'), registry), /without the alpha tag/);
});

test('first-call preflight keeps both origins distinct and leaves the release upload intact', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'alpha-plan-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'artifacts');
  mkdirSync(dir);
  const pending = pack('0.1.0-alpha.25');
  const existing = { ...pack('0.1.0-alpha.24'), name: '@next-ai-ready/core', integrity: 'repacked' };
  const packed = [pending, existing];
  const manifest = join(dir, 'packages.json');
  writeFileSync(manifest, JSON.stringify(packed));
  const plans = packed.map((item) => ({ ...item, ...planPackage(item, registry) }));
  writeFirstCallPlan(dir, packed, plans);
  assert.deepEqual(JSON.parse(readFileSync(dir + '.first-call.json', 'utf8')), [
    { ...pending, publish: true, packedIntegrity: 'candidate' },
    { ...existing, publish: false, integrity: 'registered', packedIntegrity: 'repacked' },
  ]);
  assert.deepEqual(readdirSync(dir), ['packages.json']);
  assert.equal(readFileSync(manifest, 'utf8'), JSON.stringify(packed));
  assert.throws(() => writeFirstCallPlan(dir, packed, plans), { code: 'EEXIST' });
});

test('a skipped package uses the registry digest even when a same-version local fix exists', async (t) => {
  const { selectPackages } = await import('./first-call/verify.mjs');
  const root = mkdtempSync(join(tmpdir(), 'mcp-selection-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'packages');
  mkdirSync(dir);
  const local = 'sha512-' + 'A'.repeat(86) + '==';
  const remote = 'sha512-' + 'B'.repeat(85) + 'A==';
  const version = '0.1.0-alpha.25';
  const packed = ['next-ai-ready', '@next-ai-ready/next'].map((name, i) => ({
    name, version, filename: i + '.tgz', integrity: local,
  }));
  writeFileSync(join(dir, 'packages.json'), JSON.stringify(packed));
  writeFirstCallPlan(dir, packed, [
    { ...packed[0], publish: true }, { ...packed[1], publish: false, integrity: remote },
  ]);
  const select = () => selectPackages(['--planned', dir]);
  const chosen = await select();
  assert.deepEqual(chosen.get('next-ai-ready'), { ...packed[0], source: 'file' });
  assert.deepEqual(chosen.get('@next-ai-ready/next'), { ...packed[1], source: 'registry', integrity: remote });
  packed[1].version = '0.1.0-alpha.26';
  writeFileSync(join(dir, 'packages.json'), JSON.stringify(packed));
  await assert.rejects(select(), /Stale plan for @next-ai-ready\/next/);
});

test('scope the prerelease caret override to an unpublished MCP and LLMS pair', () => {
  const mcp = { version: '0.1.0-alpha.33', source: 'file' };
  const llms = { version: '0.1.0-alpha.22', filename: 'renderer.tgz', source: 'file' };
  const pair = new Map([['@next-ai-ready/mcp', mcp], ['@next-ai-ready/llms', llms]]);
  const dir = join(tmpdir(), 'staged');
  assert.deepEqual(stagedMcpOverrides(pair, dir), {
    '@next-ai-ready/mcp@0.1.0-alpha.33>@next-ai-ready/llms@^0.1.0-alpha.22': 'file:' + join(dir, llms.filename),
  });
  for (const [a, b] of [['registry', 'registry'], ['registry', 'file'], ['file', 'registry']]) {
    mcp.source = a;
    llms.source = b;
    assert.deepEqual(stagedMcpOverrides(pair, dir), {});
  }
});
