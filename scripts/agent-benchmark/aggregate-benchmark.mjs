import { link, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { orderRuns, verify } from "./benchmark-contract.mjs";

const taskIds = ["catalog.search.v1", "docs.auth.v1"];
const modes = ["gui", "mcp"];
const pairs = 10;
const scheduled = orderRuns(taskIds, pairs);
const statuses = ["pass", "fail", "timeout", "blocked"];
const model = "gpt-6.2-sol";
const wallClockCapMs = 300_000;
const adapterCallCap = 8;
const sourceCommit = "6a37e2900588e3d7036119cd6d0fc53a718698b5";
const docsPath = "/en/docs/guides/mcp-integration";
const usageKeys = ["input_tokens", "cached_input_tokens", "cache_write_input_tokens", "output_tokens", "reasoning_output_tokens"];
const blockerReasons = ["approval_unavailable", "approval_policy_refused", "approval_cancelled", "approval_or_permission",
  "adapter_startup", "authentication", "account_limit"];
const diagnosticCategories = [...blockerReasons, "provider_transport_fallback", "provider_reconnect_timeout",
  "provider_reconnect", "tool_timeout", "provider_timeout"];
const rawAssertions = {
  "catalog.search.v1": ["model_called_fixture_tool", "catalog_result_matches_expected_ids_and_prices", "queried_catalog_tool_or_rendered_results"],
  "docs.auth.v1": ["model_called_fixture_tool", "auth_details_and_link_match", "read_supporting_document"],
};
const fixtureFiles = {
  "catalog.search.v1": ["ai-ready.config.mjs", ".next/BUILD_ID", "lib/catalog.mjs", "actions/index.mjs", "app/page.jsx"],
  "docs.auth.v1": ["ai-ready.config.mjs", ".next/BUILD_ID", ".next-ai-ready/graph.json",
    "content/en/docs/guides/mcp-integration.mdx"],
};
const operations = {
  "catalog.search.v1": { gui: ["browser_view", "browser_search_catalog"], mcp: ["search_products"] },
  "docs.auth.v1": { gui: ["browser_view", "browser_search_docs", "browser_follow_link"], mcp: ["search_pages", "get_page"] },
};
const operationNames = Object.values(operations).flatMap((task) => Object.values(task).flat());
const limitations = [
  "ChatGPT login reports usage when present and provides no incremental dollar amount.",
  "Adapter calls differ by interface. Preflight performs no model operations.",
  "Timing starts before CLI spawn and ends after the CLI exits. Fixture startup and deterministic preflight are excluded.",
  "This fixed local pilot does not measure tenant isolation, hosting, or external adoption.",
];
const receiptFilename = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.json$/;

const exactly = (expected) => (value) => value === expected;
const oneOf = (allowed) => (value) => allowed.includes(value);
const nullable = (valid) => (value) => value === null || valid(value);
const arrayOf = (valid) => (value) => Array.isArray(value) && value.every(valid);
const bool = (value) => typeof value === "boolean";
const count = (value) => Number.isSafeInteger(value) && value >= 0;
const integer = Number.isSafeInteger;
const timestamp = (value) => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const sha256 = (value) => typeof value === "string" && /^[\da-f]{64}$/.test(value);
const softwareRelease = /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}(?:-(?:alpha|beta|rc|preview|canary|dev|nightly)(?:\.\d{1,8}){0,3})?$/;
const adapterRelease = (value) => typeof value === "string" && /^\d{1,6}(?:\.\d{1,6}){1,3}$/.test(value);
const sdkRelease = (value) => typeof value === "string" && softwareRelease.test(value);
const cliRelease = (value) => typeof value === "string" && value.startsWith("codex-cli ") && softwareRelease.test(value.slice(10));
const effectiveModel = (value) => typeof value === "string" && /^[a-z0-9][a-z0-9.-]{0,78}$/i.test(value) &&
  !/^(?:sk-|eyJ)/i.test(value);

function nodeRelease(value) {
  const match = typeof value === "string" && /^v(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(value);
  if (!match) return false;
  const [major, minor, patch] = match.slice(1).map(Number);
  return major > 20 || (major === 20 && (minor > 20 || (minor === 20 && patch >= 1)));
}

function shape(required, optional = {}) {
  // Reject unknown keys at every level before retaining original receipts.
  return (value) => value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).every((key) => Object.hasOwn(required, key) || Object.hasOwn(optional, key)) &&
    Object.entries(required).every(([key, valid]) => Object.hasOwn(value, key) && valid(value[key])) &&
    Object.entries(optional).every(([key, valid]) => !Object.hasOwn(value, key) || valid(value[key]));
}

