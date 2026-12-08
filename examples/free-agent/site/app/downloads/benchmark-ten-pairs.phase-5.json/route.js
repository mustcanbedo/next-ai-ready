import { benchmarkData } from "../../../lib/agent-benchmark.js";
import { benchmarkReceiptResponse } from "../../../lib/agent-benchmark-download.js";

export const dynamic = "force-static";
export const runtime = "nodejs";

export function GET() {
  if (!benchmarkData.tenPairs) return Response.json({ error: "not_found" }, { status: 404 });
  return benchmarkReceiptResponse("tenPairs", benchmarkData.tenPairs.receiptSha256);
}
