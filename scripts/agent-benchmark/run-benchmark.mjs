import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import { browserEnvironmentNames, localEnvironment, mcpDependencies, orderRuns, tasks, verify } from "./benchmark-contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const adapterFile = join(here, "adapter.mjs");
const taskOptions = Object.keys(tasks).join(", ");
const maxCalls = 8;
const reviewPolicy = "approval_policy={granular={sandbox_approval=false,rules=false,mcp_elicitations=true,request_permissions=false,skill_approval=false}}";
const toolNames = new Set([
  "browser_view", "browser_search_catalog", "browser_search_docs", "browser_follow_link",
  ...Object.values(tasks).flatMap(({ sdkTools }) => sdkTools),
]);
const cleanEnv = localEnvironment(process.env);
const browserEnv = localEnvironment(process.env, browserEnvironmentNames);
const codexEnv = localEnvironment(process.env, [...browserEnvironmentNames, "CODEX_HOME"]);
const cli = "codex";
const host = "127.0.0.1";
const disabled = ["shell_tool", "unified_exec", "browser_use", "computer_use", "apps", "plugins", "multi_agent"];
const usageKeys = ["input_tokens", "cached_input_tokens", "cache_write_input_tokens", "output_tokens", "reasoning_output_tokens"];
const extraTool = /^(command_execution|file_change|web_search|browser.*|computer_use|collab_tool_call)$/;
const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());

function parse() {
  const { values } = parseArgs({ options: {
    help: { type: "boolean" }, plan: { type: "boolean" }, preflight: { type: "boolean" }, run: { type: "boolean" },
    repo: { type: "string" }, out: { type: "string" }, task: { type: "string", multiple: true },
    model: { type: "string", default: "gpt-6.2-sol" }, effort: { type: "string", default: "high" },
    pairs: { type: "string", default: "1" }, "first-mode": { type: "string", default: "gui" },
    "timeout-seconds": { type: "string", default: "120" },
    "catalog-port": { type: "string" }, "docs-port": { type: "string" },
  } });
  if (values.help) {
    console.log("node run-benchmark.mjs --repo REPO [--plan | --preflight | --run --out DIR] [--task TASK] [--pairs 1-10] [--timeout-seconds 30-300]");
    console.log("Available tasks: " + taskOptions + ". Default: both tasks.");
    return null;
  }
  if ([values.plan, values.preflight, values.run].filter(Boolean).length > 1 || !values.repo || (values.run && !values.out)) {
    throw new Error("Specify a repository path and one mode. --run also requires a new output directory.");
  }
  const taskIds = values.task ?? Object.keys(tasks);
  const pairs = Number(values.pairs);
  const seconds = Number(values["timeout-seconds"]);
  const firstMode = values["first-mode"];
  const ports = {
    "catalog.search.v1": values["catalog-port"] === undefined ? null : Number(values["catalog-port"]),
    "docs.auth.v1": values["docs-port"] === undefined ? null : Number(values["docs-port"]),
  };
  if (new Set(taskIds).size !== taskIds.length || taskIds.some((taskId) => !Object.hasOwn(tasks, taskId)) ||
      !/^[a-z0-9][a-z0-9.-]{0,39}$/.test(values.model) || !["low", "medium", "high", "xhigh"].includes(values.effort) ||
      !["gui", "mcp"].includes(firstMode) || !Number.isInteger(pairs) || pairs < 1 || pairs > 10 ||
      !Number.isInteger(seconds) || seconds < 30 || seconds > 300 ||
      Object.values(ports).some((port) => port !== null && (!Number.isInteger(port) || port < 1024 || port > 65535))) {
    throw new Error("Use fixed tasks and valid pilot settings. See --help.");
  }
  return { repo: resolve(values.repo), out: values.out && resolve(values.out), taskIds, pairs, firstMode,
    timeoutMs: seconds * 1000, model: values.model, effort: values.effort, ports,
    phase: values.run ? "run" : values.preflight ? "preflight" : "plan" };
}

function checkedCommand(name, args, includeStderr = false) {
  const env = name === cli ? codexEnv : cleanEnv;
  const run = spawnSync(name, args, { env, encoding: "utf8", timeout: 5000 });
  if (run.error || run.status !== 0) throw new Error("A required local command could not run: " + name);
  return (run.stdout + (includeStderr ? run.stderr : "")).trim();
}

