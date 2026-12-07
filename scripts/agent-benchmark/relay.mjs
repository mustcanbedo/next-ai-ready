import { execFileSync } from "node:child_process";
import { lstat, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

const cap = 8;
const deadlineMs = 180000;
const standbyMs = 300000;
const fileLimit = 8192;
const defaultRepo = fileURLToPath(new URL("../../", import.meta.url));
const requestPattern = /^request-([a-f0-9-]{36})\.json$/;

function readOptions() {
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: {
      repo: { type: "string" }, task: { type: "string" }, mode: { type: "string" },
      port: { type: "string" }, model: { type: "string" }, smoke: { type: "boolean" },
    },
  });
  const port = Number(values.port);
  if (!["catalog.search.v1", "docs.auth.v1"].includes(values.task) ||
      !["gui", "mcp"].includes(values.mode) || !Number.isInteger(port) || port < 1024 || port > 65535 ||
      (values.model !== undefined && !/^[a-z0-9][a-z0-9.-]{0,39}$/i.test(values.model))) {
    throw new Error("host requires --task TASK --mode gui|mcp --port LOCAL_PORT");
  }
  return { ...values, repo: resolve(values.repo ?? defaultRepo), origin: "http://127.0.0.1:" + port };
}

async function atomicJson(filename, value) {
  const temp = filename + "." + randomUUID() + ".pending";
  await writeFile(temp, JSON.stringify(value) + "\n", { mode: 0o600, flag: "wx" });
  await rename(temp, filename);
}

async function receive(dir, name) {
  const filename = join(dir, name);
  try {
    const stat = await lstat(filename);
    if (!stat.isFile() || stat.size > fileLimit || (stat.mode & 0o077)) return null;
    return JSON.parse(await readFile(filename, "utf8"));
  } catch {
    return null;
  } finally {
    await rm(filename, { force: true }).catch(() => {});
  }
}

async function adapterEvidence(path, start) {
  const records = (await readFile(path, "utf8")).split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
  const origin = performance.timeOrigin + (start ?? performance.now());
  const relative = (at) => Math.max(0, Math.round(at - origin));
  const { observedAtMs, type, ...adapter } = records.find((event) => event.type === "adapter") ?? {};
  const dispatches = records.filter((event) => event.type === "dispatch").map(({ observedAtMs, index, operation }) =>
    ({ index, operation, receivedOffsetMs: relative(observedAtMs) }));
  const actions = records.filter((event) => event.type === "action").map(({ observedAtMs, type, ...action }) =>
    ({ ...action, completedOffsetMs: relative(observedAtMs) }));
  return { adapter, dispatches, actions };
}

