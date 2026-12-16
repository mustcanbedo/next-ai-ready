import { createHash } from "node:crypto";
import { lstat, mkdir, writeFile, readFile, access, readdir, realpath, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { AiReadyError } from "./errors.js";
import { findConfigFile } from "./load-config.js";

/**
 * `next-ai-ready init` — codemod that writes one-line re-export handler
 * files into the user's `app/` directory (ADR-007). Each file is small,
 * readable, and customisable.
 */
export interface InitOptions {
  cwd?: string;
  /** Overwrite existing handler files. */
  force?: boolean;
  /** Also scaffold Actions, MCP, capability routes, and observability hooks. */
  withCapabilities?: boolean;
  /** Confirm no workflow requires a standalone SDK prebuild. */
  mergePrebuild?: boolean;
  silent?: boolean;
}

interface FileSpec {
  relPath: string;
  contents: string;
}

const ACTION_ROUTE = "app/api/actions/[name]/route.ts";
const MCP_ROUTE = "app/api/mcp/[transport]/route.ts";
const ACTIONS_REGISTER = "../../../../actions/index";
const MARKDOWN_DIRECTORY = "app/%5Fai-ready/md";
const NESTED_MARKDOWN_ROUTE = `${MARKDOWN_DIRECTORY}/[...path]/route.ts`;
const ROOT_MARKDOWN_ROUTE = `${MARKDOWN_DIRECTORY}/route.ts`;
const ROUTE_EXTENSIONS = ["ts", "js", "jsx", "tsx"];

function buildFileSpecs(
  useTypeScript: boolean,
  withCapabilities: boolean,
  configRel: string,
  registeredExt?: "ts" | "mjs",
  protectRobots = false,
): FileSpec[] {
  const actionsExt = useTypeScript ? "ts" : "mjs";
  const actionsRel = `actions/index.${actionsExt}`;
  const registerImport = `import "${ACTIONS_REGISTER}.${registeredExt ?? actionsExt}";\n`;

  const knowledgeFiles: FileSpec[] = [
    {
      relPath: configRel,
      contents: `import { defineConfig } from "next-ai-ready";

export default defineConfig({
  site: {
    name: "My Site",
    baseUrl: "https://example.com",
    description: "Replace this with a short description for AI search.",
  },
  content: [
    "app/**/*.{md,mdx}",
    "content/**/*.{md,mdx}",
    "src/app/**/*.{md,mdx}",
    "src/content/**/*.{md,mdx}",
  ],
  // Robots: build emits public/robots.txt. For dynamic rules use app/robots.ts + aiRobots().
});
`,
    },
    {
      relPath: "app/%5Fai-ready/llms-txt/route.ts",
      contents: `export { GET } from "next-ai-ready/handlers/llms-txt";
export const runtime = "nodejs";
`,
    },
    {
      relPath: "app/%5Fai-ready/llms-full/route.ts",
      contents: `export { GET } from "next-ai-ready/handlers/llms-full";
export const runtime = "nodejs";
`,
    },
    {
      relPath: NESTED_MARKDOWN_ROUTE,
      contents: `import { GET as handlePageMarkdown } from "next-ai-ready/handlers/page-md";

export async function GET(request: Request, context: any) {
  return handlePageMarkdown(request, context);
}

export const runtime = "nodejs";
`,
    },
    {
      relPath: ROOT_MARKDOWN_ROUTE,
      contents: `import { GET as handlePageMarkdown } from "next-ai-ready/handlers/page-md";

export function GET(request: Request) {
  return handlePageMarkdown(request, { params: {} });
}

export const runtime = "nodejs";
`,
    },
    {
      relPath: "app/%5Fai-ready/ai-json/[...path]/route.ts",
      contents: `import { GET as handlePageAiJson } from "next-ai-ready/handlers/page-ai-json";

export async function GET(request: Request, context: any) {
  return handlePageAiJson(request, context);
}

export const runtime = "nodejs";
`,
    },
  ];

  if (protectRobots) {
    const file = knowledgeFiles[0]!;
    file.contents = file.contents.replace(
      "  // Robots: build emits public/robots.txt. For dynamic rules use app/robots.ts + aiRobots().",
      "  // Robots: keep the existing policy.\n  emit: { robots: false },",
    );
  }
  if (!withCapabilities) return knowledgeFiles;

  const config = knowledgeFiles[0]!;
  config.contents = config.contents.replace(
    "  // Robots:",
    `  actions: "./${actionsRel}",\n  // Robots:`,
  );

  return [
    ...knowledgeFiles,
    {
      relPath: "app/%5Fai-ready/openapi/route.ts",
      contents: `export { GET } from "next-ai-ready/handlers/openapi";
export const runtime = "nodejs";
`,
    },
    {
      relPath: "app/%5Fai-ready/tools/route.ts",
      contents: `export { GET } from "next-ai-ready/handlers/tools";
export const runtime = "nodejs";
`,
    },
    {
      relPath: "app/%5Fai-ready/ai-plugin/route.ts",
      contents: `export { GET } from "next-ai-ready/handlers/ai-plugin";
export const runtime = "nodejs";
`,
    },
    {
      relPath: ACTION_ROUTE,
      contents: `${registerImport}import { POST as handleAction } from "next-ai-ready/handlers/action";

export async function POST(request: Request, context: any) {
  return handleAction(request, context);
}

export const runtime = "nodejs";
`,
    },
    {
      relPath: MCP_ROUTE,
      contents: `${registerImport}import { createAiReadyMcpHandler } from "next-ai-ready/handlers/mcp";

let handlerPromise: ReturnType<typeof createAiReadyMcpHandler> | undefined;
function getHandler() {
  handlerPromise ??= createAiReadyMcpHandler().catch((error) => {
    handlerPromise = undefined;
    throw error;
  });
  return handlerPromise;
}

export async function GET(request: Request) {
  return (await getHandler())(request);
}

export async function POST(request: Request) {
  // mcp-handler 1.0.6 attaches SSE cleanup to the first handler it creates.
  const shared = await getHandler();
  if (new URL(request.url).pathname === "/api/mcp/mcp") {
    // A stateless Streamable HTTP transport can only handle one request.
    return (await createAiReadyMcpHandler())(request);
  }
  return shared(request);
}

export async function DELETE(request: Request) {
  return (await getHandler())(request);
}

export const runtime = "nodejs";
`,
    },
    {
      relPath: "instrumentation.ts",
      contents: `export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
`,
    },
    {
      relPath: "instrumentation-node.ts",
      contents: `import "server-only";
import { registerAiHooks } from "next-ai-ready/hooks";

registerAiHooks({
  onAiRequest(info) {
    console.log("[ai-request]", { bot: info.bot, artifact: info.artifact, path: info.path });
  },
  onInvoke(info) {
    console.log("[ai-invoke]", { action: info.action, ok: info.ok, latencyMs: info.latencyMs });
  },
});
`,
    },
    {
      relPath: actionsRel,
      contents: `import { defineActions, defineAction } from "next-ai-ready";
import { z } from "zod";

export default defineActions([
  defineAction({
    name: "ping",
    description: "Health check that echoes the input.",
    whenToUse: "Sanity-test AI tool wiring before adding real actions.",
    public: true,
    input: z.object({ msg: z.string().optional() }),
    output: z.object({ ok: z.literal(true), echo: z.string() }),
    handler: async ({ msg }) => ({ ok: true, echo: msg ?? "pong" }),
  }),
]);
`,
    },
  ];
}

// Compare only the generated layout. Permit edited double-quoted site fields and
// content globs, but never ignore the actions line or evaluate a project config.
function normalizeGeneratedSettings(source: string): string {
  return source
    .replace(/^ {4}(name|baseUrl|description): "(?:[^"\\\r\n]|\\.)*",$/gm, '    $1: "",')
    .replace(/^ {2}content: \[\n(?: {4}"(?:[^"\\\r\n]|\\.)*",\n)* {2}\],$/m, '  content: [],');
}

// Full SHA-256 of the two MCP scaffolds shipped in 0.1.0-alpha.25.
// A matching import alone cannot identify an unmodified route.
const LEGACY_MCP_SHA256 = {
  mjs: "bc51e91d35c3990e2639acd4b4c334606165a1b9dbe3a6136b72c1b29ccf2211",
  ts: "e227a45c176ebc4b7864aff02199feb3229d905345bf9e195983627dffa897b9",
};

async function checkGeneratedRoutes(cwd: string, config: string, expected: "ts" | "mjs"): Promise<void> {
  const other = expected === "ts" ? "mjs" : "ts";
  const conflicts: string[] = [];
  for (const { relPath, contents } of buildFileSpecs(other === "ts", true, config)) {
    if (relPath !== ACTION_ROUTE && relPath !== MCP_ROUTE) continue;
    const path = join(cwd, relPath);
    const file = await lstat(path).catch(() => null);
    if (!file?.isFile() || file.size > Buffer.byteLength(contents)) continue;
    if (await hasRouteFile(dirname(path), ROUTE_EXTENSIONS.slice(1))) continue;
    const source = await readFile(path, "utf8").catch(() => null);
    if (source === contents || (relPath === MCP_ROUTE && source &&
        createHash("sha256").update(source).digest("hex") === LEGACY_MCP_SHA256[other])) {
      conflicts.push(relPath);
    }
  }
  if (conflicts.length) {
    throw new AiReadyError("action_route_mismatch",
      `${config} expects actions/index.${expected}. Generated routes importing actions/index.${other}: ${conflicts.join(", ")}.`,
      ["Review the intended action source and align the listed imports with the config before running init --with-capabilities again."]);
  }
}

async function prefersTypeScript(cwd: string): Promise<boolean> {
  for (const name of ["next.config.ts", "tsconfig.json"]) {
    try {
      await access(join(cwd, name));
      return true;
    } catch {
      /* continue */
    }
  }
  return false;
}

export interface InitResult {
  written: string[];
  skipped: string[];
  patched: string[];
}

export async function runInit(opts: InitOptions = {}): Promise<InitResult> {
  const cwd = resolve(opts.cwd ?? process.cwd());
  // Resolve script conflicts before writing any scaffold or config.
  const writePackage = await planPackageJson(cwd, opts.mergePrebuild === true);
  const log = (msg: string) => {
    if (!opts.silent) console.log(`[next-ai-ready] ${msg}`);
  };

  const written: string[] = [];
  const skipped: string[] = [];
  const patched: string[] = [];

  let useTypeScript = await prefersTypeScript(cwd);
  const existingConfig = await findConfigFile(cwd);
  const isDirectory = async (path: string) => {
    try {
      return (await stat(join(cwd, path))).isDirectory();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR") return false;
      throw error;
    }
  };
  if (!(await isDirectory("app")) && await isDirectory("src/app")) {
    throw new AiReadyError("src_app_conflict", "Creating app/ would shadow src/app. No files written.", [
      "Keep src/app and wire the SDK handlers there manually, or migrate the entire app to root app/ before retrying init.",
      "For self-managed robots rules, set emit.robots to false before build or dev.",
    ]);
  }
  const routes = ["robots.ts", "robots.js", "robots.tsx", "robots.jsx", "robots.txt",
    ...ROUTE_EXTENSIONS.map((ext) => `robots.txt/route.${ext}`)];
  const policies: string[] = [];
  for (const path of ["public/robots.txt", ...routes.map((name) => `app/${name}`)]) {
    const info = await stat(join(cwd, path)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
      throw error;
    });
    if (info?.isFile()) policies.push(path);
  }
  if (policies.length && existingConfig && opts.force) {
    throw new AiReadyError("robots_conflict", `Refusing to overwrite ${existingConfig} with --force.`, [
      "Back up the existing robots policy, review emit.robots and run init without --force.",
    ]);
  }
  const configFile = existingConfig ?? (useTypeScript ? "ai-ready.config.ts" : "ai-ready.config.mjs");
  // A first Next build can add tsconfig.json after a JS capability scaffold.
  // Match static templates without loading project code, before writing any files.
  let registeredExt: "ts" | "mjs" | undefined;
  if (opts.withCapabilities && !opts.force && (configFile === "ai-ready.config.mjs" || configFile === "ai-ready.config.ts")) {
    const current = await readFile(join(cwd, configFile), "utf8").catch(() => null);
    const normalized = current && normalizeGeneratedSettings(current);
    const matches = (ts: boolean) =>
      [false, true].some((protect) => normalized === normalizeGeneratedSettings(
        buildFileSpecs(ts, true, configFile, undefined, protect)[0]!.contents,
      ));
    const alternate = useTypeScript ? "mjs" : "ts";
    const preferredExt = useTypeScript ? "ts" : "mjs";
    const useAlternate = matches(!useTypeScript);
    if (useAlternate || matches(useTypeScript)) {
      const expected = useAlternate ? alternate : preferredExt;
      const action = `actions/index.${expected}`;
      const target = await stat(join(cwd, action)).catch(() => null);
      if (!target?.isFile()) {
        throw new AiReadyError("missing_action_source", `${configFile} requires ${action} to resolve to a regular file.`, [
          `Restore ${action} from version control or a backup before running init --with-capabilities again.`,
        ]);
      }
      await checkGeneratedRoutes(cwd, configFile, expected);
    }
    if (useAlternate) {
      if (await exists(join(cwd, `actions/index.${preferredExt}`))) {
        // Both entries exist. Change only imports in newly written routes.
        registeredExt = alternate;
      } else {
        // A single bound entry also decides which scaffold to skip.
        useTypeScript = !useTypeScript;
      }
    }
  }
  const files = buildFileSpecs(useTypeScript, opts.withCapabilities ?? false, configFile, registeredExt, policies.length > 0 && !existingConfig);
  const markdownDirectory = join(cwd, MARKDOWN_DIRECTORY);
  const existingMarkdownRoutes = await markdownCatchAlls(markdownDirectory);

  for (const file of files) {
    const path = join(cwd, file.relPath);
    if (file.relPath === ROOT_MARKDOWN_ROUTE || file.relPath === NESTED_MARKDOWN_ROUTE) {
      // An optional catch-all already handles both routes. Next cannot register
      // it beside a required catch-all or a static root at the same pathname.
      if (existingMarkdownRoutes.some((route) => route.startsWith("[[")) ||
          (file.relPath === NESTED_MARKDOWN_ROUTE && existingMarkdownRoutes.some((route) => route !== "[...path]"))) {
        skipped.push(file.relPath);
        continue;
      }
    }
    if ((!opts.force && (await exists(path))) ||
        (file.relPath.endsWith("/route.ts") && await hasRouteFile(dirname(path), ROUTE_EXTENSIONS.slice(1)))) {
      skipped.push(file.relPath);
      continue;
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.contents, "utf8");
    written.push(file.relPath);
  }

  if (opts.withCapabilities) {
    const capabilitiesConfigPatch = await patchCapabilitiesConfig(cwd, configFile, useTypeScript);
    if (capabilitiesConfigPatch) patched.push(capabilitiesConfigPatch);
  }

  // Patch existing project files (N-01, N-02).
  const configPatch = await patchNextConfig(cwd);
  if (configPatch) patched.push(configPatch);
  if (writePackage) {
    await writePackage();
    patched.push("package.json");
  }

  if (policies.length) {
    log(`Found ${policies.join(", ")}. ` + (existingConfig
      ? `Kept the robots settings in ${configFile}. Check emit.robots before build or dev. Set it to false for self-managed rules.`
      : "Set emit.robots: false to preserve the existing policy during build and dev."));
  }
  log(`wrote ${written.length} files, skipped ${skipped.length} existing`);
  if (skipped.length > 0 && !policies.length) log(`(use --force to overwrite)`);
  if (patched.length > 0) log(`patched: ${patched.join(", ")}`);
  return { written, skipped, patched };
}

