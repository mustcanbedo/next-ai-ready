export const agentPath = "/agent";
export const agentBenchmarkPath = agentPath + "/benchmark";
export const agentPublicPaths = [agentPath, agentBenchmarkPath];

export const benchmarkReceiptNames = {
  initial: "benchmark-pilot.phase-4.json",
  diagnostic: "benchmark-diagnostic.phase-4.json",
  tenPairs: "benchmark-ten-pairs.phase-5.json",
};

export function benchmarkReceiptPath(cohort) {
  return "/downloads/" + benchmarkReceiptNames[cohort];
}
