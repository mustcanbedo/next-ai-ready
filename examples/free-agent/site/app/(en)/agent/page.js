import AgentPage, { agentMetadata } from "../../agent-page.js";

export const metadata = agentMetadata("en");

export default function Page() {
  return <AgentPage locale="en" />;
}
