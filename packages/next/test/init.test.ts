import { createJiti } from "jiti";
import { describe, expect, it } from "vitest";
import { readdir, mkdtemp, readFile, writeFile, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInit } from "../src/cli/init.js";

async function makeTempProject() {
  const dir = await mkdtemp(join(tmpdir(), "nair-init-"));
  return {
    dir,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

describe("runInit()", () => {
  const sdk = "next-ai-ready build";
  it.each(["next build", sdk + " && next build"])("requires consent before merging a standalone hook with %s", async (build) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const file = join(dir, "package.json");
      const raw = JSON.stringify({ scripts: { prebuild: sdk, build, lint: "eslint ." } });
      await writeFile(file, raw);
      await expect(runInit({ cwd: dir, force: true, silent: true })).rejects.toMatchObject({ code: "PREBUILD_CONFLICT" });
      expect(await readdir(dir)).toEqual(["package.json"]);
      expect(await readFile(file, "utf8")).toBe(raw);
      const opts = { cwd: dir, silent: true, mergePrebuild: true };
      await runInit(opts);
      const first = await readFile(file, "utf8");
      expect(JSON.parse(first).scripts).toEqual({ build: sdk + " && next build", lint: "eslint .", typecheck: "tsc --noEmit" });
      expect((await runInit(opts)).patched).toEqual([]);
      expect(await readFile(file, "utf8")).toBe(first);
    } finally {
      await cleanup();
    }
  });

  it.each([
    { prebuild: sdk + " && echo done", build: "next build" },
    { prebuild: sdk + " --debug", build: "next build" },
    { prebuild: sdk + " # custom", build: "next build" },
    { prebuild: "echo " + sdk, build: "next build" },
    { prebuild: sdk, build: "next build", ci: "npm run prebuild" },
    { prebuild: sdk, build: "next build", postbuild: sdk },
    { prebuild: sdk, build: sdk + " && next build", postbuild: sdk },
    { prebuild: sdk, build: "next build", postbuild: "echo done && next-ai-ready  build" },
    { prebuild: sdk, build: "other" },
    { prebuild: sdk, build: "node --flag.js" },
    { prebuild: sdk, build: sdk + " && " + sdk + " && next build" },
  ])("refuses unsafe migration without scaffold writes: %j", async (scripts) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const file = join(dir, "package.json");
      const raw = JSON.stringify({ scripts });
      await writeFile(file, raw);
      await expect(runInit({ cwd: dir, silent: true, mergePrebuild: true })).rejects.toMatchObject({ code: "PREBUILD_CONFLICT" });
      expect(await readdir(dir)).toEqual(["package.json"]);
      expect(await readFile(file, "utf8")).toBe(raw);
    } finally {
      await cleanup();
    }
  });

  it("creates Knowledge Plane config + handler stubs by default", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.written).toContain("ai-ready.config.mjs");
      expect(result.written).toContain("app/%5Fai-ready/llms-txt/route.ts");
      expect(result.written).toContain("app/%5Fai-ready/md/[...path]/route.ts");
      expect(result.written).toContain("app/%5Fai-ready/md/route.ts");
      expect(result.written.some((path) => path.startsWith("app/_ai-ready/"))).toBe(false);
      expect(result.written).not.toContain("app/api/actions/[name]/route.ts");
      expect(result.written).not.toContain("app/api/mcp/[transport]/route.ts");
      expect(result.written).not.toContain("actions/index.mjs");
      expect(result.written).not.toContain("instrumentation.ts");
      expect(result.written).not.toContain("instrumentation-node.ts");
      expect(result.skipped).toHaveLength(0);

      const markdownRoute = await readFile(join(dir, "app/%5Fai-ready/md/[...path]/route.ts"), "utf8");
      expect(markdownRoute).toContain("GET(request: Request, context: any)");
      expect(markdownRoute).toContain("handlePageMarkdown(request, context)");

      const rootMarkdownRoute = await readFile(join(dir, "app/%5Fai-ready/md/route.ts"), "utf8");
      expect(rootMarkdownRoute).toContain("handlePageMarkdown(request, { params: {} })");

      const aiJsonRoute = await readFile(join(dir, "app/%5Fai-ready/ai-json/[...path]/route.ts"), "utf8");
      expect(aiJsonRoute).toContain("GET(request: Request, context: any)");
      expect(aiJsonRoute).toContain("handlePageAiJson(request, context)");

      const handler = await readFile(join(dir, "app/%5Fai-ready/llms-txt/route.ts"), "utf8");
      expect(handler).toContain('next-ai-ready/handlers/llms-txt');

      const config = await readFile(join(dir, "ai-ready.config.mjs"), "utf8");
      expect(config).not.toContain("actions:");
    } finally {
      await cleanup();
    }
  });

  it("adds a homepage handler beside an existing required catch-all without changing it", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const md = join(dir, "app/%5Fai-ready/md/[...parts]");
      await mkdir(md, { recursive: true });
      await writeFile(join(md, "route.js"), "// existing handler\n");
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.written).toContain("app/%5Fai-ready/md/route.ts");
      expect(result.written).not.toContain("app/%5Fai-ready/md/[...path]/route.ts");
      expect(await readFile(join(md, "route.js"), "utf8")).toBe("// existing handler\n");
    } finally {
      await cleanup();
    }
  });

  it("keeps a custom optional Markdown catch-all without creating conflicting siblings", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const md = join(dir, "app/%5Fai-ready/md/[[...slug]]");
      await mkdir(md, { recursive: true });
      await writeFile(join(md, "route.js"), "// optional handler\n");
      const result = await runInit({ cwd: dir, force: true, silent: true });
      expect(result.written).not.toContain("app/%5Fai-ready/md/route.ts");
      expect(result.written).not.toContain("app/%5Fai-ready/md/[...path]/route.ts");
      expect(await readFile(join(md, "route.js"), "utf8")).toBe("// optional handler\n");
    } finally {
      await cleanup();
    }
  });

  it("adds Capability Plane files only with --with-capabilities", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const result = await runInit({ cwd: dir, withCapabilities: true, silent: true });
      expect(result.written).toContain("app/api/actions/[name]/route.ts");
      expect(result.written).toContain("app/api/mcp/[transport]/route.ts");
      expect(result.written).toContain("actions/index.mjs");
      expect(result.written).toContain("instrumentation.ts");
      expect(result.written).toContain("instrumentation-node.ts");

      const actionRoute = await readFile(join(dir, "app/api/actions/[name]/route.ts"), "utf8");
      expect(actionRoute).toContain('../../../../actions/index.mjs');
      expect(actionRoute).not.toContain("@/actions");
      expect(actionRoute).toContain("POST(request: Request, context: any)");
      expect(actionRoute).toContain("handleAction(request, context)");

      const mcp = await readFile(join(dir, "app/api/mcp/[transport]/route.ts"), "utf8");
      expect(mcp).toContain("next-ai-ready/handlers/mcp");
      expect(mcp).toContain("handlerPromise ??= createAiReadyMcpHandler()");
      expect(mcp).toContain("handlerPromise = undefined");

      const config = await readFile(join(dir, "ai-ready.config.mjs"), "utf8");
      expect(config).toContain('actions: "./actions/index.mjs"');
    } finally {
      await cleanup();
    }
  });

  it("reserves the first handler for SSE and isolates Streamable HTTP POSTs", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await runInit({ cwd: dir, withCapabilities: true, silent: true });
      await writeFile(join(dir, "actions/index.mjs"), "");
      const stub = join(dir, "mcp.mjs");
      await writeFile(stub, `
let started = 0;
let ready = 0;
export async function createAiReadyMcpHandler() {
  // Let competing factories finish first if the route skips awaiting the shared handler.
  if (++started === 1) await Promise.resolve();
  const id = String(++ready);
  return () => new Response(id);
}
`);
      const jiti = createJiti(import.meta.url, { alias: { "next-ai-ready/handlers/mcp": stub } });
      const route = await jiti.import<Record<"GET" | "POST" | "DELETE", (request: Request) => Promise<Response>>>(
        join(dir, "app/api/mcp/[transport]/route.ts"),
      );
      const invoke = async (method: keyof typeof route, target: string) =>
        (await route[method](new Request(`http://localhost/api/mcp/${target}`, { method }))).text();

      const [first, second] = await Promise.all([invoke("POST", "mcp"), invoke("POST", "mcp")]);
      expect(first).not.toBe(second);
      const sse = await invoke("GET", "sse");
      expect(sse).toBe("1");
      expect([first, second]).not.toContain(sse);
      const later = await invoke("POST", "mcp?client=2");
      expect([first, second, sse]).not.toContain(later);
      expect(await invoke("POST", "message?sessionId=one")).toBe(sse);
      expect(await invoke("DELETE", "mcp")).toBe(sse);
    } finally {
      await cleanup();
    }
  });

  it("upgrades an existing Knowledge-only config when capabilities are added later", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await runInit({ cwd: dir, silent: true });
      const result = await runInit({ cwd: dir, withCapabilities: true, silent: true });

      expect(result.written).toContain("actions/index.mjs");
      expect(result.patched).toContain("ai-ready.config.mjs (capabilities)");
      const config = await readFile(join(dir, "ai-ready.config.mjs"), "utf8");
      expect(config).toContain('actions: "./actions/index.mjs"');
    } finally {
      await cleanup();
    }
  });

  it("keeps the original JS config and handlers after Next adds tsconfig.json", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await runInit({ cwd: dir, silent: true });
      const oldConfig = join(dir, "ai-ready.config.mjs");
      const source = await readFile(oldConfig, "utf8");
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      for (const route of ["llms-txt", "ai-json/[...path]"]) {
        const folder = join(dir, "app/%5Fai-ready", route);
        await rm(join(folder, "route.ts"));
        await writeFile(join(folder, "route.js"), "// existing handler\n");
      }
      await rm(join(dir, "app/%5Fai-ready/md/route.ts"));

      const update = await runInit({ cwd: dir, silent: true });
      expect(update.written).toEqual(["app/%5Fai-ready/md/route.ts"]);
      expect(await readFile(oldConfig, "utf8")).toBe(source);
      const enabled = await runInit({ cwd: dir, withCapabilities: true, silent: true });
      expect(enabled.patched).toContain("ai-ready.config.mjs (capabilities)");
      expect(await readFile(oldConfig, "utf8")).toContain('actions: "./actions/index.ts"');
      await expect(readFile(join(dir, "ai-ready.config.ts"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await cleanup();
    }
  });

  it("keeps a generated JS action binding after Next adds tsconfig.json", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      await runInit(options);
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      const action = join(dir, "actions/index.mjs");
      const custom = "// user-defined action\n";
      await writeFile(action, custom);
      const repeated = await runInit(options);
      expect(repeated.written).toEqual([]);
      expect(repeated.patched).toEqual([]);
      expect(repeated.skipped).toContain("actions/index.mjs");
      await expect(readFile(join(dir, "actions/index.ts"))).rejects.toMatchObject({ code: "ENOENT" });
      expect(await readFile(action, "utf8")).toBe(custom);

      const route = "app/api/mcp/[transport]/route.ts";
      await rm(join(dir, route));
      expect((await runInit(options)).written).toEqual([route]);
      expect(await readFile(join(dir, route), "utf8")).toContain("../../../../actions/index.mjs");
    } finally {
      await cleanup();
    }
  });

  it("keeps the generated binding when only literal site and content data change", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      await runInit(options);
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      const config = join(dir, "ai-ready.config.mjs");
      const original = await readFile(config, "utf8");
      const renamed = original.replace("My Site", "Example Docs");
      const updated = renamed.replace("https://example.com", "https://docs.example.org")
        .replace("Replace this with a short description for AI search.", "SDK guide")
        .replace(/ {2}content: \[[\s\S]*?\n {2}\],/, '  content: [\n    "docs/**/*.md",\n  ],');
      for (const source of [renamed, updated]) {
        await writeFile(config, source);
        const result = await runInit(options);
        expect(result.written).toEqual([]);
        expect(result.patched).toEqual([]);
        expect(result.skipped).toContain("actions/index.mjs");
        expect(await readFile(config, "utf8")).toBe(source);
        await expect(readFile(join(dir, "actions/index.ts"))).rejects.toMatchObject({ code: "ENOENT" });
      }
    } finally {
      await cleanup();
    }
  });

  it("does not interpret dynamic action bindings or execute project configuration", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      await runInit(options);
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      const config = join(dir, "ai-ready.config.mjs");
      const source = (await readFile(config, "utf8")).replace(
        'actions: "./actions/index.mjs"', 'actions: (() => { throw new Error("never run"); })()',
      );
      await writeFile(config, source);
      const result = await runInit(options);
      expect(result.written).toEqual(["actions/index.ts"]);
      expect(await readFile(config, "utf8")).toBe(source);
    } finally {
      await cleanup();
    }
  });

  it("still generates TypeScript capabilities for a new TS project", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      const result = await runInit({ cwd: dir, withCapabilities: true, silent: true });
      expect(result.written).toContain("actions/index.ts");
      expect(result.written).not.toContain("actions/index.mjs");
      expect(await readFile(join(dir, "ai-ready.config.ts"), "utf8")).toContain('actions: "./actions/index.ts"');
    } finally {
      await cleanup();
    }
  });

  it("does not infer a JS binding from a custom config or an unrelated index.mjs", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      const config = 'export default { actions: "./actions/index.ts" };\n';
      await writeFile(join(dir, "ai-ready.config.mjs"), config);
      await mkdir(join(dir, "actions"));
      await writeFile(join(dir, "actions/index.mjs"), "// unrelated\n");
      const result = await runInit({ cwd: dir, withCapabilities: true, silent: true });
      expect(result.written).toContain("actions/index.ts");
      expect(await readFile(join(dir, "actions/index.mjs"), "utf8")).toBe("// unrelated\n");
      expect(await readFile(join(dir, "ai-ready.config.mjs"), "utf8")).toBe(config);
    } finally {
      await cleanup();
    }
  });

  it.each(["mjs", "ts"])("uses the configured .%s entry to restore both routes when both actions exist", async (ext) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      const tsconfig = join(dir, "tsconfig.json");
      if (ext === "ts") await writeFile(tsconfig, "{}");
      await runInit(options);
      if (ext === "ts") await rm(tsconfig);
      else await writeFile(tsconfig, "{}");
      const config = join(dir, `ai-ready.config.${ext}`);
      const settings = (await readFile(config, "utf8")).replace("My Site", "Example Docs");
      await writeFile(config, settings);
      const js = join(dir, "actions/index.mjs");
      const ts = join(dir, "actions/index.ts");
      await writeFile(js, "// existing JS\n");
      await writeFile(ts, "// existing TS\n");
      const routes = ["app/api/actions/[name]/route.ts", "app/api/mcp/[transport]/route.ts"];
      for (const route of routes) await rm(join(dir, route));
      const result = await runInit(options);
      expect(result.written).toEqual(routes);
      expect(result.patched).toEqual([]);
      for (const route of routes) {
        expect(await readFile(join(dir, route), "utf8")).toContain(`import "../../../../actions/index.${ext}";`);
      }
      expect(await readFile(config, "utf8")).toBe(settings);
      expect(await readFile(js, "utf8")).toBe("// existing JS\n");
      expect(await readFile(ts, "utf8")).toBe("// existing TS\n");
      expect((await runInit(options)).written).toEqual([]);
    } finally {
      await cleanup();
    }
  });

  it.each([
    ["mjs", "mjs"], ["ts", "ts"], ["mjs", "ts"], ["ts", "mjs"],
  ])("restores routes for the only bound action in a .%s config using .%s", async (configExt, ext) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      const marker = join(dir, "tsconfig.json");
      const setHint = (ts: boolean) => ts ? writeFile(marker, "{}") : rm(marker, { force: true });
      await setHint(configExt === "ts");
      await runInit({ cwd: dir, silent: true });
      await setHint(ext === "ts");
      await runInit(options);
      const config = join(dir, `ai-ready.config.${configExt}`);
      const settings = await readFile(config, "utf8");
      expect(settings).toContain(`actions: "./actions/index.${ext}"`);
      const bound = join(dir, `actions/index.${ext}`);
      await writeFile(bound, "// existing action\n");
      await setHint(ext !== "ts");
      const routes = ["app/api/actions/[name]/route.ts", "app/api/mcp/[transport]/route.ts"];
      for (const route of routes) await rm(join(dir, route));
      const result = await runInit(options);
      expect(result.written).toEqual(routes);
      expect(result.patched).toEqual([]);
      for (const route of routes) {
        expect(await readFile(join(dir, route), "utf8")).toContain(`import "../../../../actions/index.${ext}";`);
      }
      expect(await readFile(config, "utf8")).toBe(settings);
      expect(await readFile(bound, "utf8")).toBe("// existing action\n");
      const other = join(dir, ext === "ts" ? "actions/index.mjs" : "actions/index.ts");
      await expect(readFile(other)).rejects.toMatchObject({ code: "ENOENT" });
      expect((await runInit(options)).written).toEqual([]);
    } finally {
      await cleanup();
    }
  });

  it.each([
    ["mjs", "actions/[name]", false], ["ts", "actions/[name]", false],
    ["mjs", "mcp/[transport]", false], ["ts", "mcp/[transport]", false],
    ["mjs", "mcp/[transport]", true], ["ts", "mcp/[transport]", true],
  ] as const)("rejects mismatched .%s binding in %s (legacy %s) before writes", async (ext, route, legacy) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      if (ext === "ts") await writeFile(join(dir, "tsconfig.json"), "{}");
      await runInit(options);
      const other = ext === "ts" ? "mjs" : "ts";
      await writeFile(join(dir, `actions/index.${other}`), "// unrelated entry\n");
      const first = join(dir, "app/%5Fai-ready/llms-txt/route.ts");
      await rm(first);
      const path = join(dir, "app/api", route, "route.ts");
      const correct = await readFile(path, "utf8");
      let wrong = correct.replace(`actions/index.${ext}`, `actions/index.${other}`);
      if (legacy) {
        wrong = wrong.replace(/ {2}\/\/ mcp-handler[\s\S]*? {2}return shared\(request\);/, "  return (await getHandler())(request);");
      }
      await writeFile(path, wrong);
      await expect(runInit(options)).rejects.toMatchObject({
        code: "action_route_mismatch",
        message: expect.stringContaining(`app/api/${route}/route.ts`),
      });
      await expect(readFile(first)).rejects.toMatchObject({ code: "ENOENT" });
      expect(await readFile(path, "utf8")).toBe(wrong);
      await writeFile(path, correct);
      expect((await runInit(options)).written).toEqual(["app/%5Fai-ready/llms-txt/route.ts"]);
    } finally {
      await cleanup();
    }
  });

  it("leaves customized action registration routes for manual review", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      await runInit(options);
      const route = join(dir, "app/api/mcp/[transport]/route.ts");
      const custom = (await readFile(route, "utf8")).replace("actions/index.mjs", "actions/index.ts") + "// custom\n";
      await writeFile(route, custom);
      expect((await runInit(options)).written).toEqual([]);
      expect(await readFile(route, "utf8")).toBe(custom);
    } finally {
      await cleanup();
    }
  });

  it.each([
    ["mjs", "mjs", false], ["ts", "ts", false], ["mjs", "ts", true], ["ts", "mjs", true],
  ] as const)("refuses to replace missing .%s action with .%s hint (other entry %s)", async (ext, hint, other) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const marker = join(dir, "tsconfig.json");
      if (ext === "ts") await writeFile(marker, "{}");
      const options = { cwd: dir, withCapabilities: true, silent: true };
      await runInit(options);
      const bound = join(dir, `actions/index.${ext}`);
      const unrelated = join(dir, ext === "ts" ? "actions/index.mjs" : "actions/index.ts");
      const route = join(dir, "app/api/mcp/[transport]/route.ts");
      const first = join(dir, "app/%5Fai-ready/llms-txt/route.ts");
      await rm(bound);
      await rm(first);
      await rm(route);
      if (hint === "ts") await writeFile(marker, "{}");
      else await rm(marker, { force: true });
      if (other) await writeFile(unrelated, "// unrelated\n");

      await expect(runInit(options)).rejects.toMatchObject({
        code: "missing_action_source",
        message: expect.stringContaining(`actions/index.${ext}`),
        actionItems: [expect.stringContaining("version control or a backup")],
      });
      for (const file of [bound, first, route]) {
        await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
      }
      if (other) expect(await readFile(unrelated, "utf8")).toBe("// unrelated\n");
      else await expect(readFile(unrelated)).rejects.toMatchObject({ code: "ENOENT" });

      await writeFile(bound, "// recovered\n");
      expect((await runInit(options)).written).toHaveLength(2);
      expect(await readFile(route, "utf8")).toContain(`actions/index.${ext}`);
      expect(await readFile(bound, "utf8")).toBe("// recovered\n");
    } finally {
      await cleanup();
    }
  });

  it.each(["directory", "directory-link", "broken-link", "file-link"])(
    "checks the generated action target before restoring routes (%s)",
    async (kind) => {
      const { dir, cleanup } = await makeTempProject();
      try {
        const options = { cwd: dir, withCapabilities: true, silent: true };
        await runInit(options);
        const bound = join(dir, "actions/index.mjs");
        const route = join(dir, "app/api/mcp/[transport]/route.ts");
        await writeFile(join(dir, "tsconfig.json"), "{}");
        await writeFile(join(dir, "actions/index.ts"), "// unrelated\n");
        await rm(bound);
        await rm(route);
        if (kind === "directory") {
          await mkdir(bound);
        } else if (kind === "directory-link") {
          await mkdir(join(dir, "target"));
          await symlink(join(dir, "target"), bound, "junction");
        } else {
          const target = join(dir, "source.mjs");
          if (kind === "file-link") await writeFile(target, "// real source\n");
          await symlink(target, bound, "file");
        }
        if (kind === "file-link") {
          expect((await runInit(options)).written).toEqual(["app/api/mcp/[transport]/route.ts"]);
          expect(await readFile(route, "utf8")).toContain("actions/index.mjs");
          expect(await readFile(bound, "utf8")).toBe("// real source\n");
        } else {
          await expect(runInit(options)).rejects.toMatchObject({ code: "missing_action_source" });
          await expect(readFile(route)).rejects.toMatchObject({ code: "ENOENT" });
        }
      } finally {
        await cleanup();
      }
    },
  );

  it("leaves both existing entries alone when they conflict", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const options = { cwd: dir, withCapabilities: true, silent: true };
      await runInit(options);
      await writeFile(join(dir, "tsconfig.json"), "{}\n");
      const js = join(dir, "actions/index.mjs");
      const ts = join(dir, "actions/index.ts");
      await writeFile(js, "// existing JS\n");
      await writeFile(ts, "// existing TS\n");
      const result = await runInit(options);
      expect(result.written).toEqual([]);
      expect(result.patched).toEqual([]);
      expect(result.skipped).toContain("actions/index.ts");
      expect(await readFile(js, "utf8")).toBe("// existing JS\n");
      expect(await readFile(ts, "utf8")).toBe("// existing TS\n");
    } finally {
      await cleanup();
    }
  });

  it("skips existing files unless --force is set", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await runInit({ cwd: dir, silent: true });
      const second = await runInit({ cwd: dir, silent: true });
      expect(second.written).toHaveLength(0);
      expect(second.skipped.length).toBeGreaterThan(0);

      const forced = await runInit({ cwd: dir, force: true, silent: true });
      expect(forced.written.length).toBeGreaterThan(0);
    } finally {
      await cleanup();
    }
  });

  it("patches existing next.config.mjs with withAiReady()", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(
        join(dir, "next.config.mjs"),
        `/** @type {import('next').NextConfig} */\nconst nextConfig = {\n  reactStrictMode: true,\n};\n\nexport default nextConfig;\n`,
        "utf8",
      );
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.patched).toContain("next.config.mjs");

      const config = await readFile(join(dir, "next.config.mjs"), "utf8");
      expect(config).toContain('import { withAiReady } from "next-ai-ready/config"');
      expect(config).toContain("withAiReady({ agentReadable: true })(");
      expect(config).toContain("reactStrictMode");
    } finally {
      await cleanup();
    }
  });

  it("skips config patch when withAiReady already present", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(
        join(dir, "next.config.mjs"),
        `import { withAiReady } from "@next-ai-ready/next";\nexport default withAiReady()({});\n`,
        "utf8",
      );
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.patched).not.toContain("next.config.mjs");
    } finally {
      await cleanup();
    }
  });

  it("creates next.config.mjs when none exists", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.patched).toContain("next.config.mjs (created)");

      const config = await readFile(join(dir, "next.config.mjs"), "utf8");
      expect(config).toContain("withAiReady");
    } finally {
      await cleanup();
    }
  });

  it("patches next.config.ts with withAiReady()", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(
        join(dir, "next.config.ts"),
        `import type { NextConfig } from "next";\n\nconst config: NextConfig = {\n  reactStrictMode: true,\n};\n\nexport default config;\n`,
        "utf8",
      );
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.patched).toContain("next.config.ts");

      const config = await readFile(join(dir, "next.config.ts"), "utf8");
      expect(config).toContain('import { withAiReady } from "next-ai-ready/config"');
      expect(config).toContain("withAiReady({ agentReadable: true })(");
    } finally {
      await cleanup();
    }
  });

  it.each([
    ["object literal", `export default { reactStrictMode: true };\n`, "const nextAiReadyConfig = { reactStrictMode: true };"],
    ["parenthesized object", `export default ({ reactStrictMode: true });\n`, "const nextAiReadyConfig = ({ reactStrictMode: true });"],
    [
      "defineConfig call",
      `const defineConfig = (value) => value;\nexport default defineConfig({ reactStrictMode: true });\n`,
      "const nextAiReadyConfig = defineConfig({ reactStrictMode: true });",
    ],
  ])("safely patches an inline %s default export", async (_label, source, preservedExpression) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(join(dir, "next.config.mjs"), source, "utf8");
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.patched).toContain("next.config.mjs");

      const config = await readFile(join(dir, "next.config.mjs"), "utf8");
      expect(config).toContain(preservedExpression);
      expect(config).toContain("export default withAiReady({ agentReadable: true })(nextAiReadyConfig);");
    } finally {
      await cleanup();
    }
  });

  it("patches package.json build + typecheck scripts", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await mkdir(join(dir, "node_modules"), { recursive: true }); // fake project
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ scripts: { build: "next build", dev: "next dev" } }, null, 2) + "\n",
        "utf8",
      );
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.patched).toContain("package.json");

      const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
      expect(pkg.scripts.build).toContain("next-ai-ready build");
      expect(pkg.scripts.build).toContain("next build");
      expect(pkg.scripts.typecheck).toBe("tsc --noEmit");
      expect(pkg.scripts.dev).toBe("next dev"); // preserved
    } finally {
      await cleanup();
    }
  });

  it("generates TypeScript actions when tsconfig.json exists", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(join(dir, "tsconfig.json"), `{"compilerOptions":{"strict":true}}\n`, "utf8");
      const result = await runInit({ cwd: dir, silent: true });
      expect(result.written).not.toContain("actions/index.ts");
      expect(result.written).toContain("ai-ready.config.ts");
    } finally {
      await cleanup();
    }
  });

  it.each([
    ["../../packages/meta", ""],
    ["node_modules/next-ai-ready", ""],
    ["./node_modules/next-ai-ready", ""],
    ["node_modules/next-ai-ready", " --silent"],
    ["./node_modules/next-ai-ready", " --silent"],
  ])("recognizes the installed CLI via %s build%s in both hooks and direct builds", async (path, suffix) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      const cwd = join(dir, "examples/ecommerce");
      const meta = join(dir, "packages/meta");
      await mkdir(join(cwd, "node_modules"), { recursive: true });
      await mkdir(join(meta, "dist"), { recursive: true });
      await writeFile(join(meta, "dist/cli.js"), "");
      await symlink(meta, join(cwd, "node_modules/next-ai-ready"), "junction");
      const build = `node ${path}/dist/cli.js build${suffix}`;
      const file = join(cwd, "package.json");
      const raw = JSON.stringify({ scripts: { prebuild: sdk, build: "next build", postbuild: build } });
      await writeFile(file, raw);
      const entries = await readdir(cwd);
      await expect(runInit({ cwd, silent: true, mergePrebuild: true })).rejects.toMatchObject({ code: "PREBUILD_CONFLICT" });
      expect(await readdir(cwd)).toEqual(entries);
      expect(await readFile(file, "utf8")).toBe(raw);

      await writeFile(file, JSON.stringify({ scripts: { build } }));
      await runInit({ cwd, silent: true });
      expect(JSON.parse(await readFile(file, "utf8")).scripts).toEqual({ build, typecheck: "tsc --noEmit" });
      expect((await runInit({ cwd, silent: true })).patched).not.toContain("package.json");
    } finally {
      await cleanup();
    }
  });

  it.each(["", " --silent"])("preserves an unrelated postbuild%s even when its entry has identical bytes", async (suffix) => {
    const { dir, cleanup } = await makeTempProject();
    try {
      for (const path of ["node_modules/next-ai-ready", "other"]) {
        await mkdir(join(dir, path, "dist"), { recursive: true });
        await writeFile(join(dir, path, "dist/cli.js"), "");
      }
      const file = join(dir, "package.json");
      const postbuild = "node other/dist/cli.js build" + suffix;
      await writeFile(file, JSON.stringify({ scripts: { prebuild: sdk, build: "next build", postbuild } }));
      await runInit({ cwd: dir, silent: true, mergePrebuild: true });
      expect(JSON.parse(await readFile(file, "utf8")).scripts).toEqual({
        build: sdk + " && next build", postbuild, typecheck: "tsc --noEmit",
      });
      await writeFile(file, JSON.stringify({ scripts: { build: postbuild } }));
      await runInit({ cwd: dir, silent: true });
      expect(JSON.parse(await readFile(file, "utf8")).scripts.build).toBe(sdk + " && " + postbuild);
    } finally {
      await cleanup();
    }
  });

  it.each([" --help", " --silent --help", " --silent=true", " --silent && echo done", " --other"])(
    "does not treat a non-standalone or unsupported invocation as a direct SDK build: %s",
    async (suffix) => {
      const { dir, cleanup } = await makeTempProject();
      try {
        const cli = "node_modules/next-ai-ready/dist/cli.js";
        await mkdir(join(dir, "node_modules/next-ai-ready/dist"), { recursive: true });
        await writeFile(join(dir, cli), "");
        const file = join(dir, "package.json");
        const build = `node ${cli} build${suffix}`;
        await writeFile(file, JSON.stringify({ scripts: { build } }));
        await runInit({ cwd: dir, silent: true });
        expect(JSON.parse(await readFile(file, "utf8")).scripts.build).toBe(sdk + " && " + build);
      } finally {
        await cleanup();
      }
    },
  );

  it.each(["node ./other/dist/cli.js build", "echo node ./other/dist/cli.js build", "next build # node ./other/dist/cli.js build"])(
    "does not treat a similar script as the installed CLI: %s",
    async (build) => {
      const { dir, cleanup } = await makeTempProject();
      try {
        await mkdir(join(dir, "other/dist"), { recursive: true });
        await writeFile(join(dir, "other/dist/cli.js"), "");
        const file = join(dir, "package.json");
        await writeFile(file, JSON.stringify({ scripts: { build } }));
        await runInit({ cwd: dir, silent: true });
        expect(JSON.parse(await readFile(file, "utf8")).scripts.build).toBe("next-ai-ready build && " + build);
      } finally {
        await cleanup();
      }
    },
  );

  it("does not double-patch package.json build script", async () => {
    const { dir, cleanup } = await makeTempProject();
    try {
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ scripts: { build: "next-ai-ready build && next build" } }, null, 2) + "\n",
        "utf8",
      );
      await runInit({ cwd: dir, silent: true });
      // Should still patch for typecheck, but build is unchanged
      const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
      expect(pkg.scripts.build).toBe("next-ai-ready build && next build");
    } finally {
      await cleanup();
    }
  });
});
