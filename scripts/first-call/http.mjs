/* global process, console, URL */
// Fresh consumer: no route, action, package or build output from a previous run.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { selectPackages } from "./verify.mjs";

const dependencies = {
  next: "16.4.6", react: "19.2.5", "react-dom": "19.2.5",
  "@modelcontextprotocol/sdk": "1.32.2", "mcp-handler": "1.0.6", zod: "4.6.7",
  typescript: "5.9.3", "@types/node": "20.19.41", "@types/react": "19.2.15", yaml: "2.9.1",
};
const meta = "next-ai-ready";
const json = file => JSON.parse(readFileSync(file, "utf8"));
const sha = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const route = "app/api/mcp/[transport]/route.ts";
const probe = fileURLToPath(new URL("./probe-http.mjs", import.meta.url));

function run(cwd, command, args) {
  execFileSync(command, args, {
    cwd, timeout: 240_000, stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", CI: "1" },
  });
}

// Verify lock provenance and the copies actually used by the installed meta package.
function inspect(cwd, dir, packed) {
  const modules = join(cwd, "node_modules");
  const root = realpathSync(join(modules, meta));
  const cli = join(root, "dist/cli.js");
  assert.equal(resolve(root, json(join(root, "package.json")).bin[meta]), cli);
  for (const [name, version] of Object.entries(dependencies))
    assert.equal(json(join(modules, name, "package.json")).version, version, name);

  const { parse } = createRequire(join(cwd, "package.json"))("yaml");
  const { packages } = parse(readFileSync(join(cwd, "pnpm-lock.yaml"), "utf8"));
  const observed = [];
  for (const [key, value] of Object.entries(packages)) {
    if (!key.startsWith(meta + "@") && !key.startsWith("@next-ai-ready/")) continue;
    const name = key.slice(0, key.indexOf("@", 1));
    const item = packed.get(name);
    assert(item && !observed.some(o => o.name === name), "Unexpected SDK resolution " + key);
    const { version, filename, source } = item;
    const { integrity, tarball } = value.resolution;
    assert.equal(integrity, item.integrity, "Lock integrity mismatch " + name);
    if (source === "file") {
      assert(tarball.startsWith("file:") && key === name + "@" + tarball, name);
      assert.equal(resolve(cwd, tarball.slice(5)), resolve(dir, filename), name);
      assert.equal(value.version, version, name);
    } else {
      assert.equal(key, name + "@" + version, name);
      const short = name.split("/").at(-1);
      assert.equal(tarball, "https://registry.npmjs.org/" + name + "/-/" + short + "-" + version + ".tgz", name);
    }
    const path = name === meta ? root : realpathSync(join(dirname(root), name));
    assert(path.startsWith(modules + sep), name);
    const manifest = json(join(path, "package.json"));
    assert.deepEqual([manifest.name, manifest.version], [name, version], name);
    observed.push({ name, version, source, integrity });
  }
  assert.equal(observed.length, packed.size, "Missing SDK package");
  const next = realpathSync(join(dirname(root), "@next-ai-ready/next"));
  // Resolve using ESM import conditions from the same installed package as dist/cli.js.
  const check = 'console.log(JSON.stringify(["cli","handlers/mcp"].map(p => import.meta.resolve("@next-ai-ready/next/" + p))))';
  const entries = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", check], { cwd: root }));
  const files = ["dist/cli/index.js", "dist/handlers/mcp.js"].map(file => join(next, file));
  assert.deepEqual(entries, files.map(file => pathToFileURL(file).href));
  return { sdk: observed, cliSha256: sha(cli), generatorSha256: sha(files[0]), handlerSha256: sha(files[1]) };
}

// pnpm 9 treats MCP's workspace:^ edge separately from the exact LLMS
// pins in the plugin and meta package. Scope it to the two staged archives.
export function stagedMcpOverrides(packed, dir) {
  const mcp = packed.get("@next-ai-ready/mcp");
  const llms = packed.get("@next-ai-ready/llms");
  if (mcp?.source !== "file" || llms?.source !== "file") return {};
  return {
    [`@next-ai-ready/mcp@${mcp.version}>@next-ai-ready/llms@^${llms.version}`]: "file:" + resolve(dir, llms.filename),
  };
}

