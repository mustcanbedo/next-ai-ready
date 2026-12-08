import { describe, expect, it } from "vitest";
import { withAiReady } from "../src/with-ai-ready.js";

describe("withAiReady()", () => {
  it("adds rewrites and file tracing by default", () => {
    const config = withAiReady()({} as Record<string, unknown>);
    expect(typeof config.rewrites).toBe("function");
    expect(config.outputFileTracingIncludes).toBeDefined();
  });

  it("rewrites returns our AI routes when user has no prior rewrites", async () => {
    const config = withAiReady()({} as Record<string, unknown>);
    const rewrites = await (config.rewrites as () => Promise<unknown>)();
    expect(Array.isArray(rewrites)).toBe(true);
    const sources = (rewrites as Array<{ source: string }>).map((r) => r.source);
    expect(sources).toContain("/llms.txt");
    expect(sources).toContain("/.md");
    expect(sources).toContain("/index.md");
    expect(sources).toContain("/openapi.json");
    expect(sources).toContain("/tools.json");
    expect(sources).toContain("/api/openapi.json");
    expect(sources).toContain("/api/tools.json");
  });

  it("merges with flat-array user rewrites", async () => {
    const userRewrites = [{ source: "/old", destination: "/new" }];
    const config = withAiReady()({
      rewrites: async () => userRewrites,
    });
    const result = await (config.rewrites as () => Promise<unknown>)();
    expect(Array.isArray(result)).toBe(true);
    const arr = result as Array<{ source: string }>;
    expect(arr[0].source).toBe("/old");
    expect(arr.some((r) => r.source === "/llms.txt")).toBe(true);
  });

  it("merges with object-form user rewrites (beforeFiles/afterFiles/fallback)", async () => {
    const config = withAiReady()({
      rewrites: async () => ({
        beforeFiles: [{ source: "/pre", destination: "/pre-dest" }],
        afterFiles: [{ source: "/post", destination: "/post-dest" }],
        fallback: [{ source: "/fb", destination: "/fb-dest" }],
      }),
    });
    const result = await (config.rewrites as () => Promise<unknown>)();
    expect(Array.isArray(result)).toBe(false);
    const obj = result as {
      beforeFiles: Array<{ source: string }>;
      afterFiles: Array<{ source: string }>;
      fallback: Array<{ source: string }>;
    };
    // Our rewrites go into beforeFiles
    expect(obj.beforeFiles.some((r) => r.source === "/llms.txt")).toBe(true);
    expect(obj.beforeFiles.some((r) => r.source === "/pre")).toBe(true);
    // User's afterFiles/fallback preserved
    expect(obj.afterFiles[0].source).toBe("/post");
    expect(obj.fallback[0].source).toBe("/fb");
  });

  it("skips rewrites when opts.rewrites = false", () => {
    const config = withAiReady({ rewrites: false })({} as Record<string, unknown>);
    expect(config.rewrites).toBeUndefined();
  });

  it("skips file tracing when opts.fileTracing = false", () => {
    const config = withAiReady({ fileTracing: false })({} as Record<string, unknown>);
    expect(config.outputFileTracingIncludes).toBeUndefined();
  });

  it("adds Accept and agent UA Markdown negotiation when enabled", async () => {
    const config = withAiReady({ agentReadable: true })({} as Record<string, unknown>);
    const rewrites = await (config.rewrites as () => Promise<unknown>)();
    expect(Array.isArray(rewrites)).toBe(false);

    const { beforeFiles } = rewrites as {
      beforeFiles: Array<{ source: string; has?: Array<{ key: string; value: string }> }>;
    };
    expect(beforeFiles.filter((route) => route.source === "/")).toHaveLength(4);
    const nested = beforeFiles.filter((route) => route.source !== "/");
    expect(nested[0]?.has?.[0]).toMatchObject({
      key: "accept",
      value: ".*text/markdown.*",
    });
    expect(nested[1]?.has?.[0]?.key).toBe("user-agent");
    expect(nested[1]?.has?.[0]?.value).toContain("OAI-SearchBot");

    const headers = await (config.headers as () => Promise<unknown>)();
    expect(headers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          headers: [{ key: "Vary", value: "Accept, User-Agent" }],
        }),
      ]),
    );
  });

  it("supports Accept-only negotiation and merges user headers", async () => {
    const config = withAiReady({ agentReadable: { accept: true } })({
      headers: async () => [
        { source: "/legacy", headers: [{ key: "X-Legacy", value: "1" }] },
      ],
    });
    const headers = await (config.headers as () => Promise<Array<{ source: string }>>)();
    expect(headers[0].source).toBe("/legacy");
    expect(headers[1]).toEqual({
      source: "/",
      headers: [{ key: "Vary", value: "Accept" }, { key: "Cache-Control", value: "private, no-store" }],
    });
    expect(headers[2]).toMatchObject({
      headers: [{ key: "Vary", value: "Accept" }],
    });
  });

  it("uses a dedicated homepage candidate and respects explicit representation weights", async () => {
    const config = withAiReady({ agentReadable: true })({});
    const rewrites = await config.rewrites!();
    if (Array.isArray(rewrites)) throw new Error("Expected negotiated beforeFiles rewrites");
    const roots = rewrites.beforeFiles!.filter((route) => route.source === "/");
    expect(roots).toHaveLength(4);
    expect(roots.every(({ destination }) => destination === "/_ai-ready/md")).toBe(true);
    expect(rewrites.afterFiles).toContainEqual({ source: "/.md", destination: "/_ai-ready/md" });
    expect(rewrites.afterFiles).toContainEqual({ source: "/index.md", destination: "/_ai-ready/md/index" });
    const selectMarkdown = (accept: string, userAgent = "Browser") => {
      const headers: Record<string, string> = { accept, "user-agent": userAgent };
      const matches = ({ key, value }: { key: string; value: string }) => {
        expect(value.length).toBeLessThanOrEqual(4096);
        return new RegExp(`^${value}$`).test(headers[key] ?? "");
      };
      return roots.some((route) => route.has?.every(matches) && !route.missing?.some(matches));
    };

    expect(selectMarkdown("text/markdown")).toBe(true);
    expect(selectMarkdown("text/markdown;q=0.000", "GPTBot")).toBe(false);
    expect(selectMarkdown("text/html;q=1, text/markdown;q=0.8")).toBe(false);
    expect(selectMarkdown("text/html;q=0.801, text/markdown;q=0.8")).toBe(false);
    expect(selectMarkdown("text/html;q=0.9, TEXT/MARKDOWN")).toBe(true);
    expect(selectMarkdown("text/html;q=0.9, TEXT/MARKDOWN;q=0.901")).toBe(false);
    expect(selectMarkdown("text/markdown;q=0.539, text/html;q=0.540")).toBe(false);
    expect(selectMarkdown('text/html;q=0, text/markdown;charset="utf-8";q=0.4')).toBe(true);
    expect(selectMarkdown("text/markdownish")).toBe(false);
    expect(selectMarkdown("*/*")).toBe(false);
    expect(selectMarkdown("*/*", "GPTBot")).toBe(true);
    expect(selectMarkdown("text/html", "GPTBot")).toBe(false);
  });

  it("keeps project-owned explicit homepage and index Markdown rewrites in their existing phases", async () => {
    const homepage = { source: "/.md", destination: "/custom-home" };
    const index = { source: "/index.md", destination: "/custom-index" };
    const config = withAiReady({ agentReadable: true })({
      rewrites: async () => ({ afterFiles: [index], fallback: [homepage] }),
    });
    const rewrites = await config.rewrites();
    expect(rewrites.afterFiles).toEqual([index]);
    expect(rewrites.fallback).toEqual([homepage]);
    expect(rewrites.beforeFiles?.some((route) => route.source === "/.md" || route.source === "/index.md")).toBe(false);
  });

  it("does not add negotiation headers when rewrites are disabled", () => {
    const config = withAiReady({ rewrites: false, agentReadable: true })({});
    expect(config.rewrites).toBeUndefined();
    expect(config.headers).toBeUndefined();
  });

  it("accepts framework config types with broader rewrite and experimental fields", () => {
    type NextLikeConfig = {
      experimental?: { reactCompiler?: boolean };
      rewrites?: () => Promise<Array<{
        source: string;
        destination: string;
        has?: Array<{ type: string; key: string; value?: string }>;
      }>>;
    };
    const userConfig: NextLikeConfig = { experimental: { reactCompiler: true } };
    const config = withAiReady()(userConfig);

    expect(config.experimental?.reactCompiler).toBe(true);
    expect(typeof config.rewrites).toBe("function");
  });
});