const product = shape({
  id: nullable(oneOf(["mug", "stickers", "hoodie"])),
  priceUsd: nullable((value) => Number.isFinite(value) && value >= 0 && value <= 10_000),
});
const products = nullable((value) => Array.isArray(value) && value.length <= 20 && value.every(product));
const docsAnswer = shape({
  variable: nullable(exactly("NEXT_AI_READY_MCP_TOKEN")),
  header: nullable(exactly("Authorization")),
  scheme: nullable(exactly("Bearer")),
  pagePath: nullable(exactly(docsPath)),
});
const docsEvidence = shape({
  page: nullable(exactly(docsPath)),
  auth: shape({ variable: bool, headerAndScheme: bool }),
});

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function validateReceipt(receipt, filename, trial, position) {
  const { taskId, mode, pair } = trial;
  const assertionNames = [...rawAssertions[taskId], "used_only_fixture_tools", "has_complete_adapter_evidence",
    "respected_operation_limit"];
  const operation = nullable(oneOf(operations[taskId][mode]));
  const offset = nullable(count);
  const isCatalog = taskId === "catalog.search.v1";
  const valid = shape({
    schemaVersion: exactly("1.0"),
    runId: exactly(filename.slice(0, -5)),
    taskId: exactly(taskId),
    mode: exactly(mode),
    pair: exactly(pair),
    position: exactly(position),
    startedAt: timestamp,
    environment: exactly("local-fixture"),
    status: oneOf(statuses),
    reason: nullable(oneOf([...blockerReasons, "wall_clock_cap", "cancelled", "cli_not_started", "incomplete", "assertion_failed"])),
    exitCode: nullable(integer),
    model: shape({
      configured: exactly(model), effective: nullable(effectiveModel), version: exactly(null), reasoningEffort: exactly("xhigh"),
    }),
    versions: shape({
      sourceCommit: exactly(sourceCommit),
      node: nodeRelease,
      client: cliRelease,
      fixture: shape({
        next: exactly("16.2.6"),
        sha256: shape(Object.fromEntries(fixtureFiles[taskId].map((name) => [name, sha256]))),
      }),
      adapter: nullable(shape({
        type: exactly("adapter"), mode: exactly(mode), transport: exactly("stdio"), mcpSdk: sdkRelease,
        browserVersion: mode === "gui" ? nullable(adapterRelease) : exactly(null),
        playwrightVersion: mode === "gui" ? nullable(adapterRelease) : exactly(null),
      })),
    }),
    metrics: shape({
      wallClockCapMs: exactly(wallClockCapMs), adapterCallCap: exactly(adapterCallCap),
      elapsedMs: (value) => count(value) && integer(10 * value),
      modelFixtureToolCalls: count, otherModelToolCalls: count, costUsd: exactly(null),
      reportedUsage: nullable(shape({}, Object.fromEntries(usageKeys.map((key) => [key, count])))),
    }),
    approval: shape({
      sandbox: exactly("read-only"), reviewer: exactly("auto_review"), enabledApprovalCategory: exactly("mcp_elicitations"),
    }),
    timing: shape({
      turnStartedMs: offset, turnCompletedMs: offset, adapterReadyMs: offset,
      modelFixtureCalls: arrayOf(shape({
        operation: nullable(oneOf(operationNames)), startMs: offset, terminalMs: offset,
        status: oneOf(["incomplete", "completed", "failed", "unknown"]),
      }, { reason: nullable(oneOf(diagnosticCategories)) })),
      adapterDispatches: arrayOf(shape({ type: exactly("dispatch"), operation, index: count, receivedOffsetMs: offset })),
      diagnostics: arrayOf(shape({
        category: oneOf(diagnosticCategories), source: oneOf(["event", "stderr"]), offsetMs: count,
      })),
    }),
    callAccounting: shape({
      cliFixtureCalls: count, cliFixtureTerminalCalls: count, adapterReceivedCalls: count, adapterTerminalCalls: count,
      adapterIncompleteCalls: count, cliMinusAdapterReceived: integer, adapterTraceMayBeTruncated: bool,
    }),
    assertions: arrayOf(shape({ name: oneOf(assertionNames), pass: bool })),
    result: nullable(isCatalog ? shape({ products }) : docsAnswer),
    evidence: arrayOf(shape({
      type: exactly("action"), operation, index: count, status: oneOf(["ok", "error", "blocked"]),
      elapsedMs: count, completedOffsetMs: offset,
    }, {
      reason: oneOf(["unknown_tool", "operation_budget"]),
      evidence: isCatalog ? shape({ taskQuery: bool, products }) : docsEvidence,
    })),
  });

  const context = "Receipt at position " + position;
  need(valid(receipt), context + " has an invalid or undeclared field, or differs from the frozen protocol.");
  need(isDeepStrictEqual(receipt.assertions.map(({ name }) => name), assertionNames), context + " has missing or reordered assertions.");

  const { callAccounting: accounting, evidence, metrics, timing, versions } = receipt;
  need(timing.modelFixtureCalls.length === metrics.modelFixtureToolCalls &&
    accounting.cliFixtureCalls === timing.modelFixtureCalls.length &&
    accounting.cliFixtureTerminalCalls === timing.modelFixtureCalls.filter(({ terminalMs }) => terminalMs !== null).length &&
    accounting.adapterReceivedCalls === timing.adapterDispatches.length &&
    accounting.adapterTerminalCalls === evidence.length &&
    accounting.adapterIncompleteCalls === timing.adapterDispatches.filter(({ index }) => !evidence.some((event) => event.index === index)).length &&
    accounting.cliMinusAdapterReceived === accounting.cliFixtureCalls - accounting.adapterReceivedCalls,
  context + " has inconsistent call accounting.");

  const allowedReasons = {
    pass: [null], fail: ["cancelled", "assertion_failed", "incomplete"], timeout: ["wall_clock_cap"],
    blocked: [...blockerReasons, "cli_not_started"],
  };
  need(allowedReasons[receipt.status].includes(receipt.reason), context + " has an inconsistent status and reason.");
  if (receipt.status === "pass") {
    need(receipt.exitCode === 0 && versions.adapter !== null && receipt.assertions.every(({ pass }) => pass) &&
      metrics.otherModelToolCalls === 0 && metrics.modelFixtureToolCalls <= adapterCallCap &&
      accounting.adapterIncompleteCalls === 0 && !evidence.some(({ status }) => status === "blocked") &&
      verify(taskId, receipt.result, evidence, metrics.modelFixtureToolCalls).passed, context + " lacks passing trial evidence.");
  }
}