async function digest(filename) {
  return createHash("sha256").update(await readFile(filename)).digest("hex");
}

async function fixtureVersions(settings) {
  await access(join(settings.repo, "packages/meta/dist/cli.js"));
  const commit = checkedCommand("git", ["-C", settings.repo, "rev-parse", "HEAD"]);
  const mcpSdk = mcpDependencies(settings.repo).version;
  const fixtures = {};
  for (const id of settings.taskIds) {
    const fixture = join(settings.repo, "examples", tasks[id].fixture);
    const require = createRequire(join(fixture, "package.json"));
    const filenames = ["ai-ready.config.mjs", ".next/BUILD_ID",
      ...(id.startsWith("catalog") ? ["lib/catalog.mjs", "actions/index.mjs", "app/page.jsx"] :
        [".next-ai-ready/graph.json", "content/en/docs/guides/mcp-integration.mdx"]),
    ];
    fixtures[id] = {
      next: require("next/package.json").version,
      sha256: Object.fromEntries(await Promise.all(filenames.map(async (name) => [name, await digest(join(fixture, name))]))),
    };
  }
  return { sourceCommit: commit, node: process.version, userModelRequested: settings.model,
    client: checkedCommand(cli, ["--version"]), mcpSdk, fixtures };
}

function childProcess(args, cwd, environment, command = process.execPath, stdio = "ignore") {
  return spawn(command, args, { cwd, stdio, env: environment, detached: process.platform !== "win32" });
}

function end(child, signal) {
  if (!child?.pid) return;
  try {
    if (process.platform === "win32") child.kill(signal);
    else process.kill(-child.pid, signal);
  } catch (error) {
    if (error?.code !== "ESRCH") throw error;
  }
}

async function reservedPort() {
  const socket = createServer();
  await once(socket.listen(0, host), "listening");
  const { port } = socket.address();
  socket.close();
  await once(socket, "close");
  return port;
}

async function startFixture(settings, taskId) {
  const task = tasks[taskId];
  const cwd = join(settings.repo, "examples", task.fixture);
  const port = settings.ports[taskId] ?? await reservedPort();
  const origin = "http://" + host + ":" + port;
  const require = createRequire(join(cwd, "package.json"));
  const child = settings.ports[taskId] === null
    ? childProcess([require.resolve("next/dist/bin/next"), "start", "--hostname", host, "--port", String(port)], cwd,
      { ...cleanEnv, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", PORT: String(port) })
    : null;
  let failedToStart = false;
  child?.once("error", () => { failedToStart = true; });
  try {
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(15000)]);
    while (!signal.aborted) {
      if (failedToStart || child?.exitCode != null || child?.signalCode != null) break;
      const page = await fetch(origin + task.entry, { redirect: "manual", signal }).catch(() => null);
      if (page?.ok) {
        await page.body?.cancel();
        return { origin, child };
      }
      await page?.body?.cancel();
      await delay(150);
    }
    throw new Error("The built loopback fixture did not start. Check the local Next build and port.");
  } catch (error) {
    end(child, "SIGTERM");
    throw error;
  }
}

const checks = {
  "catalog.search.v1": {
    gui: [["browser_search_catalog", { query: "merch" }]],
    mcp: [["search_products", { q: "merch" }]],
    answer: { products: [{ id: "mug", priceUsd: 18 }, { id: "stickers", priceUsd: 9 }] },
  },
  "docs.auth.v1": {
    gui: null,
    mcp: [
      ["search_pages", { query: "mcp authentication", locale: "en", limit: 5 }],
      ["get_page", { route: "/en/docs/guides/mcp-integration" }],
    ],
    answer: { variable: "NEXT_AI_READY_MCP_TOKEN", header: "Authorization", scheme: "Bearer",
      pagePath: "/en/docs/guides/mcp-integration" },
  },
};

async function readTrace(path) {
  const text = await readFile(path, "utf8").catch((error) => error.code === "ENOENT" ? "" : Promise.reject(error));
  const events = [];
  let incomplete = false;
  for (const line of text.split("\n").filter(Boolean)) {
    try { events.push(JSON.parse(line)); } catch { incomplete = true; }
  }
  const { observedAtMs: adapterReadyMs, ...metadata } = events.find(({ type }) => type === "adapter") ?? {};
  return {
    adapter: adapterReadyMs !== undefined ? metadata : null, adapterReadyMs, incomplete,
    dispatches: events.filter(({ type }) => type === "dispatch").sort((a, b) => a.index - b.index),
    trace: events.filter(({ type }) => type === "action").sort((a, b) => a.index - b.index),
  };
}