async function patchCapabilitiesConfig(
  cwd: string,
  configName: string,
  useTypeScript: boolean,
): Promise<string | null> {
  const configPath = join(cwd, configName);
  const source = await readFile(configPath, "utf8").catch(() => null);
  if (!source || /\bactions\s*:/.test(source)) return null;

  const marker = "  // Robots:";
  if (!source.includes(marker)) return null;
  const actionsExt = useTypeScript ? "ts" : "mjs";
  const updated = source.replace(
    marker,
    `  actions: "./actions/index.${actionsExt}",\n${marker}`,
  );
  await writeFile(configPath, updated, "utf8");
  return `${configName} (capabilities)`;
}

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function hasRouteFile(directory: string, extensions = ROUTE_EXTENSIONS): Promise<boolean> {
  return (await Promise.all(extensions.map((extension) => exists(join(directory, `route.${extension}`))))).some(Boolean);
}

async function markdownCatchAlls(directory: string): Promise<string[]> {
  const entries = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const routeNames = entries.filter((name) => /^\[\.\.\.[^\]]+\]$|^\[\[\.\.\.[^\]]+\]\]$/.test(name));
  const present = await Promise.all(routeNames.map((name) => hasRouteFile(join(directory, name))));
  return routeNames.filter((_name, index) => present[index]);
}

