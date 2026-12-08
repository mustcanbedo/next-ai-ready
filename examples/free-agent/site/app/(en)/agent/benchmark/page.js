import AgentBenchmarkPage, { agentBenchmarkMetadata } from "../../../agent-benchmark-page.js";

export const metadata = agentBenchmarkMetadata("en");

export default function Page() {
  return <AgentBenchmarkPage locale="en" />;
}
