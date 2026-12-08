import data from "./agent-benchmark-data.json" with { type: "json" };
import { benchmarkReceiptNames } from "./agent-routes.js";

export const benchmarkTasks = ["catalog.search.v1", "docs.auth.v1"];
export const benchmarkModes = ["gui", "mcp"];
export const tenPairsRevision = "6a37e2900588e3d7036119cd6d0fc53a718698b5";
export const tenPairsCommand = "corepack pnpm benchmark:agent --run --out ./benchmark-receipts --pairs 10 --effort xhigh --timeout-seconds 300";

const allowedGroups = new Set(benchmarkTasks.flatMap((task) => benchmarkModes.map((mode) => task + "/" + mode)));
const countKeys = ["scheduled", "attempted", "pass", "fail", "timeout", "blocked"];
const groupKeys = [...countKeys, "medianWallMs", "transportFallbackMs"];
const formalGroupKeys = [...groupKeys, "rangeWallMs", "medianFixtureOperations"];
const outcomeKeys = ["mcpSuccessRateAtLeastGui", "medianWallTimeReductionFraction", "wallTimeThresholdMet", "costThresholdMet"];
const count = (value) => Number.isSafeInteger(value) && value >= 0;
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const expectedKeys = (value, keys) => Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

export function compareWallTime(gui, mcp) {
  const mcpSuccessRateAtLeastGui = mcp.pass / mcp.attempted >= gui.pass / gui.attempted;
  const medianWallTimeReductionFraction = 1 - mcp.medianWallMs / gui.medianWallMs;
  return {
    mcpSuccessRateAtLeastGui,
    medianWallTimeReductionFraction,
    wallTimeThresholdMet: mcpSuccessRateAtLeastGui && medianWallTimeReductionFraction >= 0.30,
    costThresholdMet: null,
  };
}

export function matchesWallTimeOutcome(outcome, gui, mcp) {
  if (!record(outcome) || !expectedKeys(outcome, outcomeKeys)) return false;
  const expected = compareWallTime(gui, mcp);
  return outcome.mcpSuccessRateAtLeastGui === expected.mcpSuccessRateAtLeastGui
    && outcome.wallTimeThresholdMet === expected.wallTimeThresholdMet
    && outcome.costThresholdMet === null
    && Number.isFinite(outcome.medianWallTimeReductionFraction)
    && Math.abs(outcome.medianWallTimeReductionFraction - expected.medianWallTimeReductionFraction) <= 0.0000005 + Number.EPSILON;
}

function validPilot(pilot) {
  if (!record(pilot) || !expectedKeys(pilot, ["date", "sourceRevision", "model", "effort", "wallClockCapMs", "operationCap"]) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(pilot.date) || !Number.isFinite(Date.parse(pilot.date))) return false;
  return new Date(pilot.date).toISOString().slice(0, 10) === pilot.date
    && typeof pilot.sourceRevision === "string" && /^[a-f0-9]{7,40}$/i.test(pilot.sourceRevision)
    && typeof pilot.model === "string" && /^[a-z0-9][a-z0-9.-]{0,78}$/i.test(pilot.model)
    && ["low", "medium", "high", "xhigh"].includes(pilot.effort)
    && count(pilot.wallClockCapMs) && pilot.wallClockCapMs > 0
    && count(pilot.operationCap) && pilot.operationCap > 0;
}

function validateGroups(groups, formal = false) {
  if (!record(groups) || (formal && Object.keys(groups).length !== allowedGroups.size)) {
    throw new Error("Invalid public benchmark groups.");
  }
  for (const [id, group] of Object.entries(groups)) {
    if (!allowedGroups.has(id) || !record(group) || !expectedKeys(group, formal ? formalGroupKeys : groupKeys) ||
      !countKeys.every((key) => count(group[key]))) {
      throw new Error("Invalid public benchmark run counts.");
    }
    const { scheduled, attempted, pass, fail, timeout, blocked, medianWallMs, transportFallbackMs } = group;
    if (attempted !== pass + fail + timeout + blocked || scheduled < attempted ||
      (medianWallMs !== null && (!Number.isFinite(medianWallMs) || medianWallMs < 0 || attempted === 0)) ||
      (transportFallbackMs !== null && (!count(transportFallbackMs) || attempted !== 1))) {
      throw new Error("Inconsistent public benchmark run counts or timing.");
    }
    if (!formal) continue;
    const { rangeWallMs, medianFixtureOperations } = group;
    if (scheduled !== 10 || attempted !== 10 || !Number.isFinite(medianWallMs) || medianWallMs <= 0 ||
      !Array.isArray(rangeWallMs) || rangeWallMs.length !== 2 || !rangeWallMs.every(count) ||
      rangeWallMs[0] > medianWallMs || rangeWallMs[1] < medianWallMs || !Number.isFinite(medianFixtureOperations) ||
      medianFixtureOperations < 0) {
      throw new Error("Invalid ten-pair timing, range, or operation counts.");
    }
  }
}

function validateTenPairs(cohort) {
  if (!record(cohort) || !expectedKeys(cohort, ["id", "pilot", "groups", "taskOutcomes", "command", "cliVersion", "receiptSha256"]) ||
    cohort.id !== "tenPairs" || cohort.command !== tenPairsCommand || !validPilot(cohort.pilot) ||
    cohort.pilot.sourceRevision !== tenPairsRevision || cohort.pilot.model !== "gpt-6.2-sol" ||
    cohort.pilot.effort !== "xhigh" || cohort.pilot.wallClockCapMs !== 300000 || cohort.pilot.operationCap !== 8 ||
    typeof cohort.cliVersion !== "string" || !/^codex-cli \d[\w.+-]{0,75}$/.test(cohort.cliVersion) ||
    typeof cohort.receiptSha256 !== "string" || !/^[a-f0-9]{64}$/.test(cohort.receiptSha256) ||
    !record(cohort.taskOutcomes) || !expectedKeys(cohort.taskOutcomes, benchmarkTasks)) {
    throw new Error("Invalid ten-pair benchmark protocol data.");
  }
  validateGroups(cohort.groups, true);
  for (const task of benchmarkTasks) {
    if (!matchesWallTimeOutcome(cohort.taskOutcomes[task], cohort.groups[task + "/gui"], cohort.groups[task + "/mcp"])) {
      throw new Error("Invalid ten-pair benchmark threshold decision.");
    }
  }
}

export function validateBenchmarkData(input) {
  if (!record(input) || !expectedKeys(input, ["schemaVersion", "cohorts", "tenPairs"]) ||
    input.schemaVersion !== "3.0" || !Array.isArray(input.cohorts)) {
    throw new Error("Invalid public benchmark data shape.");
  }
  const cohortIds = new Set();
  for (const cohort of input.cohorts) {
    if (!record(cohort) || !expectedKeys(cohort, ["id", "pilot", "groups"]) || cohort.id === "tenPairs" ||
      !Object.hasOwn(benchmarkReceiptNames, cohort.id) || cohortIds.has(cohort.id) || !validPilot(cohort.pilot)) {
      throw new Error("Invalid public benchmark cohort metadata.");
    }
    cohortIds.add(cohort.id);
    validateGroups(cohort.groups);
  }
  if (input.tenPairs !== null) validateTenPairs(input.tenPairs);
  return input;
}

export const benchmarkData = validateBenchmarkData(data);