export async function prepare(cwd, args, report) {
  report.stage = "plan";
  assert(args[0] === "--planned" && args.length === 2, "Usage: node http.mjs --planned <pack directory>");
  const dir = resolve(args[1]);
  const packed = await selectPackages(args);
  assert.equal(packed.size, 9, "Expected the meta package and eight SDK dependencies");
  const install = { private: true, packageManager: "pnpm@9.12.0", dependencies: { ...dependencies },
    pnpm: { overrides: { csstype: "3.2.3" } } };
  for (const { name, version, filename, integrity, source } of packed.values()) {
    const path = resolve(dir, filename);
    if (source === "file") {
      assert.equal("sha512-" + createHash("sha512").update(readFileSync(path)).digest("base64"),
        integrity, "Tarball changed " + name);
    }
    const spec = source === "file" ? "file:" + path : version;
    if (name === meta) install.dependencies[name] = spec;
    else install.pnpm.overrides[name + "@" + version] = spec;
  }
  Object.assign(install.pnpm.overrides, stagedMcpOverrides(packed, dir));
  report.stage = "install";
  writeFileSync(join(cwd, "package.json"), JSON.stringify(install), { flag: "wx" });
  run(cwd, "pnpm", ["install", "--ignore-scripts", "--strict-peer-dependencies", "--no-frozen-lockfile",
    "--config.lockfile-include-tarball-url=true", "--registry=https://registry.npmjs.org/"]);
  report.stage = "provenance";
  Object.assign(report, inspect(cwd, dir, packed), { dependencies });
  report.stage = "init";
  mkdirSync(join(cwd, "app"));
  mkdirSync(join(cwd, "content"));
  writeFileSync(join(cwd, "app/layout.tsx"),
    "export default function Root({children}: {children: React.ReactNode}) { return <html><body>{children}</body></html> }\n");
  writeFileSync(join(cwd, "app/page.tsx"), "export default function Home(){return <main>Start</main>}\n");
  writeFileSync(join(cwd, "content/index.mdx"),
    "---\ntitle: Quick start\ndescription: A first run in a clean app\n---\n# Quick start\n\nTry the first call.\n");
  writeFileSync(join(cwd, "tsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2022", moduleResolution: "Bundler", module: "ESNext",
      jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true },
  }));
  run(cwd, process.execPath, ["node_modules/next-ai-ready/dist/cli.js", "init", "--with-capabilities"]);
  report.generatedRoute = sha(join(cwd, route));
  report.generatedAction = sha(join(cwd, "actions/index.ts"));
}

export function buildAndProbe(cwd, report) {
  report.route = sha(join(cwd, route));
  report.action = sha(join(cwd, "actions/index.ts"));
  report.stage = "sdk-build";
  run(cwd, process.execPath, ["node_modules/next-ai-ready/dist/cli.js", "build"]);
  report.stage = "next-build";
  run(cwd, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
  report.stage = "probe";
  const result = spawnSync(process.execPath, [probe, cwd], { cwd, encoding: "utf8", timeout: 90_000 });
  if (result.error) throw result.error;
  const record = JSON.parse(result.stdout);
  assert.equal(record.exit, result.status);
  if (result.status === 0) {
    assert(record.connect && record.listedPing && record.call && record.echo && record.stopped);
  }
  Object.assign(report, record);
  report.stage = record.failedAt || "complete";
  report.status = record.exit === 0 ? "pass" : record.exit === 2 ? "not-tested" : "fail";
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = { node: process.version, status: "not-tested", exit: 2 };
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "mcp-http-")));
  try {
    await prepare(cwd, process.argv.slice(2), report);
    buildAndProbe(cwd, report);
  } catch (error) {
    console.error(error.message);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
  console.log(JSON.stringify(report));
  process.exitCode = report.exit;
}