async function preflightTask(settings, fixtures, scratch, taskId, mode) {
  const sdk = mcpDependencies(settings.repo);
  const target = fixtures[taskId].origin;
  const tracePath = join(scratch, "preflight-" + taskId + "-" + mode + ".jsonl");
  const args = [adapterFile, settings.repo, taskId, mode, target, tracePath, String(maxCalls)];
  const transport = new sdk.StdioClientTransport({ command: process.execPath, args, env: browserEnv, stderr: "ignore" });
  const client = new sdk.Client({ name: "deterministic-preflight", version: "1.0.0" });
  const timeout = { timeout: 8000 };
  try {
    await client.connect(transport, timeout);
    const available = (await client.listTools({}, timeout)).tools.map(({ name }) => name);
    const call = async (name, args) => {
      if (!available.includes(name)) throw new Error("Missing preflight tool: " + name);
      const result = await client.callTool({ name, arguments: args }, sdk.CallToolResultSchema, timeout);
      if (result.isError) throw new Error("A deterministic preflight call failed: " + name);
      return JSON.parse(result.content[0].text);
    };
    if (taskId === "docs.auth.v1" && mode === "gui") {
      const page = await call("browser_search_docs", { query: "MCP production token" });
      const guide = page.links.find(({ label }) => /How to add an MCP server to Next\.js App Router/i.test(label));
      if (!guide) throw new Error("The rendered search missed its documented fixture result.");
      await call("browser_follow_link", { linkId: guide.linkId });
    } else {
      for (const [name, input] of checks[taskId][mode]) await call(name, input);
    }
    const { adapter, dispatches, trace, incomplete } = await readTrace(tracePath);
    const evidence = verify(taskId, checks[taskId].answer, trace, trace.length);
    if (incomplete || !adapter || dispatches.length !== trace.length || !evidence.assertions.slice(1).every(({ pass }) => pass)) {
      throw new Error("Deterministic observation could not be verified: " + taskId + " / " + mode);
    }
    return { taskId, mode, status: "pass", adapter };
  } finally {
    await client.close();
  }
}

function readCliEvents(stream, state) {
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  lines.on("line", (line) => {
    let event;
    try { event = JSON.parse(line); } catch { return; }
    if (event.type === "turn.started") state.turnStartedMs = elapsed(state);
    if (event.type === "turn.completed") {
      state.completed = true;
      state.turnCompletedMs = elapsed(state);
      state.usage = Object.fromEntries(usageKeys
        .filter((key) => Number.isSafeInteger(event.usage?.[key]) && event.usage[key] >= 0).map((key) => [key, event.usage[key]]));
    }
    if (typeof event.model === "string" && /^[a-z0-9][a-z0-9.-]{0,78}$/i.test(event.model)) state.model = event.model;
    if (event.type === "error" || event.type === "turn.failed") observeFailure(state, event.message ?? event.error?.message);
    const item = event.item;
    if (event.type === "item.completed" && item?.type === "agent_message") {
      try { state.answer = JSON.parse(item.text); } catch { state.answer = null; }
    }
    if (item?.type === "error") observeFailure(state, item.message);
    if (item?.type === "mcp_tool_call" && typeof item.id === "string") {
      if (item.server !== "fixture" || !toolNames.has(item.tool)) state.outsideCalls.add(item.id);
      if (item.server === "fixture") {
        let call = state.fixtureCalls.get(item.id);
        if (!call) {
          call = { operation: toolNames.has(item.tool) ? item.tool : null, startMs: null, terminalMs: null, status: "incomplete" };
          state.fixtureCalls.set(item.id, call);
        }
        if (event.type === "item.started") call.startMs = elapsed(state);
        if (event.type === "item.completed") {
          call.terminalMs = elapsed(state);
          call.status = item.status === "completed" ? "completed" : item.status === "failed" ? "failed" : "unknown";
          call.reason = observeFailure(state, item.error?.message ?? item.error) ?? null;
        }
      }
    }
    if (typeof item?.id === "string" && extraTool.test(item.type)) state.outsideCalls.add(item.id);
  });
  return once(lines, "close");
}

