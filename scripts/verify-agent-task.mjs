import assert, { AssertionError } from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const FIXTURE = new URL("../examples/ecommerce/", import.meta.url);
const requireFixture = createRequire(new URL("package.json", FIXTURE));
const HOST = "127.0.0.1";
const FIXTURE_TOKEN = "catalog-fixture-mcp-token";
const TOOL = "search_products";
const MCP_PATH = "/api/mcp/mcp";
const ACTION_PATH = `/api/actions/${TOOL}`;
const QUERY = { q: "merch" };
const EXPECTED = {
  results: [
    { id: "mug", name: "LLM Mug", price: 18 },
    { id: "stickers", name: "Sticker Pack", price: 9 },
  ],
};
const REQUEST_TIMEOUT_MS = 5_000;
const STARTUP_TIMEOUT_MS = 30_000;

export function assertMcpTaskResult(result, expected = EXPECTED) {
  assert.ok(result?.isError === undefined || result.isError === false, "MCP tool reported an error");
  assert.equal(result?.content?.length, 1, "MCP task requires exactly one result content item");
  assert.equal(result.content[0]?.type, "text", "MCP result must carry a JSON text item");
  let payload;
  try {
    payload = JSON.parse(result.content[0].text);
  } catch {
    assert.fail("MCP result is not valid JSON");
  }
  assert.deepEqual(payload, expected, "MCP result does not match the expected products and prices");
  return payload;
}

export function assertHttpTaskResult(status, body, expected = EXPECTED) {
  assert.equal(status, 200, "HTTP action did not return status 200");
  assert.equal(body?.ok, true, "HTTP action did not return ok: true");
  assert.deepEqual(body.data, expected, "HTTP result does not match the expected products and prices");
  return body.data;
}

async function takeLoopbackPort() {
  const socket = createServer();
  await once(socket.listen(0, HOST), "listening");
  const { port } = socket.address();
  socket.close();
  await once(socket, "close");
  return port;
}

async function stopFixture(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  await signalFixture(child, "SIGTERM").catch(() => signalFixture(child, "SIGKILL"));
}

async function signalFixture(child, signal) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit", { signal: AbortSignal.timeout(2_000) });
  child.kill(signal);
  await exited;
}

function localFetch(input, init) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, redirect: "error", signal });
}

function fixtureExit(child) {
  if (child?.signalCode) return `signal ${child.signalCode}`;
  if (child?.exitCode != null) return `exit code ${child.exitCode}`;
  return null;
}

async function waitForFixture(origin, child, launchError) {
  const signal = AbortSignal.timeout(STARTUP_TIMEOUT_MS);
  while (!signal.aborted) {
    const error = launchError();
    if (error) throw error;
    const exit = fixtureExit(child);
    if (exit) {
      assert.fail(`Next.js exited during startup (${exit}). Run the fixture's start script to inspect server logs`);
    }
    const response = await localFetch(origin, { signal }).catch(() => null);
    if (response) {
      await response.body?.cancel();
      assert.equal(response.status, 200, `Fixture home route returned HTTP ${response.status}. Expected 200`);
      return;
    }
    await delay(100);
  }
  throw new DOMException("Fixture startup exceeded 30 seconds", "TimeoutError");
}

function blocked(message) {
  return Object.assign(new Error(message), { blocked: true });
}

async function fixtureDependencies() {
  try {
    const { Client } = requireFixture("@modelcontextprotocol/sdk/client/index.js");
    const { StreamableHTTPClientTransport } = requireFixture("@modelcontextprotocol/sdk/client/streamableHttp.js");
    const { CallToolResultSchema, ErrorCode } = requireFixture("@modelcontextprotocol/sdk/types.js");
    return {
      Client, StreamableHTTPClientTransport, CallToolResultSchema, ErrorCode,
      sdkVersion: requireFixture("./package.json").dependencies["@modelcontextprotocol/sdk"],
      nextVersion: requireFixture("next/package.json").version,
      nextBin: requireFixture.resolve("next/dist/bin/next"),
    };
  } catch {
    throw blocked("Fixture dependencies could not load. Run pnpm install");
  }
}

function errorStatus(error, ErrorCode) {
  if (error?.blocked || error?.code === "EACCES" || error?.code === "EPERM") return "blocked";
  if (error?.name === "TimeoutError" || (ErrorCode && error?.code === ErrorCode.RequestTimeout)) return "timeout";
  return "fail";
}

