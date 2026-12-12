import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineAction, defineActions, clearRegistry } from "@next-ai-ready/actions";
import type { SemanticGraph } from "@next-ai-ready/core";
import { toMcpPageToolDefinitions, toMcpToolDefinitions, type McpToolResult } from "../src/tools.js";
import { toMcpResourceDefinitions, readMcpResource } from "../src/resources.js";
import { registerAiReady, type McpServerLike, type RegisterOptions } from "../src/server.js";

beforeEach(() => clearRegistry());

function seedActions() {
  defineActions([
    defineAction({
      name: "search",
      description: "Search the catalogue.",
      whenToUse: "When the user looks for a product.",
      whenNotToUse: "For order status.",
      public: true,
      input: z.object({ query: z.string().min(1) }),
      output: z.object({ items: z.array(z.string()) }),
      handler: async ({ query }) => ({ items: [query] }),
    }),
    defineAction({
      name: "secret",
      description: "Internal only.",
      whenToUse: "Never.",
      public: false,
      input: z.object({}),
      handler: async () => ({}),
    }),
  ]);
}

function captureModernTools(options?: RegisterOptions) {
  type Registration = Parameters<NonNullable<McpServerLike["registerTool"]>>;
  const tools = new Map<string, { config: Registration[1]; execute: Registration[2] }>();
  registerAiReady({
    tool: () => { throw new Error("Expected modern MCP registration"); },
    registerTool: (name, config, execute) => tools.set(name, { config, execute }),
  }, options);
  return tools;
}

const GRAPH: SemanticGraph = {
  site: { name: "Acme", baseUrl: "https://acme.com" },
  generatedAt: "2026-01-01T00:00:00.000Z",
  routes: { "/": "n_home", "/docs/install": "n_install" },
  nodes: {
    n_home: {
      id: "n_home",
      route: "/",
      kind: "page",
      title: "Home",
      summary: "Welcome.",
      body: "# Home\n\nWelcome.",
      citeUrl: "https://acme.com",
      source: { file: "app/page.mdx" },
    },
    n_install: {
      id: "n_install",
      route: "/docs/install",
      kind: "page",
      title: "Install",
      summary: "How to install.",
      body: "# Install\n\nRun npm i.",
      citeUrl: "https://acme.com/docs/install",
      source: { file: "content/install.mdx" },
    },
  },
};

describe("toMcpToolDefinitions()", () => {
  it("exposes only public actions with folded descriptions + schemas", () => {
    seedActions();
    const tools = toMcpToolDefinitions();
    expect(tools.map((t) => t.name)).toEqual(["search"]);
    const t = tools[0];
    expect(t.description).toContain("Search the catalogue.");
    expect(t.description).toContain("Use when:");
    expect(t.description).toContain("Do not use when:");
    expect(t.inputSchema).toMatchObject({ type: "object", properties: { query: { type: "string" } } });
    expect(Object.keys(t.inputShape)).toContain("query");
  });

  it("executor delegates to invokeAction (success + validation error envelopes)", async () => {
    seedActions();
    const [search] = toMcpToolDefinitions();

    const ok = await search.execute({ query: "shoes" });
    expect(ok.isError).toBeUndefined();
    expect(JSON.parse(ok.content[0].text)).toEqual({ items: ["shoes"] });

    const bad = await search.execute({ query: "" });
    expect(bad.isError).toBe(true);
    expect(JSON.parse(bad.content[0].text).error).toBe("invalid_input");
  });
});

describe("resources", () => {
  it("lists pages as sorted airead:// resources", () => {
    const res = toMcpResourceDefinitions(GRAPH);
    // Sorted by route: "/" precedes "/docs/install".
    expect(res.map((r) => r.uri)).toEqual(["airead://page/index", "airead://page/docs/install"]);
    expect(res[0].name).toBe("Home");
    expect(res[0].read().text).toContain("# Home");
  });

  it("reads a resource back by URI, mapping /index → /", () => {
    expect(readMcpResource(GRAPH, "airead://page/index")?.text).toContain("title: Home");
    expect(readMcpResource(GRAPH, "airead://page/docs/install")?.text).toContain("Install");
    expect(readMcpResource(GRAPH, "airead://page/missing")).toBeNull();
    expect(readMcpResource(GRAPH, "http://other")).toBeNull();
  });
});