function elapsed(state) {
  return Math.round(performance.now() - state.started);
}

const diagnostics = [
  ["approval_unavailable", /interactive approval is unavailable/i, true],
  ["approval_policy_refused", /approval policy is never|policy denied/i, true],
  ["approval_cancelled", /MCP tool call cancelled|approval.*cancelled/i, true],
  ["approval_or_permission", /permission denied|approval.*(?:denied|declined|required)/i, true],
  ["provider_transport_fallback", /falling back from WebSockets to HTTPS/i],
  ["provider_reconnect_timeout", /reconnecting.*timed out/i],
  ["provider_reconnect", /reconnecting|stream closed before response\.completed/i],
  ["adapter_startup", /mcp.*(?:failed to start|not ready|startup|connection closed)/i, true],
  ["tool_timeout", /(?:mcp|tool call).*timed?\s*out|tool call.*timeout/i],
  ["provider_timeout", /request timed out/i],
  ["authentication", /not authenticated|token refresh failed|log in to continue/i, true],
  ["account_limit", /usage limit|rate limit|quota exceeded/i, true],
];

function observeFailure(state, message, source = "event") {
  if (typeof message !== "string") return null;
  const match = diagnostics.find(([, pattern]) => pattern.test(message));
  if (!match) return null;
  const [category, , blocker] = match;
  if (state.diagnostics.length < 80) state.diagnostics.push({ category, source, offsetMs: elapsed(state) });
  if (blocker) state.blocked ??= category;
  return category;
}

function codexArguments(settings, task, cwd, schema, origin, trace) {
  const mcp = "mcp_servers.fixture={command=" + JSON.stringify(process.execPath) + ",args=" +
    JSON.stringify([adapterFile, settings.repo, task.taskId, task.mode, origin, trace, String(maxCalls)]) +
    ',startup_timeout_sec=15,tool_timeout_sec=15,' +
    "env_vars=" + JSON.stringify(browserEnvironmentNames) + "}";
  return [
    "--no-daemon", "exec", "--strict-config", "--ignore-user-config", "--ignore-rules", "--ephemeral",
    "-c", reviewPolicy, "-c", 'approvals_reviewer="auto_review"',
    "--skip-git-repo-check", "--sandbox", "read-only", "--model", settings.model,
    "-c", "model_provider=\"openai\"", "-c", "forced_login_method=\"chatgpt\"", "-c", "web_search=\"disabled\"",
    "-c", "model_reasoning_effort=" + JSON.stringify(settings.effort), "-c", mcp,
    ...disabled.flatMap((name) => ["--disable", name]),
    "--json", "--cd", cwd, "--output-schema", schema,
    tasks[task.taskId].prompt + " Use only the tools provided by the local fixture. Return the answer in the requested JSON structure.",
  ];
}

async function waitRun(child, deadline, state) {
  let terminated = false;
  const finish = (cause) => {
    terminated = true;
    state.stop = cause;
    end(child, "SIGTERM");
  };
  const timeout = setTimeout(() => finish("deadline"), deadline);
  const cancel = () => finish("cancelled");
  stop.signal.addEventListener("abort", cancel, { once: true });
  const grace = setInterval(() => { if (terminated) end(child, "SIGKILL"); }, 1000);
  try {
    const [code] = await once(child, "close").catch(() => [null]);
    return code;
  } finally {
    clearTimeout(timeout);
    clearInterval(grace);
    stop.signal.removeEventListener("abort", cancel);
    end(child, "SIGTERM");
  }
}

