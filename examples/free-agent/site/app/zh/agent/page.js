import AgentPage, { agentMetadata } from "../../agent-page.js";

export const metadata = agentMetadata("zh");

export default function Page() {
  return <AgentPage locale="zh" />;
}
