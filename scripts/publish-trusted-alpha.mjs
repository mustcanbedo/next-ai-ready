/* global process, console, URL, fetch, AbortSignal, Buffer */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('..', import.meta.url));
const registry = 'https://registry.npmjs.org';
const packageDirs = ['core', 'semantic', 'mdx', 'actions', 'llms', 'openapi', 'mcp', 'next', 'meta', 'create-next-ai-ready'];
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function alphaParts(version) {
  assert.match(version, /^\d+\.\d+\.\d+-alpha\.\d+$/);
  return version.match(/\d+/g).map(Number);
}

function compareAlpha(candidate, current) {
  const lhs = alphaParts(candidate);
  const rhs = alphaParts(current);
  const changed = lhs.findIndex((part, i) => part !== rhs[i]);
  return changed === -1 ? 0 : lhs[changed] - rhs[changed];
}

export function planPackage({ name, version, integrity }, registryData) {
  alphaParts(version);
  const current = registryData['dist-tags'].alpha;
  assert(compareAlpha(version, current) >= 0, `${name}: refusing to move alpha backwards from ${current} to ${version}`);
  const published = registryData.versions[version];
  if (published) {
    assert.equal(current, version, `${name}: exact version exists without the alpha tag`);
    return { publish: false, latest: registryData['dist-tags'].latest, integrity: published.dist.integrity };
  }
  assert.notEqual(current, version, `${name}: alpha points to a missing version`);
  return { publish: true, latest: registryData['dist-tags'].latest, integrity };
}

function readTarball(dir, filename) {
  assert.equal(filename, filename.split('/').at(-1), 'Expected a tarball filename');
  const path = join(dir, filename);
  const contents = readFileSync(path);
  const manifest = JSON.parse(execFileSync('tar', ['-xOf', path, 'package/package.json'], { encoding: 'utf8' }));
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const value of Object.values(manifest[field] ?? {})) {
      assert(!value.startsWith('workspace:'), `${manifest.name}: unconverted workspace dependency`);
    }
  }
  return {
    name: manifest.name,
    version: manifest.version,
    filename,
    integrity: 'sha512-' + createHash('sha512').update(contents).digest('base64'),
  };
}

function sourceManifests() {
  return packageDirs.map((dir) => {
    const cwd = join(root, 'packages', dir);
    const { name, version } = readJson(join(cwd, 'package.json'));
    alphaParts(version);
    return { cwd, name, version };
  });
}