async function runTrial(settings, fixtures, scratch, planned, position, versions) {
  const runId = randomUUID();
  const cwd = await mkdtemp(join(scratch, "project-"));
  const schema = join(scratch, runId + ".schema.json");
  const traceFile = join(scratch, runId + ".jsonl");
  await writeFile(schema, JSON.stringify(tasks[planned.taskId].schema), { mode: 0o600 });
  const args = codexArguments(settings, planned, cwd, schema, fixtures[planned.taskId].origin, traceFile);
  const started = performance.now();
  const startedWall = performance.timeOrigin + started;
  const startedAt = new Date(startedWall).toISOString();
  const child = childProcess(args, cwd, codexEnv, cli, ["ignore", "pipe", "pipe"]);
  const state = { started, fixtureCalls: new Map(), outsideCalls: new Set(), diagnostics: [] };
  const lines = readCliEvents(child.stdout, state);
  const stderr = createInterface({ input: child.stderr, crlfDelay: Infinity });
  stderr.on("line", (line) => observeFailure(state, line, "stderr"));
  const stderrClosed = once(stderr, "close");
  const exitCode = await waitRun(child, settings.timeoutMs, state);
  await Promise.all([lines, stderrClosed]);
  const elapsedMs = Math.round(performance.now() - started);
  const { adapter, adapterReadyMs, dispatches, trace: completedTrace, incomplete } = await readTrace(traceFile);
  const offset = (absolute) => Number.isFinite(absolute) ? Math.max(0, Math.round(absolute - startedWall)) : null;
  const trace = completedTrace.map(({ observedAtMs, ...event }) => ({ ...event, completedOffsetMs: offset(observedAtMs) }));
  const adapterDispatches = dispatches.map(({ observedAtMs, ...event }) => ({ ...event, receivedOffsetMs: offset(observedAtMs) }));
  const modelFixtureCalls = [...state.fixtureCalls.values()];
  const adapterIncomplete = adapterDispatches.filter(({ index }) => !trace.some((event) => event.index === index)).length;
  const outcome = verify(planned.taskId, state.answer, trace, state.fixtureCalls.size);
  const assertions = [
    ...outcome.assertions,
    { name: "used_only_fixture_tools", pass: state.outsideCalls.size === 0 && !trace.some(({ reason }) => reason === "unknown_tool") },
    { name: "has_complete_adapter_evidence", pass: Boolean(adapter) && !incomplete && adapterIncomplete === 0 },
    { name: "respected_operation_limit", pass: !trace.some(({ reason }) => reason === "operation_budget") },
  ];
  let status = "pass";
  let reason = null;
  if (state.stop === "deadline") { status = "timeout"; reason = "wall_clock_cap"; }
  else if (state.stop) { status = "fail"; reason = "cancelled"; }
  else if (state.blocked && (!state.completed || !outcome.passed)) { status = "blocked"; reason = state.blocked; }
  else if (exitCode === null && !state.completed) { status = "blocked"; reason = "cli_not_started"; }
  else if (exitCode !== 0 || !state.completed) { status = "fail"; reason = "incomplete"; }
  else if (!assertions.every(({ pass }) => pass)) { status = "fail"; reason = state.answer ? "assertion_failed" : "incomplete"; }
  return {
    schemaVersion: "1.0", runId, ...planned, position, startedAt, environment: "local-fixture", status, reason, exitCode,
    model: { configured: settings.model, effective: state.model ?? null, version: null, reasoningEffort: settings.effort },
    versions: { sourceCommit: versions.sourceCommit, node: versions.node, client: versions.client,
      fixture: versions.fixtures[planned.taskId], adapter },
    metrics: { wallClockCapMs: settings.timeoutMs, adapterCallCap: maxCalls, elapsedMs,
      modelFixtureToolCalls: state.fixtureCalls.size, otherModelToolCalls: state.outsideCalls.size,
      reportedUsage: state.usage ?? null, costUsd: null },
    approval: { sandbox: "read-only", reviewer: "auto_review", enabledApprovalCategory: "mcp_elicitations" },
    timing: { turnStartedMs: state.turnStartedMs ?? null, turnCompletedMs: state.turnCompletedMs ?? null,
      adapterReadyMs: offset(adapterReadyMs), modelFixtureCalls, adapterDispatches, diagnostics: state.diagnostics },
    callAccounting: { cliFixtureCalls: modelFixtureCalls.length,
      cliFixtureTerminalCalls: modelFixtureCalls.filter(({ terminalMs }) => terminalMs !== null).length,
      adapterReceivedCalls: adapterDispatches.length, adapterTerminalCalls: trace.length,
      adapterIncompleteCalls: adapterIncomplete, cliMinusAdapterReceived: modelFixtureCalls.length - adapterDispatches.length,
      adapterTraceMayBeTruncated: incomplete || adapterDispatches.length === 40 },
    assertions, result: outcome.result, evidence: trace,
  };
}

