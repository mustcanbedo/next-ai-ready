import assert from 'node:assert/strict';
import test from 'node:test';
import { planPackage } from './publish-trusted-alpha.mjs';

const pack = (version) => ({ name: 'next-ai-ready', version, integrity: 'candidate' });
const registry = {
  'dist-tags': { alpha: '0.1.0-alpha.24', latest: '0.1.0-alpha.22' },
  versions: {
    '0.1.0-alpha.24': { dist: { integrity: 'registered' } },
    '0.1.0-alpha.23': { dist: { integrity: 'older' } },
    '0.1.0-alpha.26': { dist: { integrity: 'without-tag' } },
  },
};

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
