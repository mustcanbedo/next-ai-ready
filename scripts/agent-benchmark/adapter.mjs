import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { localEnvironment, mcpDependencies, observe, tasks } from "./benchmark-contract.mjs";

const [repo, taskId, mode, origin, tracePath, maxCalls] = process.argv.slice(2);
const task = Object.hasOwn(tasks, taskId) ? tasks[taskId] : null;
if (!task || !["gui", "mcp"].includes(mode) || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
    !Number.isInteger(Number(maxCalls)) || Number(maxCalls) < 1 || Number(maxCalls) > 8) {
  throw new Error("Invalid comparison adapter settings.");
}

const sdk = mcpDependencies(repo);
const {
  Client, Server, StdioClientTransport, StdioServerTransport,
  CallToolRequestSchema, CallToolResultSchema, ListToolsRequestSchema,
} = sdk;
const timeout = { timeout: 5000 };

async function openMcpAdapter() {
  const params = task.fixture === "ecommerce" ? ["--no-resources"] : [];
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(repo, "packages/meta/dist/cli.js"), "mcp", ...params],
    cwd: join(repo, "examples", task.fixture),
    env: localEnvironment(process.env),
    stderr: "ignore",
  });
  const client = new Client({ name: "read-only-comparison-adapter", version: "1.0.0" });
  await client.connect(transport, timeout);
  const { tools } = await client.listTools({}, timeout);
  const allowed = tools.filter(({ name }) => task.sdkTools.includes(name));
  if (allowed.length !== task.sdkTools.length) throw new Error("The pinned fixture is missing required read-only tools.");
  return {
    tools: allowed,
    metadata: { transport: "stdio", mcpSdk: sdk.version },
    close: () => client.close(),
    async call(name, args) {
      const upstream = await client.callTool({ name, arguments: args }, CallToolResultSchema, timeout);
      if (upstream.isError || upstream.content?.length !== 1 || upstream.content[0]?.type !== "text") {
        throw new Error("The local tool returned an error.");
      }
      return JSON.parse(upstream.content[0].text);
    },
  };
}

const adapter = mode === "gui"
  ? await (await import("./gui-adapter.mjs")).openGuiAdapter({
    taskId, catalogOrigin: origin, docsOrigin: origin, repo,
  })
  : await openMcpAdapter();

function write(event) {
  appendFileSync(tracePath, JSON.stringify({ ...event, observedAtMs: performance.timeOrigin + performance.now() }) + "\n", { mode: 0o600 });
}

function sdkResult(result, isError = false) {
  return { content: [{ type: "text", text: JSON.stringify(result) }], isError };
}

const browserVersion = adapter.metadata?.browserVersion ?? adapter.metadata?.browser;
const playwrightVersion = adapter.metadata?.playwrightVersion ?? adapter.metadata?.client;
const version = (candidate) => typeof candidate === "string" ? candidate.match(/\b\d+(?:\.\d+){1,3}$/)?.[0] ?? null : null;
write({
  type: "adapter", mode, transport: "stdio",
  mcpSdk: sdk.version,
  browserVersion: version(browserVersion),
  playwrightVersion: version(playwrightVersion),
});

let actions = 0;
const names = new Set(adapter.tools.map(({ name }) => name));
const server = new Server({ name: "comparison-fixture", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, () => ({
  tools: adapter.tools.map((tool) => ({
    ...tool, annotations: { ...tool.annotations, readOnlyHint: true, openWorldHint: false },
  })),
}));
server.setRequestHandler(CallToolRequestSchema, async ({ params: { name, arguments: args = {} } }) => {
  const operation = names.has(name) ? name : null;
  const started = performance.now();
  const index = ++actions;
  if (index <= 40) write({ type: "dispatch", operation, index });
  if (!operation || index > Number(maxCalls)) {
    const reason = operation ? "operation_budget" : "unknown_tool";
    if (index <= 40) write({ type: "action", operation, index, status: "blocked", elapsedMs: 0, reason });
    return sdkResult({ error: reason }, true);
  }
  try {
    const result = await adapter.call(name, args);
    write({
      type: "action", operation, index, status: "ok", elapsedMs: Math.round(performance.now() - started),
      evidence: observe(taskId, args, result),
    });
    return sdkResult(result);
  } catch {
    write({
      type: "action", operation, index, status: "error", elapsedMs: Math.round(performance.now() - started),
    });
    return sdkResult({ error: "The local fixture operation failed." }, true);
  }
});
server.onclose = () => void adapter.close();
await server.connect(new StdioServerTransport());
