/**
 * `withAiReady()` — Next.js config wrapper.
 *
 * It does as little as possible (ADR-006): no bundler plugins, no virtual
 * modules. The compilation pipeline runs in a separate `next-ai-ready build`
 * CLI step and writes JSON artifacts to `.next-ai-ready/`.
 *
 * What this wrapper IS responsible for:
 *   1. Rewriting page Markdown paths to `/_ai-ready/md`
 *      and `/:path*.ai.json` → `/_ai-ready/ai-json/:path*`
 *      so user-friendly URLs work without the user touching their routes.
 *   2. Ensuring `.next-ai-ready/*.json` ships with serverless function
 *      bundles via `outputFileTracingIncludes`.
 *
 * Usage:
 *   // next.config.mjs
 *   import { withAiReady } from "@next-ai-ready/next"
 *   export default withAiReady()({ ...yourNextConfig })
 */

import {
  explicitHtmlRange,
  explicitMarkdownRange,
  rootMarkdownAccept,
} from "./runtime/root-markdown-accept.js";

type HeaderCondition = { type: "header"; key: string; value: string };
type RewriteEntry = { source: string; destination: string; has?: HeaderCondition[]; missing?: HeaderCondition[] };
type RewriteResult = RewriteEntry[] | { beforeFiles?: RewriteEntry[]; afterFiles?: RewriteEntry[]; fallback?: RewriteEntry[] };
type HeaderEntry = { source: string; headers: Array<{ key: string; value: string }> };

type ConfigHooks = {
  rewrites?: () => Promise<RewriteResult> | RewriteResult;
  headers?: () => Promise<HeaderEntry[]> | HeaderEntry[];
  outputFileTracingIncludes?: Record<string, string[]>;
};

export interface AgentReadableOptions {
  /** Serve the Markdown representation when `Accept: text/markdown` is present. Default: true. */
  accept?: boolean;
  /** Serve Markdown to known agent user agents, or provide a custom list. Default: false. */
  userAgents?: boolean | string[];
}

export interface WithAiReadyOptions {
  /**
   * Disable URL rewrites if you want to mount the AI routes yourself.
   * @default true
   */
  rewrites?: boolean;
  /**
   * Disable file tracing inclusion if you're using a custom deployment
   * adapter that ships the whole project.
   * @default true
   */
  fileTracing?: boolean;
  /**
   * Add request-aware Markdown rewrites and the corresponding `Vary` header.
   * `true` enables both Accept negotiation and the built-in agent UA list.
   * An object enables Accept negotiation by default and makes UA routing opt-in.
   * @default false
   */
  agentReadable?: boolean | AgentReadableOptions;
}

const PAGE_SOURCE = "/:path((?!_next|_ai-ready|api|.*\\..*).+)";
const ROOT_MARKDOWN = "/_ai-ready/md";
const DEFAULT_AGENT_USER_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "anthropic-ai",
  "Google-Extended",
  "Vercelbot",
  "Vercel-Agent",
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function acceptCondition(value: string): HeaderCondition {
  return { type: "header", key: "accept", value };
}

function resolveAgentReadable(option: WithAiReadyOptions["agentReadable"]): {
  accept: boolean;
  userAgents: string[];
} {
  if (!option) return { accept: false, userAgents: [] };
  if (option === true) return { accept: true, userAgents: DEFAULT_AGENT_USER_AGENTS };
  const userAgents =
    option.userAgents === true
      ? DEFAULT_AGENT_USER_AGENTS
      : Array.isArray(option.userAgents)
        ? option.userAgents
        : [];
  return { accept: option.accept ?? true, userAgents };
}