function summary(scheduled, runs) {
  return Object.fromEntries(Object.keys(tasks).flatMap((taskId) => ["gui", "mcp"].filter((mode) =>
    scheduled.some((trial) => trial.taskId === taskId && trial.mode === mode)).map((mode) => {
    const group = runs.filter((trial) => trial.taskId === taskId && trial.mode === mode);
    const timed = group.map(({ metrics }) => metrics.elapsedMs).sort((a, b) => a - b);
    const statuses = ["pass", "fail", "timeout", "blocked"];
    const counts = Object.fromEntries(statuses.map((status) => [status, group.filter((run) => run.status === status).length]));
    const middle = Math.floor(timed.length / 2);
    const medianWallMs = timed.length === 0 ? null :
      (timed[middle] + timed[Math.floor((timed.length - 1) / 2)]) / 2;
    return [taskId + "/" + mode, {
      scheduled: scheduled.filter((trial) => trial.taskId === taskId && trial.mode === mode).length,
      attempted: group.length, ...counts, successRate: group.length ? counts.pass / group.length : null,
      medianWallMs, wallMs: timed, costUsd: null,
    }];
  })));
}

async function main() {
  const settings = parse();
  if (!settings) return;
  const scheduled = orderRuns(settings.taskIds, settings.pairs, settings.firstMode);
  if (settings.phase === "plan") {
    console.log(JSON.stringify({ mode: "plan", modelCalls: 0, scheduled, model: settings.model,
      effort: settings.effort, timeCapMs: settings.timeoutMs, adapterCallCap: maxCalls }, null, 2));
    return;
  }
  const versions = await fixtureVersions(settings);
  if (settings.phase === "run" && !/Logged in using ChatGPT/i.test(checkedCommand(cli, ["-c", 'forced_login_method="chatgpt"', "login", "status"], true))) {
    throw new Error("This runner requires the existing ChatGPT login. It will not use an API key.");
  }
  const scratch = await mkdtemp(join(process.env.TMPDIR ?? "/private/tmp", "local-gui-mcp-"));
  const fixtures = {};
  try {
    for (const taskId of settings.taskIds) fixtures[taskId] = await startFixture(settings, taskId);
    const preflight = [];
    for (const taskId of settings.taskIds) for (const mode of ["gui", "mcp"]) {
      preflight.push(await preflightTask(settings, fixtures, scratch, taskId, mode));
    }
    console.log(JSON.stringify({ mode: "deterministic_preflight", modelCalls: 0, preflight }, null, 2));
    if (settings.phase !== "run") return;

    await mkdir(settings.out, { mode: 0o700 });
    const runs = [];
    for (const [index, planned] of scheduled.entries()) {
      if (stop.signal.aborted) break;
      const run = await runTrial(settings, fixtures, scratch, planned, index + 1, versions);
      await writeFile(join(settings.out, run.runId + ".json"), JSON.stringify(run, null, 2) + "\n", { mode: 0o600 });
      runs.push(run);
      console.log(JSON.stringify({ runId: run.runId, taskId: run.taskId, mode: run.mode, status: run.status }));
      if (run.status === "blocked") break;
    }
    await writeFile(join(settings.out, "summary.json"), JSON.stringify({
      scheduled, groups: summary(scheduled, runs), attempted: runs.length,
      limitations: ["ChatGPT login reports usage when present and provides no incremental dollar amount.",
        "Adapter calls differ by interface. Preflight performs no model operations.",
        "Timing starts before CLI spawn and ends after the CLI exits. Fixture startup and deterministic preflight are excluded.",
        "This fixed local pilot does not measure tenant isolation, hosting, or external adoption."],
    }, null, 2) + "\n", { mode: 0o600 });
    if (runs.length !== scheduled.length || runs.some(({ status }) => status !== "pass")) process.exitCode = 1;
  } finally {
    for (const fixture of Object.values(fixtures)) end(fixture.child, "SIGTERM");
    await rm(scratch, { recursive: true, force: true });
  }
}

main().catch((error) => {
  const message = ["EACCES", "EPERM"].includes(error?.code)
    ? "The sandbox denied a local fixture bind or process." : String(error?.message ?? "Comparison runner blocked.").split("\n")[0];
  console.error(message);
  process.exitCode = 1;
});
