import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { benchmarkReceiptNames } from "./agent-routes.js";

export async function benchmarkReceiptResponse(cohort, expectedSha256) {
  const filename = benchmarkReceiptNames[cohort];
  const receipt = await readFile(join(process.cwd(), "lib", filename));
  if (expectedSha256 && createHash("sha256").update(receipt).digest("hex") !== expectedSha256) {
    throw new Error("The benchmark receipt differs from its verified summary.");
  }
  return new Response(receipt, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="' + filename + '"',
    },
  });
}
