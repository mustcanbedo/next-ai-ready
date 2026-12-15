// Standalone npm consumer. Copy this file anywhere and run: node verify.mjs
/* global process, console, URL */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

const dependencies = {
  "next-ai-ready": "0.1.0-alpha.25",
  "@modelcontextprotocol/sdk": "1.32.0",
  zod: "4.6.7",
};
// See dist.integrity at https://registry.npmjs.org/next-ai-ready/0.1.0-alpha.25
const integrity = "sha512-9G5mgHaAbvNFlA4vSGqdMVsdSUgn2V0caq4EIVHtbVxK15SMpFrZKTUURBGJk/HkTId8udDHqpc/5sN+Rmr+Zw==";

const actions = `
import { defineActions, defineAction } from "next-ai-ready/actions";
import { z } from "zod";

const catalog = [
  { id: "hoodie", name: "AI Hoodie", price: 49, tag: "apparel" },
  { id: "mug", name: "LLM Mug", price: 18, tag: "merch" },
  { id: "stickers", name: "Sticker Pack", price: 9, tag: "merch" },
];
export default defineActions([defineAction({
  name: "search_products",
  description: "Find public products by name or tag. Prices are in USD.",
  public: true,
  mcp: { readOnlyHint: true, structuredOutput: true },
  input: z.strictObject({ q: z.string().trim().min(1).max(80) }),
  output: z.object({ results: z.array(z.object({
    id: z.string(), name: z.string(), price: z.number()
  })) }),
  handler: ({ q }) => {
    const needle = q.toLowerCase();
    const results = catalog
      .filter(({ name, tag }) => name.toLowerCase().includes(needle) || tag.includes(needle))
      .map(({ id, name, price }) => ({ id, name, price }));
    return { results };
  },
})]);
`;

// Both consumers use the same order, release decision and expected SHA-512.
export async function selectPackages([flag, dir, ...extra]) {
  const packed = new Map();
  if (flag !== undefined) {
    assert(["--packed", "--planned"].includes(flag) && dir && !extra.length,
      "Usage: node verify.mjs [--packed|--planned <pack directory>]");
    const local = JSON.parse(await readFile(join(dir, "packages.json"), "utf8"));
    const planned = flag === "--planned";
    const rows = planned ? JSON.parse(await readFile(resolve(dir) + ".first-call.json", "utf8")) : [];
    if (planned) assert(Array.isArray(rows) && rows.length === local.length, "Incomplete preflight plan");
    for (const [index, item] of local.entries()) {
      const { name, version, filename } = item;
      const row = planned ? rows[index] : { publish: true, integrity: item.integrity };
      if (planned) {
        assert.deepEqual([row.name, row.version, row.packedIntegrity], [name, version, item.integrity], "Stale plan for " + name);
        assert.equal(typeof row.publish, "boolean", name);
        assert.match(row.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/, name);
        if (row.publish) assert.equal(row.integrity, item.integrity, "Local digest differs for " + name);
      }
      if (name === "create-next-ai-ready") continue;
      assert(name === "next-ai-ready" || name.startsWith("@next-ai-ready/"), name);
      assert(!packed.has(name) && basename(filename) === filename && filename.endsWith(".tgz"), name);
      packed.set(name, { ...item, integrity: row.integrity, source: row.publish ? "file" : "registry" });
    }
    assert(packed.has("next-ai-ready"), "Missing next-ai-ready tarball");
  }
  return packed;
}

