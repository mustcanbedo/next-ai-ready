// Rebuild the downloadable, reviewed source snapshots when promoting a release.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const source = "e80dad42439c9aac6649e1eb7ac94ca2bfde2658";
const root = fileURLToPath(new URL("../", import.meta.url));
const destination = new URL("../examples/docs-site/public/downloads/", import.meta.url);
const git = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });
const mtime = git("show", "-s", "--format=%cI", source).toString().trim();
const license = git("show", source + ":LICENSE").toString();

const bundles = [
  {
    name: "next-ai-ready-skill",
    args: ["--prefix=next-ai-ready/", "--add-virtual-file=next-ai-ready/LICENSE:" + license, source + ":skills/next-ai-ready"],
  },
  {
    name: "next-ai-ready-catalog-demo",
    args: [
      "--prefix=next-ai-ready-catalog-demo/", source, "LICENSE", "package.json",
      "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json", "packages",
      "examples/ecommerce", "scripts/verify-agent-task.mjs",
    ],
  },
];

mkdirSync(destination, { recursive: true });
const checksums = [];
for (const { name, args } of bundles) {
  const tar = git("archive", "--format=tar", "--mtime=" + mtime, ...args);
  const data = gzipSync(tar, { level: 9 });
  const filename = name + ".tar.gz";
  writeFileSync(new URL(filename, destination), data);
  checksums.push(createHash("sha256").update(data).digest("hex") + "  " + filename);
}
writeFileSync(new URL("SHA256SUMS.txt", destination), checksums.join("\n") + "\n");