function errorReason(error, status, child) {
  if (error?.blocked || error instanceof AssertionError) return error.message;
  if (status === "blocked") return "Permission to start the fixture on loopback was denied";
  if (status === "timeout") return "The check timed out";
  const exit = fixtureExit(child);
  if (exit) return `Next.js stopped (${exit}). Run the fixture's start script to inspect server logs`;
  if (typeof error?.code === "number") return `MCP protocol request failed with code ${error.code}`;
  return "The fixture process or protocol exchange failed";
}

async function verifyAgentTask() {
  const report = {
    schemaVersion: "1.0",
    runId: randomUUID(),
    startedAt: new Date().toISOString(),
    taskId: "catalog.search.v1",
    task: "Find the public catalog products tagged merch and return their prices.",
    environment: "local-fixture",
    mode: "mcp",
    model: null,
    status: "not_run",
    client: { name: "@modelcontextprotocol/sdk", transport: "streamable-http", path: MCP_PATH },
    versions: { node: process.version },
    assertions: [],
    evidence: { tool: TOOL, arguments: QUERY },
    metrics: { elapsedMs: null, inputTokens: null, outputTokens: null, costUsd: null },
    limitations: [
      "Scripted call with the official MCP SDK against a fixed, public catalog fixture.",
      "Elapsed time covers the MCP connection, discovery, and catalog lookup.",
      "Model task selection, GUI comparison, and tenant isolation are unmeasured.",
    ],
  };
  let child;
  let client;
  let ErrorCode;
  let currentCheck = "fixture prerequisites";

  const check = async (name, run) => {
    currentCheck = name;
    const evidence = await run();
    report.assertions.push({ name, status: "pass", ...evidence });
  };

  try {
    await access(new URL(".next/BUILD_ID", FIXTURE)).catch(() => {
      throw blocked("Production fixture build is missing. Run pnpm --filter @next-ai-ready/example-ecommerce... build");
    });
    const dependencies = await fixtureDependencies();
    ({ ErrorCode } = dependencies);
    report.versions.next = dependencies.nextVersion;
    report.versions.mcpSdk = dependencies.sdkVersion;

    currentCheck = "start the production fixture on loopback";
    const origin = new URL(`http://${HOST}:${await takeLoopbackPort()}`);
    const endpoint = new URL(MCP_PATH, origin);
    child = spawn(process.execPath, [dependencies.nextBin, "start", "--hostname", HOST, "--port", origin.port], {
      cwd: fileURLToPath(FIXTURE),
      env: { NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", NEXT_AI_READY_MCP_TOKEN: FIXTURE_TOKEN },
      stdio: "ignore",
    });
    let childError;
    child.once("error", (error) => { childError = error; });
    await check("production fixture responds on loopback", () => waitForFixture(origin, child, () => childError));

    client = new dependencies.Client({ name: "next-ai-ready-task-verifier", version: "1.0.0" });
    const transport = new dependencies.StreamableHTTPClientTransport(endpoint, {
      requestInit: { headers: { Authorization: `Bearer ${FIXTURE_TOKEN}` } },
      fetch: localFetch,
    });
    const requestOptions = { timeout: REQUEST_TIMEOUT_MS };
    const callTool = (args) => client.callTool({ name: TOOL, arguments: args }, dependencies.CallToolResultSchema, requestOptions);

    const taskStarted = performance.now();
    try {
      await check("MCP initializes with the fixture bearer token", async () => {
        await client.connect(transport, requestOptions);
        report.evidence.protocolVersion = transport.protocolVersion;
      });
      await check("MCP discovers search_products and its query schema", async () => {
        const { tools } = await client.listTools({}, requestOptions);
        const search = tools.find(({ name }) => name === TOOL);
        assert.ok(search, "search_products was missing from tools/list");
        assert.equal(search.inputSchema.properties?.q?.type, "string", "Search query schema must declare a string");
        assert.ok(search.inputSchema.required?.includes("q"), "Search query must be required");
      });
      await check("MCP returns the expected catalog products and prices", async () => {
        const payload = assertMcpTaskResult(await callTool(QUERY));
        report.evidence.results = payload.results;
      });
    } finally {
      report.metrics.elapsedMs = Math.round(performance.now() - taskStarted);
    }

    const invokeHttp = (args) => localFetch(new URL(ACTION_PATH, origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    await check("Public HTTP action returns the same products and prices", async () => {
      const response = await invokeHttp(QUERY);
      assertHttpTaskResult(response.status, await response.json());
      return { httpStatus: response.status };
    });

    // Independent expectations catch a catalog that returns the demo answer for every query.
    for (const { q, expected } of [
      { q: "  HoOdIe  ", expected: { results: [{ id: "hoodie", name: "AI Hoodie", price: 49 }] } },
      { q: "no-such-catalog-item", expected: { results: [] } },
    ]) {
      await check(`MCP search matches the catalog for ${JSON.stringify(q)}`, async () => {
        const { results } = assertMcpTaskResult(await callTool({ q }), expected);
        return { query: q, results };
      });
      await check(`HTTP search matches the catalog for ${JSON.stringify(q)}`, async () => {
        const response = await invokeHttp({ q });
        const { results } = assertHttpTaskResult(response.status, await response.json(), expected);
        return { query: q, results, httpStatus: response.status };
      });
    }

    const wrongToken = `${FIXTURE_TOKEN.slice(0, -1)}x`;
    for (const [name, authorization] of [["no bearer token", undefined], ["an incorrect bearer token", `Bearer ${wrongToken}`]]) {
      await check(`MCP rejects initialization with ${name}`, async () => {
        const headers = { Accept: "application/json, text/event-stream", "Content-Type": "application/json" };
        if (authorization) headers.Authorization = authorization;
        const response = await localFetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({
            jsonrpc: "2.0", id: 1, method: "initialize",
            params: {
              protocolVersion: transport.protocolVersion, capabilities: {},
              clientInfo: { name: "next-ai-ready-task-verifier", version: "1.0.0" },
            },
          }),
        });
        await response.body?.cancel();
        assert.equal(response.status, 401, "Unauthorized MCP initialization must return status 401");
        return { httpStatus: response.status };
      });
    }

    await check("MCP rejects an empty product query", async () => {
      const result = await callTool({ q: "" });
      assert.equal(result.isError, true, "MCP accepted an invalid search query");
      assert.ok(result.content.some((item) => item.type === "text" && /input validation error|invalid_input/i.test(item.text)),
        "MCP did not report an input validation failure");
    });
    await check("HTTP rejects an empty product query", async () => {
      const response = await invokeHttp({ q: "" });
      const body = await response.json();
      assert.equal(response.status, 400, "Invalid HTTP search query must return status 400");
      assert.equal(body?.ok, false, "Invalid HTTP search query must report ok: false");
      assert.equal(body?.code, "invalid_input", "HTTP did not report an input validation failure");
      return { httpStatus: response.status };
    });
    report.status = "pass";
  } catch (error) {
    report.status = errorStatus(error, ErrorCode);
    report.assertions.push({ name: currentCheck, status: report.status, reason: errorReason(error, report.status, child) });
  } finally {
    const cleanup = await Promise.allSettled([client?.close(), stopFixture(child)]);
    if (cleanup.some(({ status }) => status === "rejected")) {
      report.status = "fail";
      report.assertions.push({ name: "cleanup", status: "fail", reason: "Could not close the MCP connection or stop the fixture" });
    }
  }
  return report;
}

async function main() {
  const { values } = parseArgs({ options: { json: { type: "boolean" }, help: { type: "boolean" } } });
  if (values.help) {
    console.log("Usage: node scripts/verify-agent-task.mjs [--json]\nRebuild the fixture with pnpm --filter @next-ai-ready/example-ecommerce... build.");
    return;
  }

  const report = await verifyAgentTask();
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`${report.taskId} ${report.status.toUpperCase()} (${report.environment}, MCP Streamable HTTP)`);
    for (const { name, status, reason } of report.assertions) {
      console.log(`  ${status.toUpperCase()} ${name}${reason ? ` — ${reason}` : ""}`);
    }
    if (report.evidence.results) {
      for (const { id, name, price } of report.evidence.results) console.log(`  ${id} | ${name} | $${price}`);
    }
  }
  if (report.status !== "pass") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(() => {
    console.error("Verifier could not complete. Use --help for valid arguments and build instructions.");
    process.exitCode = 1;
  });
}
