import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { assertTokenlessNpm, planPackage } from './publish-trusted-alpha.mjs';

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
  const [prepare, publish] = flow.split(/^  publish:$/m);
  assert.match(prepare, /publish-trusted-alpha\.mjs preflight [^\n]+[\s\S]+actions\/upload-artifact/);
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