function validateBatchVersions(runs) {
  const versions = runs.map((run) => run.versions);
  const adapters = versions.flatMap(({ adapter }) => adapter === null ? [] : [adapter]);
  const browserAdapters = adapters.filter(({ mode }) => mode === "gui");
  for (const [label, values] of [
    ["Node.js", versions.map(({ node }) => node)],
    ["Codex CLI", versions.map(({ client }) => client)],
    ["MCP SDK", adapters.map(({ mcpSdk }) => mcpSdk)],
    ["Chrome", browserAdapters.map(({ browserVersion }) => browserVersion)],
    ["Playwright", browserAdapters.map(({ playwrightVersion }) => playwrightVersion)],
  ]) {
    // Failed starts can leave no version to compare. Preserve that missing value.
    need(new Set(values.filter((value) => value !== null)).size <= 1, "Receipts disagree on the " + label + " version.");
  }
}

async function parseFile(directory, filename) {
  try {
    return JSON.parse(await readFile(join(directory, filename), "utf8"));
  } catch {
    // Invalid input may contain sensitive text. Keep diagnostics independent of file contents.
    throw new Error(filename === "summary.json" ? "Could not read the runner summary." : "Could not read a trial receipt.");
  }
}

const ascending = (a, b) => a - b;
const medianSorted = (values) => values.length === 0 ? null :
  (values[Math.floor(values.length / 2)] + values[Math.floor((values.length - 1) / 2)]) / 2;
const median = (values) => medianSorted(values.toSorted(ascending));

function summarize(runs) {
  const metrics = runs.map((run) => run.metrics);
  const wallMs = metrics.map(({ elapsedMs }) => elapsedMs).sort(ascending);
  const uses = metrics.map(({ reportedUsage }) => reportedUsage).filter((value) => value !== null);
  const counts = Object.fromEntries(statuses.map((status) => [status, runs.filter((run) => run.status === status).length]));
  const common = { scheduled: pairs, attempted: runs.length, ...counts };
  const medianElapsedMs = medianSorted(wallMs);
  return {
    formal: {
      ...common,
      medianElapsedMs,
      rangeElapsedMs: [wallMs[0], wallMs.at(-1)],
      medianSuccessfulElapsedMs: median(runs.filter(({ status }) => status === "pass").map(({ metrics }) => metrics.elapsedMs)),
      medianFixtureOperations: median(metrics.map(({ modelFixtureToolCalls }) => modelFixtureToolCalls)),
      runsWithReportedUsage: uses.length,
      medianReportedInputTokens: median(uses.map(({ input_tokens }) => input_tokens).filter(integer)),
      medianReportedOutputTokens: median(uses.map(({ output_tokens }) => output_tokens).filter(integer)),
      modelCostUsd: null,
    },
    runner: { ...common, successRate: counts.pass / runs.length, medianWallMs: medianElapsedMs, wallMs, costUsd: null },
  };
}

