#!/usr/bin/env node
/**
 * Check the five paths below for unstaged changes relative to the Git index.
 * From examples/docs-site with the workspace CLI built, run:
 *
 *   pnpm run prebuild
 *   pnpm run check:artifacts
 *
 * Prebuild generates the graph and aligns citations. A standalone CLI build
 * can undo that alignment. Verify heading targets on the rendered pages.
 */

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** This list excludes public/sitemap.md and the ignored .next-ai-ready/graph.json. */
const TRACKED = [
  "public/llms.txt",
  "public/llms-full.txt",
  "public/openapi.json",
  "public/tools.json",
  "public/.well-known/ai-plugin.json",
];

const diff = spawnSync("git", ["diff", "--exit-code", "--", ...TRACKED], {
  cwd: ROOT,
  encoding: "utf8",
});

if (diff.status === 0) {
  console.log("[check-artifacts-drift] No unstaged changes in the five checked paths. Heading targets were not checked.");
  process.exit(0);
}

if (diff.status === 1) {
  console.error("[check-artifacts-drift] FAIL: Unstaged changes found in the checked paths.");
  console.error("From examples/docs-site, run `pnpm run prebuild` to regenerate files and align citations. Review the diff before staging. Checked paths:");
  console.error(TRACKED.map((p) => `  ${p}`).join("\n"));
  if (diff.stdout) console.error(diff.stdout.slice(0, 4000));
  process.exit(1);
}

console.error("[check-artifacts-drift] git diff failed:", diff.stderr || diff.error);
process.exit(2);