// ---------------------------------------------------------------------------
// N-01: Patch next.config to include withAiReady()
// ---------------------------------------------------------------------------

const CONFIG_CANDIDATES = ["next.config.mjs", "next.config.ts", "next.config.js"];

async function patchNextConfig(cwd: string): Promise<string | null> {
  // Find existing config file.
  for (const name of CONFIG_CANDIDATES) {
    const filePath = join(cwd, name);
    if (await exists(filePath)) {
      const src = await readFile(filePath, "utf8");
      if (src.includes("withAiReady")) return null; // already configured

      const importLine = `import { withAiReady } from "next-ai-ready/config";\n`;

      let updated: string | null = null;
      const identifierExport = /export\s+default\s+([A-Za-z_$][\w$]*)\s*;/;
      if (identifierExport.test(src)) {
        updated = importLine + src.replace(
          identifierExport,
          (_match, id) => `export default withAiReady({ agentReadable: true })(${id});`,
        );
      } else if (/export\s+default\s+/.test(src)) {
        // Preserve the complete default-export expression instead of trying to
        // balance object/function call delimiters with a regular expression.
        const binding = uniqueConfigBinding(src);
        updated = importLine + src.replace(/export\s+default\s+/, `const ${binding} = `);
        updated = `${updated.trimEnd()}\n\nexport default withAiReady({ agentReadable: true })(${binding});\n`;
      }
      if (!updated) return null; // unsupported config export, skip without modifying it

      await writeFile(filePath, updated, "utf8");
      return name;
    }
  }

  // No config file found — create a minimal one.
  const newConfig = `import { withAiReady } from "next-ai-ready/config";

export default withAiReady({ agentReadable: true })({
  // Your Next.js config here.
});
`;
  await writeFile(join(cwd, "next.config.mjs"), newConfig, "utf8");
  return "next.config.mjs (created)";
}