async function aggregate(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const jsonFiles = entries.filter(({ name }) => name.endsWith(".json"));
  const trials = jsonFiles.filter(({ name }) => name !== "summary.json");
  need(jsonFiles.length === scheduled.length + 1 && trials.length === scheduled.length,
    "The formal report requires all 40 trial receipts and the runner summary.");
  need(jsonFiles.every((entry) => entry.isFile()) && trials.every(({ name }) => receiptFilename.test(name)),
    "Input JSON must consist of regular runner receipt files and summary.json.");

  const raw = await Promise.all(trials.map(async ({ name }) => ({ filename: name, receipt: await parseFile(directory, name) })));
  need(raw.every(({ receipt }) => count(receipt?.position)), "A trial receipt has an invalid position.");
  raw.sort((a, b) => a.receipt.position - b.receipt.position);
  const rawReceipts = raw.map(({ filename, receipt }, index) => {
    validateReceipt(receipt, filename, scheduled[index], index + 1);
    return receipt;
  });
  validateBatchVersions(rawReceipts);

  const groups = {};
  const runnerGroups = {};
  const taskOutcomes = {};
  for (const taskId of taskIds) {
    const taskRuns = rawReceipts.filter((run) => run.taskId === taskId);
    need(taskRuns.every((trial) => isDeepStrictEqual(trial.versions.fixture, taskRuns[0].versions.fixture)),
      "Receipts disagree on the fixture file digests for " + taskId + ".");
    for (const mode of modes) {
      const key = taskId + "/" + mode;
      const stats = summarize(taskRuns.filter((run) => run.mode === mode));
      groups[key] = stats.formal;
      runnerGroups[key] = stats.runner;
    }
    const gui = groups[taskId + "/gui"];
    const mcp = groups[taskId + "/mcp"];
    const mcpSuccessRateAtLeastGui = mcp.pass >= gui.pass;
    const reduction = gui.medianElapsedMs === 0 ? null : 1 - mcp.medianElapsedMs / gui.medianElapsedMs;
    taskOutcomes[taskId] = {
      mcpSuccessRateAtLeastGui,
      medianWallTimeReductionFraction: reduction === null ? null : Number(reduction.toFixed(6)),
      // Inclusive 30% savings, evaluated before the display rounding.
      wallTimeThresholdMet: reduction !== null && mcpSuccessRateAtLeastGui && 10 * mcp.medianElapsedMs <= 7 * gui.medianElapsedMs,
      costThresholdMet: null,
    };
  }
  const runnerSummary = await parseFile(directory, "summary.json");
  const expectedSummary = { scheduled, groups: runnerGroups, attempted: scheduled.length, limitations };
  need(isDeepStrictEqual(runnerSummary, expectedSummary), "The runner summary disagrees with the fixed schedule or raw receipts.");

  return {
    protocol: "native-cli-ten-pairs-300s",
    environment: "Two local public read-only fixtures on a shared development machine. Trials ran sequentially, in interleaved order, with fresh sessions.",
    command: "corepack pnpm benchmark:agent --run --out ./benchmark-receipts --pairs 10 --effort xhigh --timeout-seconds 300",
    groups,
    taskOutcomes,
    runnerSummary,
    rawReceipts,
  };
}

async function writeReport(output, report) {
  const scratch = await mkdtemp(join(dirname(output), ".agent-report-"));
  try {
    const pending = join(scratch, "report.json");
    await writeFile(pending, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
    // Linking the complete file publishes it atomically and fails if the destination exists.
    await link(pending, output);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    in: { type: "string" }, out: { type: "string" }, help: { type: "boolean" },
  } });
  if (values.help) {
    console.log("Usage: node scripts/agent-benchmark/aggregate-benchmark.mjs --in RUNNER_OUTPUT_DIR --out NEW_REPORT.json");
    return;
  }
  need(values.in && values.out, "Specify --in RUNNER_OUTPUT_DIR and --out NEW_REPORT.json.");
  const output = resolve(values.out);
  await writeReport(output, await aggregate(resolve(values.in)));
  console.log("Wrote the formal report with all " + scheduled.length + " trial receipts.");
}

main().catch((error) => {
  let message = error.message;
  if (error.code === "EEXIST") message = "The output already exists. Choose a new report path.";
  else if (error.code?.startsWith("ERR_PARSE_ARGS")) message = "Invalid arguments. See --help.";
  else if (error.code) message = "Could not read the input directory or write the report. Check the paths and permissions.";
  console.error(message);
  process.exitCode = 1;
});
