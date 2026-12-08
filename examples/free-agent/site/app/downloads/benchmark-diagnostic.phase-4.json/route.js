import { benchmarkReceiptResponse } from "../../../lib/agent-benchmark-download.js";

export const dynamic = "force-static";
export const runtime = "nodejs";

export function GET() {
  return benchmarkReceiptResponse("diagnostic");
}