export function withAiReady(opts: WithAiReadyOptions = {}) {
  const enableRewrites = opts.rewrites ?? true;
  const enableTracing = opts.fileTracing ?? true;
  const agentReadable = resolveAgentReadable(opts.agentReadable);

  return function applyAiReady<C extends object>(userConfig: C = {} as C): C & ConfigHooks {
    const current = userConfig as ConfigHooks;
    const next = { ...userConfig } as C & ConfigHooks;

    if (enableRewrites) {
      const prior = current.rewrites;
      next.rewrites = async () => {
        const negotiated: RewriteEntry[] = [];
        if (agentReadable.accept) {
          negotiated.push(...rootMarkdownAccept.map(({ has, missing }) => ({
            source: "/",
            destination: ROOT_MARKDOWN,
            has: has.map(acceptCondition),
            missing: missing.map(acceptCondition),
          })), {
            source: PAGE_SOURCE,
            destination: "/_ai-ready/md/:path*",
            has: [acceptCondition(".*text/markdown.*")],
          });
        }
        if (agentReadable.userAgents.length > 0) {
          const value = `.*(?:${agentReadable.userAgents.map(escapeRegExp).join("|")}).*`;
          const has: HeaderCondition[] = [{ type: "header", key: "user-agent", value }];
          negotiated.push({
            source: "/",
            destination: ROOT_MARKDOWN,
            has,
            ...(agentReadable.accept ? {
              missing: [acceptCondition(explicitMarkdownRange), acceptCondition(explicitHtmlRange)],
            } : {}),
          }, {
            source: PAGE_SOURCE,
            destination: "/_ai-ready/md/:path*",
            has,
          });
        }
        const ours: RewriteEntry[] = [
          { source: "/llms.txt", destination: "/_ai-ready/llms-txt" },
          { source: "/llms-full.txt", destination: "/_ai-ready/llms-full" },
          { source: "/:path((?!index\\.md(?:/|$)).+).md", destination: "/_ai-ready/md/:path*" },
          { source: "/:path*.ai.json", destination: "/_ai-ready/ai-json/:path*" },
          // Capability plane — canonical paths match static `public/` output.
          { source: "/openapi.json", destination: "/_ai-ready/openapi" },
          { source: "/tools.json", destination: "/_ai-ready/tools" },
          { source: "/.well-known/ai-plugin.json", destination: "/_ai-ready/ai-plugin" },
          // Backward-compatible aliases under /api/.
          { source: "/api/openapi.json", destination: "/_ai-ready/openapi" },
          { source: "/api/tools.json", destination: "/_ai-ready/tools" },
        ];
        const upstream = typeof prior === "function" ? await prior() : undefined;
        const userRules = !upstream ? [] : Array.isArray(upstream) ? upstream :
          [...(upstream.beforeFiles ?? []), ...(upstream.afterFiles ?? []), ...(upstream.fallback ?? [])];
        // Keep exact user rules in their chosen phase. These defaults run
        // after the filesystem so a user's own explicit Markdown file wins.
        const explicitHomepagePaths = [
          { source: "/.md", destination: ROOT_MARKDOWN },
          { source: "/index.md", destination: "/_ai-ready/md/index" },
        ].filter(({ source }) => !userRules.some((rule) => rule.source === source));
        // Next.js rewrites() can return either a flat array or an object with
        // { beforeFiles, afterFiles, fallback }. We support both forms.
        if (!upstream) {
          return negotiated.length > 0
            ? { beforeFiles: negotiated, afterFiles: [...ours, ...explicitHomepagePaths], fallback: [] }
            : [...ours, ...explicitHomepagePaths];
        }
        if (Array.isArray(upstream)) {
          return negotiated.length > 0
            ? { beforeFiles: negotiated, afterFiles: [...upstream, ...ours, ...explicitHomepagePaths], fallback: [] }
            : [...upstream, ...ours, ...explicitHomepagePaths];
        }
        return {
          beforeFiles: [...(upstream.beforeFiles ?? []), ...negotiated, ...ours],
          afterFiles: [...(upstream.afterFiles ?? []), ...explicitHomepagePaths],
          fallback: upstream.fallback ?? [],
        };
      };
    }

    const vary = enableRewrites
      ? [
          agentReadable.accept ? "Accept" : "",
          agentReadable.userAgents.length > 0 ? "User-Agent" : "",
        ].filter(Boolean)
      : [];
    if (vary.length > 0) {
      const prior = current.headers;
      next.headers = async () => {
        const upstream = typeof prior === "function" ? await prior() : [];
        return [
          ...upstream,
          {
            source: "/",
            // Static App Router responses can replace the configured Vary
            // header with their RSC dimensions. Keep the HTML variant out of
            // a shared cache even when that happens.
            headers: [{ key: "Vary", value: vary.join(", ") }, { key: "Cache-Control", value: "private, no-store" }],
          },
          {
            source: PAGE_SOURCE,
            headers: [{ key: "Vary", value: vary.join(", ") }],
          },
        ];
      };
    }

    if (enableTracing) {
      const existing = current.outputFileTracingIncludes ?? {};
      next.outputFileTracingIncludes = {
        ...existing,
        "/_ai-ready/**/*": [".next-ai-ready/**/*"],
      };
    }

    return next;
  };
}