function uniqueConfigBinding(source: string): string {
  const base = "nextAiReadyConfig";
  let candidate = base;
  let suffix = 2;
  while (new RegExp(`\\b${candidate}\\b`).test(source)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }
  return candidate;
}

// ---------------------------------------------------------------------------
// N-02: Patch package.json build scripts
// ---------------------------------------------------------------------------

// Workspace examples can call the CLI directly before pnpm has linked its bin.
// Only accept a standalone invocation of the same installed entry point.
async function runsLocalCli(cwd: string, build: string): Promise<boolean> {
  const match = /^node[ \t]+((?![/-])(?:[\w./@-]+\/)?dist\/cli\.js)[ \t]+build(?:[ \t]+--silent)?$/.exec(build.trim());
  if (!match) return false;
  try {
    const entry = await realpath(join(cwd, "node_modules/next-ai-ready/dist/cli.js"));
    return (await stat(entry)).isFile() && (await realpath(resolve(cwd, match[1]!))) === entry;
  } catch {
    return false;
  }
}

async function planPackageJson(cwd: string, merge: boolean) {
  const pkgPath = join(cwd, "package.json");
  if (!(await exists(pkgPath))) {
    if (merge) throw new AiReadyError("PREBUILD_CONFLICT", "Migration requires a package.json with an SDK prebuild.");
    return null;
  }

  const raw = await readFile(pkgPath, "utf8");
  const pkg = JSON.parse(raw) as Record<string, unknown>;
  const scripts = (pkg.scripts ?? {}) as Record<string, string>;
  let changed = false;

  // Ensure `next-ai-ready build` runs before `next build`.
  const build = scripts.build ?? "";
  const command = "next-ai-ready build";
  if (scripts.prebuild === command || merge) {
    const post = scripts.postbuild ?? "";
    if (typeof post !== "string" || /\bnext-ai-ready\s+build\b/.test(post) || await runsLocalCli(cwd, post)) {
      throw new AiReadyError("PREBUILD_CONFLICT",
        "Review postbuild before migrating. Another SDK build may run after the main command.",
        ["Resolve the duplicate manually. No hooks were changed."]);
    }
    const prefix = command + " && ";
    const inline = typeof build === "string" && build.startsWith(prefix);
    const main = inline ? build.slice(prefix.length) : build;
    const supported = typeof main === "string" && (main === "next build" || /^node \w[\w-]*\.[cm]?js$/.test(main));
    const standalone = Object.entries(scripts).some(([name, value]) =>
      name !== "prebuild" && (name === "preprebuild" || name === "postprebuild" || /\bprebuild\b/.test(value)));
    if (!merge || !supported || standalone ||
        (scripts.prebuild !== command && !(scripts.prebuild === undefined && inline))) {
      throw new AiReadyError("PREBUILD_CONFLICT",
        "Cannot safely merge prebuild. Hooks may be disabled, or the SDK may already run twice.",
        ["Keep exactly one next-ai-ready build before the main build command.",
         "Review CI first. Only if nothing requires prebuild separately, run init --merge-prebuild for an exact SDK hook with next build or a single local Node script. Otherwise reconcile manually."]);
    }
    if (scripts.prebuild === command) {
      delete scripts.prebuild;
      changed = true;
    }
  }
  if (!build.includes("next-ai-ready build") && !(await runsLocalCli(cwd, build))) {
    scripts.build = `next-ai-ready build && ${build || "next build"}`.trim();
    changed = true;
  }

  // Add typecheck if missing.
  if (!scripts.typecheck) {
    scripts.typecheck = "tsc --noEmit";
    changed = true;
  }

  if (!changed) return null;

  pkg.scripts = scripts;
  return () => writeFile(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
}