describe("page discovery tools", () => {
  it("lists pages deterministically with bounded cursor pagination", async () => {
    const [list] = toMcpPageToolDefinitions(GRAPH);
    const first = JSON.parse((await list.execute({ limit: 1 })).content[0].text);
    expect(first).toMatchObject({
      pages: [{ route: "/", uri: "airead://page/index", title: "Home", url: "https://acme.com/" }],
      nextCursor: "/",
      total: 2,
    });

    const second = JSON.parse((await list.execute({ cursor: first.nextCursor, limit: 1 })).content[0].text);
    expect(second.pages.map((page: { route: string }) => page.route)).toEqual(["/docs/install"]);
    expect(second.nextCursor).toBeNull();
    expect((await list.execute({ limit: 51 })).isError).toBe(true);
    expect((await list.execute({ cursor: "/../secret" })).isError).toBe(true);
  });

  it("gets full page Markdown and rejects unknown or unsafe routes", async () => {
    const [, get] = toMcpPageToolDefinitions(GRAPH);
    const result = JSON.parse((await get.execute({ route: "/docs/install" })).content[0].text);
    expect(result).toMatchObject({ route: "/docs/install", title: "Install" });
    expect(result.markdown).toContain("Run npm i.");
    expect((await get.execute({ route: "/missing" })).isError).toBe(true);
    expect((await get.execute({ route: "/docs/%2e%2e/secret" })).isError).toBe(true);
  });

  it("searches locally with deterministic scoring, normalization, and result caps", async () => {
    const [, , search] = toMcpPageToolDefinitions(GRAPH);
    const first = await search.execute({ query: "ＩＮＳＴＡＬＬ", limit: 1 });
    const second = await search.execute({ query: "ＩＮＳＴＡＬＬ", limit: 1 });
    expect(first).toEqual(second);
    const result = JSON.parse(first.content[0].text);
    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({ route: "/docs/install", title: "Install" });
    expect(result.results[0].score).toBeGreaterThan(0);
    const inflected = JSON.parse((await search.execute({ query: "installation" })).content[0].text);
    expect(inflected.results[0]).toMatchObject({ route: "/docs/install", title: "Install" });
    expect((await search.execute({ query: "---" })).isError).toBe(true);
    expect((await search.execute({ query: "x", limit: 21 })).isError).toBe(true);
    expect((await search.execute({ query: "x".repeat(201) })).isError).toBe(true);
  });

  it("filters search results by locale", async () => {
    const graph: SemanticGraph = {
      ...GRAPH,
      routes: { "/en/docs/install": "n_en", "/zh/docs/install": "n_zh" },
      nodes: {
        n_en: {
          id: "n_en",
          route: "/en/docs/install",
          kind: "page",
          title: "Install",
          summary: "Install the package.",
          locale: "en",
          source: { file: "content/en/install.mdx" },
        },
        n_zh: {
          id: "n_zh",
          route: "/zh/docs/install",
          kind: "page",
          title: "安装 Install",
          summary: "安装软件包。",
          locale: "zh",
          source: { file: "content/zh/install.mdx" },
        },
      },
    };

    const [, , search] = toMcpPageToolDefinitions(graph);
    const result = JSON.parse((await search.execute({ query: "install", locale: "zh" })).content[0].text);
    expect(result.results.map((page: { route: string }) => page.route)).toEqual(["/zh/docs/install"]);
    expect((await search.execute({ query: "install", locale: "" })).isError).toBe(true);
  });

  it("matches natural Chinese queries with deterministic CJK bigrams", async () => {
    const graph: SemanticGraph = {
      ...GRAPH,
      site: { name: "next-ai-ready", baseUrl: "https://acme.com" },
      routes: { "/zh": "n_home", "/zh/docs/install": "n_install", "/zh/docs/config": "n_config" },
      nodes: {
        n_home: {
          id: "n_home",
          route: "/zh",
          kind: "page",
          title: "next-ai-ready",
          summary: "让 Next.js 网站可被 AI 读取。",
          locale: "zh",
          source: { file: "content/zh/index.mdx" },
        },
        n_install: {
          id: "n_install",
          route: "/zh/docs/install",
          kind: "page",
          title: "安装",
          summary: "安装 next-ai-ready 并初始化配置。",
          locale: "zh",
          source: { file: "content/zh/install.mdx" },
        },
        n_config: {
          id: "n_config",
          route: "/zh/docs/config",
          kind: "page",
          title: "配置",
          summary: "配置内容目录和站点选项。",
          locale: "zh",
          source: { file: "content/zh/config.mdx" },
        },
      },
    };

    const [, , search] = toMcpPageToolDefinitions(graph);
    const install = JSON.parse((await search.execute({ query: "怎么安装 next-ai-ready", locale: "zh" })).content[0].text);
    const config = JSON.parse((await search.execute({ query: "内容目录和站点选项怎么配置", locale: "zh" })).content[0].text);
    const mixedScript = JSON.parse((await search.execute({ query: "AI可读 安装", locale: "zh" })).content[0].text);
    const brand = JSON.parse((await search.execute({ query: "next-ai-ready", locale: "zh" })).content[0].text);
    expect(install.results[0].route).toBe("/zh/docs/install");
    expect(config.results[0].route).toBe("/zh/docs/config");
    expect(mixedScript.results[0].route).toBe("/zh/docs/install");
    expect(brand.results[0].route).toBe("/zh");
  });

  it("keeps only top-k search results while reporting every match", async () => {
    const graph: SemanticGraph = {
      ...GRAPH,
      routes: {},
      nodes: {},
    };
    for (let index = 0; index < 25; index += 1) {
      const route = `/guide/${String(index).padStart(2, "0")}`;
      const id = `n_${index}`;
      graph.routes[route] = id;
      graph.nodes[id] = {
        id,
        route,
        kind: "page",
        title: `Guide ${index}`,
        summary: "Shared discovery term",
        source: { file: `guide/${index}.md` },
      };
    }

    const [, , search] = toMcpPageToolDefinitions(graph);
    const result = JSON.parse((await search.execute({ query: "discovery", limit: 20 })).content[0].text);
    expect(result.results).toHaveLength(20);
    expect(result.totalMatches).toBe(25);
    expect(result.results.map((page: { route: string }) => page.route)).toEqual(
      Array.from({ length: 20 }, (_, index) => `/guide/${String(index).padStart(2, "0")}`),
    );
  });

  it("adapts an injected search provider without reimplementing ranking", async () => {
    const [, , search] = toMcpPageToolDefinitions(GRAPH, {
      search: async ({ query }) => ({
        query,
        totalMatches: 1,
        results: [{ route: "/docs/install", title: "Provider result", score: 42 }],
      }),
    });
    const result = JSON.parse((await search.execute({ query: "custom" })).content[0].text);
    expect(result).toMatchObject({
      totalMatches: 1,
      results: [{ route: "/docs/install", uri: "airead://page/docs/install", score: 42 }],
    });
  });
});

