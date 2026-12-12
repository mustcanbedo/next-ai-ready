import { isDeepStrictEqual } from "node:util";
import { invokeAction, isZodSchema, listActions, schemaToJsonSchema } from "@next-ai-ready/actions";
import type { SchemaLike, SemanticGraph, SemanticNode } from "@next-ai-ready/core";
import { renderPageMarkdown } from "@next-ai-ready/llms";
import {
  createGraphSearchProvider,
  isSearchablePageQuery,
  type PageSearchProvider,
} from "@next-ai-ready/semantic/search";
import { z } from "zod";
import { mcpPageUri, safeMcpPageRoute } from "./resources.js";

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 50;
const DEFAULT_SEARCH_LIMIT = 5;
const MAX_SEARCH_LIMIT = 20;
const MAX_QUERY_LENGTH = 200;
const MAX_TITLE_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 500;

const listPagesInput = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.number().int().min(1).max(MAX_LIST_LIMIT).optional(),
}).strict();

const getPageInput = z.object({
  route: z.string().min(1).max(512),
}).strict();

const searchPagesInput = z.object({
  query: z.string().min(1).max(MAX_QUERY_LENGTH),
  locale: z.string().min(1).max(64).optional(),
  limit: z.number().int().min(1).max(MAX_SEARCH_LIMIT).optional(),
}).strict();

/** MCP tool call result, in the SDK's `content` envelope. */
export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

/**
 * A transport-agnostic description of one MCP tool, derived from a public
 * action. Keep JSON Schema for discovery and both forms of the Zod input
 * for modern and legacy MCP servers.
 */
export interface McpToolDefinition {
  name: string;
  /** Description with `whenToUse` / `whenNotToUse` folded in for tool selection. */
  description: string;
  /** JSON Schema 2020-12 of the input. */
  inputSchema: Record<string, unknown>;
  /** Raw Zod shape for the legacy `tool()` registration API. */
  inputShape: Record<string, unknown>;
  /** Original Zod object for `registerTool()`, including its unknown-key policy. */
  inputZodSchema?: SchemaLike;
  /** Optional author-declared hint for modern MCP clients. */
  readOnlyHint?: boolean;
  /** Explicitly enabled object output contract for modern MCP registration. */
  outputZodSchema?: SchemaLike;
  /** Execute the tool — delegates to `invokeAction` so all security rules apply. */
  execute(args: unknown, request?: Request, options?: { structuredOutput?: boolean }): Promise<McpToolResult>;
}

/**
 * Build MCP tool definitions from the current action registry.
 *
 * Only `public: true` actions are exposed (ADR-010). The executor reuses
 * `invokeAction`, so the same validation + auth + error mapping that guards
 * the HTTP surface guards the MCP surface — zero duplicated security logic.
 */
export function toMcpToolDefinitions(): McpToolDefinition[] {
  return listActions()
    .filter((a) => a.public)
    .map((action): McpToolDefinition => {
      const readOnlyHint = action.mcp?.readOnlyHint;
      const outputZodSchema = action.mcp?.structuredOutput === true ? objectOutputSchema(action.output) : undefined;
      return {
        name: action.name,
        description: foldDescription(action.description, action.whenToUse, action.whenNotToUse),
        ...toolInput(action.input),
        ...(typeof readOnlyHint === "boolean" ? { readOnlyHint } : {}),
        ...(outputZodSchema ? { outputZodSchema } : {}),
        async execute(args, request, options) {
          // Built-in MCP registrations omit the transport request. Supply a
          // synthetic request so auth hooks still run without a user session.
          const req = request ?? new Request("http://mcp.local/");
          const result = await invokeAction(action.name, args, req);
          if (result.ok) {
            return options?.structuredOutput && outputZodSchema
              ? structuredToolSuccess(result.data, outputZodSchema)
              : toolSuccess(result.data);
          }
          return {
            content: [
              {
                type: "text",
                text: stringify({ error: result.code, message: result.message, details: result.details }),
              },
            ],
            isError: true,
          };
        },
      };
    });
}

