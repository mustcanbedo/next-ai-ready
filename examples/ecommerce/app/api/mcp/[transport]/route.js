import "../../../../actions/index.mjs";
import { createAiReadyMcpHandler } from "next-ai-ready/handlers/mcp";

const handler = await createAiReadyMcpHandler({ resources: false });

async function handleStreamableHttp(request, { params }) {
  const { transport } = await params;
  if (transport !== "mcp") return new Response(null, { status: 404 });
  return handler(request);
}

export { handleStreamableHttp as POST, handleStreamableHttp as GET, handleStreamableHttp as DELETE };
export const runtime = "nodejs";
