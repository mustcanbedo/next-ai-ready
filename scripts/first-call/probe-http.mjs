/* global process, console, URL, setTimeout, clearTimeout, AbortSignal, fetch */
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

// Run only on an isolated, already built synthetic fixture. No supplied URL or auth.
const steps = { setup: 2, connect: 3, list: 4, call: 5, echo: 6, cleanup: 7 };
const report = { buildId: false, http: {}, connect: null, listedPing: null, call: null, echo: null, stopped: null };
const dir = resolve(process.argv[2] || ".");
const home = mkdtempSync(join(tmpdir(), "local-mcp-"));
const token = randomUUID();
let server, client, origin, closed, stage = "setup", failure = null;
function requirePass(ok) { if (!ok) throw Error(stage); }
async function within(p, ms) {
  let timer;
  try { return await Promise.race([p, new Promise((_, reject) => { timer = setTimeout(reject, ms); })]); }
  finally { clearTimeout(timer); }
}
try {
  requirePass(process.argv.length === 3 && !readdirSync(dir).some(f => /^\.env($|\.)/.test(f)));
  report.buildId = !!readFileSync(join(dir, ".next/BUILD_ID"), "utf8").trim();
  requirePass(report.buildId);
  const require = createRequire(join(dir, "package.json"));
  const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"], {
    cwd: dir, stdio: ["ignore", "pipe", "ignore"],
    env: { HOME: home, TMPDIR: home, PATH: dirname(process.execPath), CI: "1",
      NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production", NEXT_AI_READY_MCP_TOKEN: token },
  });
  closed = once(server, "close").catch(() => null);
  let log = "";
  server.stdout.on("data", chunk => {
    if (!origin) origin = (log += chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  });
  for (let n = 0; n < 200 && !origin && server.exitCode === null; n++) await delay(50);
  requirePass(origin);
  const endpoint = new URL("/api/mcp/mcp", origin);
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers: { Authorization: "Bearer " + token } },
    fetch: async (url, init) => {
      requirePass(String(url) === endpoint.href);
      const method = init.method === "POST" ? JSON.parse(init.body).method : "GET";
      report.http[method] = null;
      const timeout = AbortSignal.timeout(12_000);
      const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
      const res = await fetch(url, { ...init, redirect: "error", signal });
      report.http[method] = res.status;
      return res;
    },
  });
  client = new Client({ name: "local-ping-check", version: "1" });
  stage = "connect";
  report.connect = false;
  await within(client.connect(transport, { timeout: 10_000 }), 15_000);
  requirePass(report.http.initialize === 200 && report.http["notifications/initialized"] === 202);
  report.connect = true;
  stage = "list";
  report.listedPing = false;
  const { tools } = await client.listTools(undefined, { timeout: 10_000 });
  report.listedPing = tools.some(t => t.name === "ping");
  requirePass(report.listedPing);
  stage = "call";
  report.call = false;
  const msg = randomUUID();
  const digest = value => createHash("sha256").update(value).digest("hex");
  report.challengeSha256 = digest(msg);
  const result = await client.callTool({ name: "ping", arguments: { msg } }, undefined, { timeout: 10_000 });
  report.call = result.isError !== true;
  requirePass(report.call);
  stage = "echo";
  report.echo = false;
  const expected = { ok: true, echo: msg };
  requirePass(result.content?.[0]?.type === "text");
  report.structuredPresent = result.structuredContent !== undefined;
  if (report.structuredPresent) requirePass(isDeepStrictEqual(result.structuredContent, expected));
  const actual = JSON.parse(result.content[0].text);
  if (typeof actual?.echo === "string") report.echoSha256 = digest(actual.echo);
  requirePass(isDeepStrictEqual(actual, expected));
  report.echo = true;
} catch { failure = stage; }
finally {
  try { await within(client?.close(), 1500); } catch { failure ??= "cleanup"; }
  if (server) {
    server.kill("SIGTERM");
    try { await within(closed, 3500); } catch { server.kill("SIGKILL"); await closed; }
    if (origin) report.stopped = await new Promise(resolve => {
      const socket = createConnection(+new URL(origin).port, "127.0.0.1");
      socket.on("error", e => resolve(e.code === "ECONNREFUSED"));
      socket.on("connect", () => { socket.destroy(); resolve(false); });
    });
    if (!report.stopped) failure ??= "cleanup";
  }
  rmSync(home, { recursive: true, force: true });
}
process.exitCode = steps[failure] ?? 0;
const failedAt = failure === "connect" && Object.hasOwn(report.http, "notifications/initialized")
  ? "notifications/initialized" : failure;
console.log(JSON.stringify({ ...report, firstFailure: failure, failedAt, exit: process.exitCode }));
