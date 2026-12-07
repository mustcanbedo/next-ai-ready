import type { SchemaLike, SemanticGraph } from "@next-ai-ready/core";
import type { PageSearchProvider } from "@next-ai-ready/semantic/search";
import { toMcpPageToolDefinitions, toMcpToolDefinitions, type McpToolResult } from "./tools.js";
import { toMcpResourceDefinitions } from "./resources.js";

/**
 * The subset of `@modelcontextprotocol/sdk`'s `McpServer` we depend on.
 *
 * Declared structurally so this package neither hard-depends on a specific
 * SDK version nor needs the SDK installed to build/test. The real binding
 * happens in `@next-ai-ready/next` (HTTP, via `mcp-handler`) or in the CLI
 * (stdio), both of which pass a concrete `McpServer` instance.
 */
export interface McpServerLike {
  tool(
    name: string,
    description: string,
    /** Raw Zod shape expected by the legacy SDK registration API. */
    paramsSchema: Record<string, unknown>,
    handler: (args: unknown) => Promise<McpToolResult>,
  ): void;
  registerTool?(
    name: string,
    config: {
      description: string;
      inputSchema: SchemaLike | Record<string, unknown>;
      outputSchema?: SchemaLike;
      annotations?: { readOnlyHint: boolean };
    },
    handler: (args: unknown) => Promise<McpToolResult>,
  ): void;
  resource?: (
    name: string,
    uri: string,
    handler: () => { contents: Array<{ uri: string; mimeType: string; text: string }> },
  ) => void;
}

export interface RegisterOptions {
  /** Also register graph pages as MCP resources. Requires `graph`. */
  graph?: SemanticGraph;
  /** Override graph-backed page ranking for both custom runtime indexes and tests. */
  searchProvider?: PageSearchProvider;
  /** Filter which tools get registered (by action name). Default: all public. */
  includeTool?: (name: string) => boolean;
}

/**
 * Register all public actions (and optionally graph pages) onto an MCP server.
 *
 * Returns the count of registered tools/resources so callers can log or test.
 * The action registry must already be populated (the user's `actions/index.ts`
 * imported) before calling this.
 */
export function registerAiReady(server: McpServerLike, opts: RegisterOptions = {}): { tools: number; resources: number } {
  let tools = 0;
  const definitions = [
    ...toMcpToolDefinitions(),
    ...(opts.graph ? toMcpPageToolDefinitions(opts.graph, opts.searchProvider) : []),
  ];
  const registeredNames = new Set<string>();
  for (const def of definitions) {
    if (opts.includeTool && !opts.includeTool(def.name)) continue;
    // Public user actions keep their established names. A colliding built-in
    // page helper is skipped instead of preventing the MCP server from starting.
    if (registeredNames.has(def.name)) continue;
    if (typeof server.registerTool === "function") {
      const { readOnlyHint, outputZodSchema } = def;
      // Reconstructing an object from its shape would lose its unknown-key policy.
      server.registerTool(def.name, {
        description: def.description,
        inputSchema: def.inputZodSchema ?? def.inputShape,
        ...(outputZodSchema ? { outputSchema: outputZodSchema } : {}),
        ...(readOnlyHint === undefined ? {} : { annotations: { readOnlyHint } }),
      }, (args) => def.execute(args, undefined, { structuredOutput: true }));
    } else {
      server.tool(def.name, def.description, def.inputShape, (args) => def.execute(args));
    }
    registeredNames.add(def.name);
    tools += 1;
  }

  let resources = 0;
  if (opts.graph && typeof server.resource === "function") {
    for (const res of toMcpResourceDefinitions(opts.graph)) {
      server.resource(res.name, res.uri, () => ({ contents: [res.read()] }));
      resources += 1;
    }
  }

  return { tools, resources };
}