async function host() {
  const settings = readOptions();
  const source = join(settings.repo, "scripts/agent-benchmark");
  const { browserEnvironmentNames, localEnvironment, mcpDependencies, tasks, verify } =
    await import(pathToFileURL(join(source, "benchmark-contract.mjs")));
  const task = tasks[settings.task];
  const env = localEnvironment(process.env, browserEnvironmentNames);
  const commit = execFileSync("git", ["-C", settings.repo, "rev-parse", "HEAD"], { env, encoding: "utf8" }).trim();
  const sdk = mcpDependencies(settings.repo);
  const dir = await mkdtemp(join(await realpath(tmpdir()), "next-ai-ready-relay-"));
  const traceFile = join(dir, "adapter-trace.jsonl");
  const transport = new sdk.StdioClientTransport({
    command: process.execPath,
    args: [join(source, "adapter.mjs"), settings.repo, settings.task, settings.mode, settings.origin, traceFile, String(cap)],
    env, stderr: "ignore",
  });
  const client = new sdk.Client({ name: "codex-collaboration-relay", version: "1.0.0" });
  const cancelled = new AbortController();
  process.once("SIGINT", () => cancelled.abort());
  process.once("SIGTERM", () => cancelled.abort());

  let started = null;
  let startedAt = null;
  let callRequests = 0;
  let forwarded = 0;
  let rejected = 0;
  let outOfScopeRequests = 0;
  let done = false;
  let candidate;
  let ack = null;
  try {
    await client.connect(transport, { timeout: 15000 });
    const { tools } = await client.listTools({}, { timeout: 5000 });
    const allowed = new Set(tools.map(({ name }) => name));
    const standbyUntil = performance.now() + standbyMs;
    console.log(JSON.stringify({ session: dir, taskId: settings.task, mode: settings.mode, operationCap: cap, deadlineSeconds: 180 }));

    while (!cancelled.signal.aborted && !done) {
      const until = started === null ? standbyUntil : started + deadlineMs;
      if (performance.now() >= until) break;
      const pending = (await readdir(dir)).filter((name) => requestPattern.test(name)).sort();
      for (const name of pending) {
        if (performance.now() >= until || cancelled.signal.aborted || done) break;
        const id = name.match(requestPattern)[1];
        const reply = join(dir, "reply-" + id + ".json");
        const request = await receive(dir, name);
        if (request?.kind === "brief") {
          if (started === null) {
            started = performance.now();
            startedAt = new Date(performance.timeOrigin + started).toISOString();
          }
          await atomicJson(reply, { task: task.prompt, answerSchema: task.schema, tools, operationCap: cap, deadlineSeconds: 180 });
        } else if (started === null) {
          await atomicJson(reply, { error: "Request the trial brief first." });
        } else if (request?.kind === "finish" && request.answer && typeof request.answer === "object" && !Array.isArray(request.answer)) {
          candidate = request.answer;
          ack = reply;
          done = true;
        } else if (request?.kind === "call") {
          callRequests++;
          if (callRequests > cap) {
            rejected++;
            await atomicJson(reply, { error: "The operation limit was reached." });
            continue;
          }
          if (!allowed.has(request.tool)) {
            rejected++;
            outOfScopeRequests++;
            await atomicJson(reply, { error: "The requested operation is unavailable." });
            continue;
          }
          if (!request.args || typeof request.args !== "object" || Array.isArray(request.args)) {
            rejected++;
            await atomicJson(reply, { error: "Use a small JSON object for the tool arguments." });
            continue;
          }
          forwarded++;
          const remaining = Math.max(1, Math.ceil(started + deadlineMs - performance.now()));
          try {
            const result = await client.callTool(
              { name: request.tool, arguments: request.args }, sdk.CallToolResultSchema, { timeout: Math.min(15000, remaining) },
            );
            if (performance.now() < started + deadlineMs) await atomicJson(reply, result);
          } catch {
            await atomicJson(reply, { error: "The fixture tool did not complete." });
          }
        } else {
          rejected++;
          await atomicJson(reply, { error: "The requested operation is unavailable." });
        }
      }
      if (!done) await delay(40);
    }

    const ended = performance.now();
    const endedAt = new Date(performance.timeOrigin + ended).toISOString();
    const { adapter, dispatches, actions } = await adapterEvidence(traceFile, started);
    const outcome = verify(settings.task, candidate, actions, dispatches.length);
    const complete = dispatches.length === forwarded && actions.length === forwarded &&
      dispatches.every(({ index, operation }, offset) =>
        index === offset + 1 && actions[offset].index === index && actions[offset].operation === operation);
    const assertions = [
      ...outcome.assertions,
      { name: "fixture_call_accounting_matches", pass: complete },
      { name: "used_only_fixture_tools", pass: outOfScopeRequests === 0 },
      { name: "respected_relay_operation_limit", pass: callRequests <= cap },
    ];
    const status = done ? (assertions.every(({ pass }) => pass) ? "pass" : "fail")
      : cancelled.signal.aborted ? "cancelled" : started === null ? "not_run" : "timeout";
    const receipt = {
      schemaVersion: "1.0", runId: randomUUID(), taskId: settings.task, mode: settings.mode,
      client: settings.smoke ? "deterministic relay smoke" : "Codex collaboration participant",
      transport: "local-file-relay-to-stdio", configuredModel: settings.smoke ? null : settings.model ?? null,
      reportedModelVersion: null, sourceCommit: commit, environment: "local-fixture",
      status, startedAt, endedAt, adapter,
      metrics: {
        elapsedMs: started === null ? null : Math.round(ended - started),
        deadlineMs, operationCap: cap, relayCallRequests: callRequests, relayForwardedCalls: forwarded,
        adapterReceivedCalls: dispatches.length, adapterCompletedCalls: actions.length,
        adapterIncompleteCalls: dispatches.filter(({ index }) => !actions.some((action) => action.index === index)).length,
        relayRejectedRequests: rejected, outOfScopeRequests, reportedUsage: null, incrementalCostUsd: null,
      },
      assertions, result: outcome.result, evidence: actions,
      limitations: [
        "Timing starts with delivery of the trial brief and excludes participant spawn, startup and fixture setup.",
        "Calls are served through the local relay. They do not measure the native Codex CLI model or approval path.",
        "Provider usage and incremental cost are unavailable.",
      ],
    };
    await atomicJson(join(dir, "receipt.json"), receipt);
    if (ack) await atomicJson(ack, { submitted: true });
    console.log(JSON.stringify({ status, receipt: join(dir, "receipt.json") }));
  } finally {
    await client.close().catch(() => {});
    for (const name of await readdir(dir)) {
      const filename = join(dir, name);
      if (name !== "receipt.json" && filename !== ack) await rm(filename, { force: true }).catch(() => {});
    }
  }
}

async function participant(kind, path, first, second) {
  const input = resolve(path ?? "");
  const stat = await lstat(input);
  if (!stat.isDirectory() || (stat.mode & 0o077) || !/^next-ai-ready-relay-[A-Za-z0-9]+$/.test(basename(input)) ||
      (process.getuid && stat.uid !== process.getuid())) {
    throw new Error("Use the private trial directory supplied by the coordinator.");
  }
  const dir = await realpath(input);
  if (dirname(dir) !== await realpath(tmpdir())) throw new Error("Use a trial in the local temporary directory.");

  const decode = (value) => {
    if (typeof value !== "string" || Buffer.byteLength(value) > fileLimit / 2) throw new Error("Use a small JSON object.");
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Use a JSON object.");
    return parsed;
  };
  const request = { kind };
  if (kind === "call") {
    request.tool = typeof first === "string" && /^[a-z_]{1,60}$/.test(first) ? first : null;
    try { request.args = decode(second ?? "{}"); } catch { request.args = null; }
  }
  if (kind === "finish") request.answer = decode(first);

  const id = randomUUID();
  const pending = join(dir, "request-" + id + ".json");
  const reply = join(dir, "reply-" + id + ".json");
  await atomicJson(pending, request);
  const until = performance.now() + 20000;
  try {
    while (performance.now() < until) {
      try {
        const text = await readFile(reply, "utf8");
        await rm(reply, { force: true });
        process.stdout.write(text);
        return;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      const terminal = await lstat(join(dir, "receipt.json")).catch(() => null);
      if (terminal && kind !== "finish") throw new Error("The trial had already ended.");
      await delay(40);
    }
    throw new Error("No reply was received before the local wait ended.");
  } finally {
    await rm(pending, { force: true }).catch(() => {});
  }
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === "host") await host();
  else if (["brief", "call", "finish"].includes(command)) await participant(command, ...args);
  else throw new Error("Use host, brief, call or finish.");
} catch {
  console.error("The relay command could not complete. Check the session, local fixtures, and arguments.");
  process.exitCode = 1;
}