describe("registerAiReady()", () => {
  it("publishes explicit MCP hints and sends the validated object beside the text payload", async () => {
    const output = z.strictObject({ items: z.array(z.string()) });
    defineActions([defineAction({
      name: "find_items",
      description: "Find public items.",
      public: true,
      mcp: { readOnlyHint: true, structuredOutput: true },
      input: z.strictObject({ query: z.string().min(1) }),
      output,
      handler: ({ query }) => ({ items: [query] }),
    })]);
    const tool = captureModernTools().get("find_items")!;
    expect(tool.config.annotations).toEqual({ readOnlyHint: true });
    expect(tool.config.outputSchema).toBe(output);
    const result = await tool.execute({ query: "shoes" });
    expect(result.structuredContent).toEqual({ items: ["shoes"] });
    expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
    const invalidInput = await tool.execute({ query: "" });
    expect(invalidInput.isError).toBe(true);
    expect(invalidInput).not.toHaveProperty("structuredContent");
  });

  it("keeps old object-output actions textual and treats explicit false as an independent hint", async () => {
    const input = z.object({});
    const output = z.strictObject({ items: z.array(z.string()) });
    defineActions([
      defineAction<{}, unknown>({
        name: "existing_action",
        description: "Existing discovery-only contract.",
        public: true, input, output,
        handler: () => ({ legacy: true }),
      }),
      defineAction({
        name: "write_action",
        description: "Change one public item.",
        public: true, input, output,
        mcp: { readOnlyHint: false, structuredOutput: false },
        handler: () => ({ items: [] }),
      }),
    ]);
    const tools = captureModernTools();
    const existing = tools.get("existing_action")!;
    expect(existing.config).not.toHaveProperty("annotations");
    expect(existing.config).not.toHaveProperty("outputSchema");
    const result = await existing.execute({});
    expect(JSON.parse(result.content[0].text)).toEqual({ legacy: true });
    expect(result).not.toHaveProperty("structuredContent");
    expect(tools.get("write_action")!.config.annotations).toEqual({ readOnlyHint: false });
    expect(tools.get("write_action")!.config).not.toHaveProperty("outputSchema");
  });

  it.each([
    { name: "scalar", output: z.string(), data: "current text", text: "current text" },
    { name: "array", output: z.array(z.string()), data: ["item"], text: '[\n  "item"\n]' },
    { name: "record", output: z.record(z.string(), z.string()), data: { key: "item" }, text: '{\n  "key": "item"\n}' },
    {
      name: "non-json-object",
      output: z.object({ day: z.date() }),
      data: { day: new Date("2026-01-01T00:00:00.000Z") },
      text: '{\n  "day": "2026-01-01T00:00:00.000Z"\n}',
    },
  ])("keeps the text-only contract for unsupported $name output", async ({ output, data, text }) => {
    defineActions([defineAction<{}, unknown>({
      name: "unsupported_output",
      description: "Preserve an existing response type.",
      public: true,
      mcp: { structuredOutput: true },
      input: z.object({}),
      output,
      handler: () => data,
    })]);
    const tool = captureModernTools().get("unsupported_output")!;
    expect(tool.config).not.toHaveProperty("outputSchema");
    expect(await tool.execute({})).toEqual({ content: [{ type: "text", text }] });
  });

  it.each([
    { scenario: "field type mismatch", value: { name: 27 } },
    { scenario: "a key that the schema would strip", value: { name: "visible", internal: "private fixture" } },
    { scenario: "a nonserializable value", value: { name: 27n } },
    { scenario: "a string containing object JSON", value: '{"name":"private fixture"}' },
  ])("returns a fixed tool error for $scenario in opted-in output", async ({ value }) => {
    defineActions([defineAction<{}, unknown>({
      name: "bad_result",
      description: "Produces a mismatched fixture result.",
      public: true,
      mcp: { structuredOutput: true },
      input: z.object({}),
      output: z.object({ name: z.string() }),
      handler: () => value,
    })]);
    const tool = captureModernTools().get("bad_result")!;
    expect(tool.config).not.toHaveProperty("annotations");
    expect(tool.config).toHaveProperty("outputSchema");
    const result = await tool.execute({});
    expect(result.isError).toBe(true);
    expect(result).not.toHaveProperty("structuredContent");
    expect(JSON.parse(result.content[0].text)).toEqual({
      error: "invalid_output", message: "Tool output failed validation.",
    });
  });

  it("retains the original text output on legacy MCP servers after opt-in", async () => {
    defineActions([defineAction<{}, unknown>({
      name: "legacy_result",
      description: "Preserves the old output contract with legacy registration.",
      public: true,
      mcp: { readOnlyHint: true, structuredOutput: true },
      input: z.object({}),
      output: z.strictObject({ items: z.array(z.string()) }),
      handler: () => ({ legacy: true }),
    })]);
    const results: Array<Promise<McpToolResult>> = [];
    registerAiReady({ tool: (_name, _description, _schema, run) => results.push(run({})) });
    expect(await results[0]).toEqual({ content: [{ type: "text", text: '{\n  "legacy": true\n}' }] });
  });

  it("marks built-in graph reads and leaves a custom search provider unclassified", () => {
    const builtin = captureModernTools({ graph: GRAPH });
    for (const name of ["list_pages", "get_page", "search_pages"]) {
      expect(builtin.get(name)!.config.annotations).toEqual({ readOnlyHint: true });
    }
    const custom = captureModernTools({
      graph: GRAPH,
      searchProvider: { search: ({ query }) => ({ query, results: [], totalMatches: 0 }) },
    });
    expect(custom.get("search_pages")!.config).not.toHaveProperty("annotations");
  });

  it("uses the original object schema when modern registration is available", () => {
    const schema = z.strictObject({ genre: z.string() });
    defineActions([defineAction({
      name: "search_books",
      description: "Search the library.",
      public: true,
      input: schema,
      handler: async ({ genre }) => ({ genre }),
    })]);
    const registrations: Array<{ name: string; inputSchema: unknown }> = [];
    const server: McpServerLike = {
      tool: () => { throw new Error("Modern registration should take precedence"); },
      registerTool: (name, { inputSchema }) => registrations.push({ name, inputSchema }),
    };

    expect(registerAiReady(server)).toEqual({ tools: 1, resources: 0 });
    expect(registrations[0].name).toBe("search_books");
    expect(registrations[0].inputSchema).toBe(schema);
  });

  it("keeps passing raw shapes and working callbacks to legacy servers", async () => {
    seedActions();
    const handlers: Array<Parameters<McpServerLike["tool"]>[3]> = [];
    const shapes: Record<string, unknown>[] = [];
    const server: McpServerLike = {
      tool: (_name, _description, shape, handler) => {
        handlers.push(handler);
        shapes.push(shape);
      },
    };

    expect(registerAiReady(server)).toEqual({ tools: 1, resources: 0 });
    expect(shapes[0]).toEqual({ query: expect.any(z.ZodString) });
    const result = await handlers[0]({ query: "shoes" });
    expect(JSON.parse(result.content[0].text)).toEqual({ items: ["shoes"] });
  });

  it("uses the supplied raw shape for custom SchemaLike inputs", async () => {
    const shape = { genre: z.string() };
    const object = z.object(shape);
    const schema = { shape, parse: object.parse, safeParse: object.safeParse };
    defineActions([defineAction({
      name: "search_custom",
      description: "Search the library using a custom schema.",
      public: true,
      input: schema,
      handler: async ({ genre }) => ({ genre }),
    })]);
    const results: Array<Promise<McpToolResult>> = [];
    const server: McpServerLike = {
      tool: () => { throw new Error("Modern registration should take precedence"); },
      registerTool: (_name, { inputSchema }, handler) => {
        expect(inputSchema).toBe(shape);
        results.push(handler({ genre: "science" }));
      },
    };

    expect(registerAiReady(server)).toEqual({ tools: 1, resources: 0 });
    expect(JSON.parse((await results[0]).content[0].text)).toEqual({ genre: "science" });
  });

  it("registers public tools and graph resources onto a server-like object", () => {
    seedActions();
    const toolCalls: string[] = [];
    const resourceCalls: string[] = [];
    const server: McpServerLike = {
      tool: (name) => {
        toolCalls.push(name);
      },
      resource: (name) => {
        resourceCalls.push(name);
      },
    };

    const counts = registerAiReady(server, { graph: GRAPH });
    expect(counts.tools).toBe(4);
    expect(counts.resources).toBe(2);
    expect(toolCalls).toEqual(["search", "list_pages", "get_page", "search_pages"]);
    expect(resourceCalls).toEqual(["Home", "Install"]);
  });

  it("respects includeTool filter and skips resources without graph", () => {
    seedActions();
    const server: McpServerLike = { tool: () => {} };
    const counts = registerAiReady(server, { includeTool: () => false });
    expect(counts.tools).toBe(0);
    expect(counts.resources).toBe(0);
  });

  it("keeps a user action when its name collides with a page discovery tool", () => {
    defineAction({
      name: "list_pages",
      description: "A user-defined page list.",
      public: true,
      input: z.object({}),
      handler: async () => ({ source: "user" }),
    });
    const toolCalls: string[] = [];
    const server: McpServerLike = { tool: (name) => toolCalls.push(name), resource: () => {} };

    const counts = registerAiReady(server, { graph: GRAPH });
    expect(toolCalls.filter((name) => name === "list_pages")).toHaveLength(1);
    expect(counts.tools).toBe(3);
  });
});