/** Build the read-only discovery tools backed by a pre-built SemanticGraph. */
export function toMcpPageToolDefinitions(
  graph: SemanticGraph,
  searchProvider?: PageSearchProvider,
): McpToolDefinition[] {
  const provider = searchProvider ?? createGraphSearchProvider(graph);
  return [
    createGraphTool(
      "list_pages",
      "List AI-readable site pages in deterministic route order. Use the returned cursor to continue browsing large sites.",
      listPagesInput,
      (input) => {
        const cursor = input.cursor === undefined ? undefined : safeMcpPageRoute(input.cursor);
        if (cursor === null) return toolError("invalid_input", "cursor must be a safe site route");

        const routes = safeGraphRoutes(graph);
        const start = cursor === undefined ? 0 : firstRouteAfter(routes, cursor);
        const limit = input.limit ?? DEFAULT_LIST_LIMIT;
        const selected = routes.slice(start, start + limit);
        const nextCursor = start + selected.length < routes.length ? selected.at(-1) ?? null : null;
        return toolSuccess({
          pages: selected.map((route) => pageSummary(graph, route)),
          nextCursor,
          total: routes.length,
        });
      },
      { readOnlyHint: true },
    ),
    createGraphTool(
      "get_page",
      "Read the full AI-ready Markdown for one site page. Pass a route returned by list_pages or search_pages.",
      getPageInput,
      (input) => {
        const route = safeMcpPageRoute(input.route);
        if (route === null) return toolError("invalid_input", "route must be a safe absolute site route");
        if (!Object.prototype.hasOwnProperty.call(graph.routes, route)) {
          return toolError("not_found", `No page exists for route ${JSON.stringify(route)}`);
        }
        const markdown = renderPageMarkdown(graph, route);
        if (markdown === null) return toolError("not_found", `No readable page exists for route ${JSON.stringify(route)}`);
        return toolSuccess({ ...pageSummary(graph, route), markdown });
      },
      { readOnlyHint: true },
    ),
    createGraphTool(
      "search_pages",
      "Search page titles, routes, summaries, topics, questions, entities, and content using deterministic local lexical ranking. Optionally filter results by locale.",
      searchPagesInput,
      async (input) => {
        if (!isSearchablePageQuery(input.query)) {
          return toolError("invalid_input", "query must contain letters or numbers");
        }
        const response = await provider.search({
          query: input.query,
          locale: input.locale,
          limit: input.limit ?? DEFAULT_SEARCH_LIMIT,
        });
        return toolSuccess({
          ...response,
          results: response.results
            .filter((result) => safeMcpPageRoute(result.route) !== null)
            .map((result) => ({ ...result, uri: mcpPageUri(result.route) })),
        });
      },
      searchProvider === undefined ? { readOnlyHint: true } : {},
    ),
  ];
}

type GraphToolSchema<T> = z.ZodType<T> & { shape?: Record<string, unknown> };

function createGraphTool<T>(
  name: string,
  description: string,
  schema: GraphToolSchema<T>,
  handler: (input: T) => McpToolResult | Promise<McpToolResult>,
  metadata: Pick<McpToolDefinition, "readOnlyHint">,
): McpToolDefinition {
  return {
    name,
    description,
    ...toolInput(schema),
    ...metadata,
    async execute(args: unknown): Promise<McpToolResult> {
      const parsed = schema.safeParse(args);
      if (!parsed.success) return toolError("invalid_input", "Tool input failed validation");
      return await handler(parsed.data);
    },
  };
}

interface PageSummary {
  route: string;
  uri: string;
  title: string;
  summary?: string;
  url?: string;
  locale?: string;
  updatedAt?: string;
}

function pageSummary(graph: SemanticGraph, route: string): PageSummary {
  const node = pageNode(graph, route);
  return compact({
    route,
    uri: mcpPageUri(route),
    title: boundedText(node?.title ?? route, MAX_TITLE_LENGTH),
    summary: node?.summary === undefined ? undefined : boundedText(node.summary, MAX_SUMMARY_LENGTH),
    url: safePageUrl(graph.site.baseUrl, route),
    locale: node?.locale === undefined ? undefined : boundedText(node.locale, 64),
    updatedAt: node?.updatedAt === undefined ? undefined : boundedText(node.updatedAt, 64),
  });
}

