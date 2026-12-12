import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile, mkdir, rm } from "node:fs/promises";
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