async function getPackument({ name }) {
  const response = await fetch(`${registry}/${encodeURIComponent(name)}?time=${Date.now()}`, {
    headers: { 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`${name}: registry returned ${response.status}`);
  return response.json();
}

async function waitForPublic(packages) {
  const deadline = Date.now() + 20 * 60_000;
  let pending = packages;
  const verified = [];
  do {
    const checks = await Promise.all(pending.map(async (item) => {
      let doc;
      try {
        doc = await getPackument(item);
      } catch {
        return item;
      }
      const tags = doc['dist-tags'];
      assert.equal(tags.latest, item.latest, `${item.name}: latest changed`);
      const version = doc.versions[item.version];
      if (!version || tags.alpha !== item.version) return item;
      const { integrity, tarball, attestations } = version.dist;
      assert.equal(integrity, item.integrity, `${item.name}: integrity mismatch`);
      assert.equal(new URL(tarball).origin, registry);
      let response;
      try {
        response = await fetch(tarball, { redirect: 'error', signal: AbortSignal.timeout(30000) });
      } catch {
        return item;
      }
      if (!response.ok) return item;
      const digest = createHash('sha512').update(Buffer.from(await response.arrayBuffer())).digest('base64');
      assert.equal(`sha512-${digest}`, integrity, `${item.name}: download integrity mismatch`);
      if (item.publish) assert(attestations?.url, `${item.name}: missing provenance attestation`);
      console.log(`Verified ${item.name}@${item.version} (latest ${tags.latest})`);
      verified.push({ name: item.name, version: item.version, latestBefore: item.latest, tags, integrity, attestations: attestations?.url });
      return null;
    }));
    pending = checks.filter(Boolean);
    if (pending.length > 0) await delay(10_000);
  } while (pending.length > 0 && Date.now() < deadline);
  assert.equal(pending.length, 0, `Still waiting for: ${pending.map(({ name }) => name).join(', ')}`);
  return verified;
}

export function assertTokenlessNpm(env) {
  for (const key of ['NPM_TOKEN', 'NODE_AUTH_TOKEN', 'NPM_ID_TOKEN']) {
    assert(!env[key], `${key} must be absent`);
  }
}

function assertOidcRunner() {
  assert.equal(process.env.GITHUB_ACTIONS, 'true');
  assert.ok(process.env.ACTIONS_ID_TOKEN_REQUEST_URL && process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN, 'Missing GitHub OIDC permission');
}

function assertNpmVersion() {
  const [major, minor, patch] = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim().split('.').map(Number);
  assert(major > 11 || (major === 11 && (minor > 5 || (minor === 5 && patch >= 1))),
    'npm CLI 11.5.1 or newer required');
}

// Keep the preflight projection beside the upload directory. The publisher still reads packages.json.
export function writeFirstCallPlan(dir, packed, plans) {
  const rows = plans.map(({ name, version, publish, integrity }, i) => ({
    name, version, publish, integrity, packedIntegrity: packed[i].integrity,
  }));
  writeFileSync(resolve(dir) + '.first-call.json', JSON.stringify(rows) + '\n', { flag: 'wx' });
}

async function main([mode, location, option]) {
  assert(location && ['pack', 'preflight', 'publish'].includes(mode), 'Expected pack|preflight|publish and an artifact directory');
  const dir = resolve(location);
  const manifests = sourceManifests();
  if (mode === 'pack') {
    mkdirSync(dir, { recursive: true });
    assert.equal(readdirSync(dir).length, 0, 'Pack destination must be empty');
    const packages = manifests.map(({ cwd, name, version }) => {
      execFileSync('pnpm', ['pack', '--pack-destination', dir], { cwd, stdio: 'inherit' });
      const filename = `${name.replace('@', '').replace('/', '-')}-${version}.tgz`;
      const item = readTarball(dir, filename);
      assert.equal(item.name, name);
      assert.equal(item.version, version);
      return item;
    });
    writeFileSync(join(dir, 'packages.json'), JSON.stringify(packages, null, 2) + '\n');
    return;
  }

  assertTokenlessNpm(process.env);
  assertNpmVersion();
  if (mode === 'publish') assertOidcRunner();
  const packed = readJson(join(dir, 'packages.json'));
  assert.deepEqual(packed.map(({ name, version }) => ({ name, version })), manifests.map(({ name, version }) => ({ name, version })));
  for (const item of packed) assert.deepEqual(readTarball(dir, item.filename), item);
  const plans = await Promise.all(packed.map(async (item) => ({ ...item, ...planPackage(item, await getPackument(item)) })));
  if (mode === 'preflight') {
    if (option === '--first-call-plan') writeFirstCallPlan(dir, packed, plans);
    for (const item of plans) {
      console.log(`${item.name}@${item.version}: ${item.publish ? 'would publish to alpha' : 'already on alpha'} (latest ${item.latest})`);
    }
    return;
  }
  assert.equal(mode, 'publish');
  const verified = [];
  for (const group of [plans.slice(0, 8), plans.slice(8, 9), plans.slice(9)]) {
    for (const item of group) {
      if (!item.publish) continue;
      execFileSync('npm', ['publish', join(dir, item.filename), '--tag=alpha', '--access=public',
        '--provenance', '--ignore-scripts', `--registry=${registry}`], { stdio: 'inherit' });
    }
    verified.push(...await waitForPublic(group));
  }
  const receipt = { commit: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, verifiedAt: new Date(), packages: verified };
  writeFileSync(join(dirname(dir), 'npm-alpha-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = verified.map(({ name, tags }) => `| ${name} | ${tags.alpha} | ${tags.latest} |`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['| Package | alpha | latest |', '| --- | --- | --- |', ...rows, ''].join('\n'));
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main(process.argv.slice(2));
}