function safeGraphRoutes(graph: SemanticGraph): string[] {
  return Object.keys(graph.routes)
    .filter((route) => safeMcpPageRoute(route) !== null && pageNode(graph, route) !== undefined)
    .sort(compareText);
}

function pageNode(graph: SemanticGraph, route: string): SemanticNode | undefined {
  const id = graph.routes[route];
  return id === undefined ? undefined : graph.nodes[id];
}

function safePageUrl(baseUrl: string, route: string): string | undefined {
  try {
    const base = new URL(baseUrl);
    if ((base.protocol !== "https:" && base.protocol !== "http:") || base.username || base.password) return undefined;
    const url = new URL(route, base);
    return url.origin === base.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function firstRouteAfter(routes: string[], cursor: string): number {
  let low = 0;
  let high = routes.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const route = routes[mid];
    if (route !== undefined && compareText(route, cursor) <= 0) low = mid + 1;
    else high = mid;
  }
  return low;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function boundedText(value: string, maxCodePoints: number): string {
  let result = "";
  let count = 0;
  for (const codePoint of value) {
    if (count >= maxCodePoints) break;
    result += codePoint;
    count += 1;
  }
  return result;
}

function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}

function toolSuccess(data: unknown): McpToolResult {
  return { content: [{ type: "text", text: stringify(data) }] };
}

function objectOutputSchema(schema?: SchemaLike): (SchemaLike & z.core.$ZodObject) | undefined {
  if (!(schema instanceof z.core.$ZodObject)) return undefined;
  try {
    return schemaToJsonSchema(schema).type === "object" ? schema : undefined;
  } catch {
    // Zod objects can contain fields with no JSON Schema representation.
    return undefined;
  }
}

function isResultObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function structuredToolSuccess(data: unknown, schema: z.core.$ZodObject): Promise<McpToolResult> {
  if (isResultObject(data)) {
    try {
      const text = stringify(data);
      const payload: unknown = JSON.parse(text);
      if (isResultObject(payload)) {
        // Validate the bytes clients receive. If parsing changes the JSON
        // object, the original output does not match the published contract.
        const parsed = await z.safeParseAsync(schema, payload);
        if (parsed.success && isDeepStrictEqual(parsed.data, payload)) {
          return { content: [{ type: "text", text }], structuredContent: payload };
        }
      }
    } catch {
      // Serialization and user-defined refinements can throw.
    }
  }
  return toolError("invalid_output", "Tool output failed validation.");
}

function toolError(code: string, message: string): McpToolResult {
  return { content: [{ type: "text", text: stringify({ error: code, message }) }], isError: true };
}

function foldDescription(desc: string, whenToUse?: string, whenNotToUse?: string): string {
  const parts = [desc.trim()];
  if (whenToUse) parts.push(`Use when: ${whenToUse.trim()}`);
  if (whenNotToUse) parts.push(`Do not use when: ${whenNotToUse.trim()}`);
  return parts.join(" ");
}

function stringify(data: unknown): string {
  return typeof data === "string" ? data : JSON.stringify(data, null, 2);
}

function toolInput(schema: SchemaLike): Pick<McpToolDefinition, "inputSchema" | "inputShape" | "inputZodSchema"> {
  const shape = "shape" in schema ? schema.shape : undefined;
  const rawShape = shape && typeof shape === "object" && !Array.isArray(shape) ? shape as z.ZodRawShape : undefined;
  const inputSchema = schemaToJsonSchema(rawShape && !isZodSchema(schema) ? z.object(rawShape) : schema);
  return {
    inputSchema,
    inputShape: rawShape ?? {},
    // Zod's core object check also recognizes objects from another Zod v4 copy.
    ...(schema instanceof z.core.$ZodObject ? { inputZodSchema: schema } : {}),
  };
}