async function verify(cwd, args) {
  const [flag, dir] = args;
  const manifest = join(cwd, "package.json");
  const install = { private: true, dependencies: { ...dependencies }, overrides: {} };
  const observed = new Map();
  const packed = await selectPackages(args);
  for (const { name, version, filename, source } of packed.values()) {
    const spec = source === "file" ? "file:" + resolve(dir, filename) : version;
    if (name === "next-ai-ready") install.dependencies[name] = spec;
    else install.overrides[flag === "--planned" ? name + "@" + version : name] = spec;
  }
  await writeFile(manifest, JSON.stringify(install));
  execFileSync("npm", [
    "install", "--ignore-scripts", "--no-audit", "--no-fund", "--package-lock",
    "--registry=https://registry.npmjs.org/", "--fetch-retries=1", "--loglevel=error",
  ], { cwd, timeout: 180_000, stdio: ["ignore", "ignore", "inherit"] });
  const { packages } = JSON.parse(await readFile(join(cwd, "package-lock.json"), "utf8"));
  const packageDir = join(cwd, "node_modules", "next-ai-ready");
  const cli = join(packageDir, "dist", "cli.js");
  if (packed.size) {
    const missing = new Set(packed.keys());
    for (const [path, pkg] of Object.entries(packages)) {
      const name = path.split("node_modules/").at(-1);
      if (name !== "next-ai-ready" && !name.startsWith("@next-ai-ready/")) continue;
      const item = packed.get(name);
      assert(item, "Unexpected SDK dependency " + name);
      if (item.source === "file") {
        assert(pkg.resolved?.startsWith("file:"), "Expected local tarball for " + name);
        assert.equal(resolve(cwd, pkg.resolved.slice(5)), resolve(dir, item.filename), name);
      } else {
        assert.equal(new URL(pkg.resolved).origin, "https://registry.npmjs.org", "Expected npm registry for " + name);
      }
      const installedPkg = JSON.parse(await readFile(join(cwd, path, "package.json"), "utf8"));
      assert.deepEqual([installedPkg.name, installedPkg.version], [name, item.version], name);
      assert.equal(pkg.version, item.version, name);
      assert.equal(pkg.integrity, item.integrity, name);
      observed.set(name, { name, version: pkg.version, integrity: pkg.integrity,
        source: pkg.resolved.startsWith("file:") ? "file" : "registry" });
      missing.delete(name);
    }
    assert.deepEqual([...missing], [], "Missing SDK tarballs in the installed dependency tree");
    const installed = JSON.parse(await readFile(join(packageDir, "package.json"), "utf8"));
    const bin = installed.bin?.["next-ai-ready"];
    assert.equal(resolve(packageDir, bin ?? ""), cli, "next-ai-ready bin must target dist/cli.js");
    // npm creates a symlink on POSIX and command shims on Windows.
    if (process.platform !== "win32") {
      const link = join(cwd, "node_modules", ".bin", "next-ai-ready");
      assert.equal(await realpath(link), await realpath(cli), "Installed npm command points to a different file");
    }
  }
  const meta = packages["node_modules/next-ai-ready"];
  const expected = packed.size ? { ...dependencies, "next-ai-ready": packed.get("next-ai-ready").version } : dependencies;
  for (const [name, version] of Object.entries(expected)) {
    assert.equal(packages["node_modules/" + name]?.version, version, name);
  }
  if (!packed.size) assert.equal(meta.integrity, integrity);
  await writeFile(join(cwd, "ai-ready.config.mjs"), `
    import { defineConfig } from "next-ai-ready";
    export default defineConfig({
      site: { name: "Demo Shop", baseUrl: "https://shop.example.com" },
      actions: "./actions.mjs",
    });
  `);
  await writeFile(join(cwd, "actions.mjs"), actions);

  const require = createRequire(manifest);
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
  const client = new Client({ name: "first-call", version: "1.0.0" });
  const transport = new StdioClientTransport({
    cwd, command: process.execPath,
    args: [cli, "mcp", "--no-resources"],
  });
  const options = { timeout: 10_000 };
  const results = {};
  try {
    await client.connect(transport, options);
    const { tools } = await client.listTools(undefined, options);
    assert.deepEqual(tools.map(({ name }) => name), ["search_products"]);
    assert.equal(tools[0].annotations?.readOnlyHint, true);
    assert.equal(tools[0].outputSchema?.type, "object");
    for (const [q, expected] of [
      ["merch", [{ id: "mug", name: "LLM Mug", price: 18 }, { id: "stickers", name: "Sticker Pack", price: 9 }]],
      ["  HoOdIe  ", [{ id: "hoodie", name: "AI Hoodie", price: 49 }]],
      ["no-such-catalog-item", []],
    ]) {
      const reply = await client.callTool({ name: "search_products", arguments: { q } }, undefined, options);
      assert.notEqual(reply.isError, true);
      assert.deepEqual(reply.structuredContent, { results: expected });
      assert.deepEqual(JSON.parse(reply.content[0].text), reply.structuredContent);
      results[q] = reply.structuredContent.results;
    }
    const invalid = await client.callTool(
      { name: "search_products", arguments: { q: "   " } }, undefined, options,
    );
    assert.equal(invalid.isError, true, "blank query should be rejected");
  } finally {
    await client.close();
  }
  return {
    status: "pass", node: process.version, dependencies: expected, integrity: meta.integrity,
    ...(flag === "--planned" && { sdk: [...packed.keys()].map(name => observed.get(name)) }),
    transport: "stdio", tool: "search_products", readOnlyHint: true, blankQueryRejected: true, results,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const cwd = await mkdtemp(join(tmpdir(), "next-ai-ready-first-call-"));
  try {
    console.log(JSON.stringify(await verify(cwd, process.argv.slice(2)), null, 2));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
