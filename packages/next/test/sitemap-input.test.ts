import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { filesystemContentSource } from "@next-ai-ready/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runBuild } from "../src/cli/build.js";
import { graphPath, publicLlmsFullTxtPath, publicLlmsTxtPath, publicSitemapMdPath } from "../src/paths.js";

const site = { name: "Example", baseUrl: "https://docs.test" };
const content = ["**/*.{md,mdx}", "!public/excluded.md"];
let cwd: string;

beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "sitemap-input-"));
  await mkdir(join(cwd, "public"));
});
afterEach(async () => {
  await rm(cwd, { recursive: true, force: true });
});

it.each([false, true])("does not index its own sitemap (explicit filesystem adapter: %s)", async (explicit) => {
  const config = { site, content, ...(explicit ? { contentSource: filesystemContentSource() } : {}) };
  await writeFile(join(cwd, "public/other.md"), "# Other");
  await writeFile(join(cwd, "public/excluded.md"), "# Excluded");
  await writeFile(join(cwd, "sitemap.md"), "# Another sitemap");
  const file = join(cwd, "entry.mdx");
  for (const text of ["First011", "First011", "Edited012", null]) {
    if (text) await writeFile(file, `# Article\n\n${text}`);
    else await rm(file);
    await runBuild({ cwd, config, silent: true });
    const graph = JSON.parse(await readFile(graphPath(cwd), "utf8"));
    expect(Object.keys(graph.routes).sort()).toEqual([
      ...(text ? ["/entry"] : []), "/public/other", "/sitemap",
    ]);
    for (const path of [graphPath, publicLlmsTxtPath, publicLlmsFullTxtPath, publicSitemapMdPath]) {
      const output = await readFile(path(cwd), "utf8");
      expect(output).not.toContain("/public/sitemap");
      for (const marker of ["First011", "Edited012"]) expect(output.includes(marker)).toBe(marker === text);
    }
  }
});

it("keeps a user-managed sitemap as input when emission is off", async () => {
  const path = publicSitemapMdPath(cwd);
  await writeFile(path, "# Managed");
  const config = { site, content, emit: { sitemapMd: false } };
  const result = await runBuild({ cwd, config, silent: true });
  expect(result.filesWritten).not.toContain(path);
  expect(await readFile(path, "utf8")).toBe("# Managed");
  expect(await readFile(publicLlmsFullTxtPath(cwd), "utf8")).toContain("/public/sitemap");
});

it("does not infer a filesystem source from an adapter id, route or trace path", async () => {
  const scan = vi.fn(async () => [
    { route: "/public/sitemap", file: publicSitemapMdPath(cwd), source: "# Virtual" },
  ]);
  const config = { site, content, contentSource: { id: "filesystem", scan } };
  await runBuild({ cwd, config, silent: true });
  expect(scan.mock.calls).toEqual([[{ cwd, patterns: content }]]);
  expect(await readFile(publicLlmsFullTxtPath(cwd), "utf8")).toContain("Virtual");
});

it.each([
  "public/./*.md",
  "public/../public/sitemap.md",
  "content/../public/**/*.md",
])("excludes the output by file but keeps a real page on the same route with %s", async pattern => {
  await mkdir(join(cwd, "content/public"), { recursive: true });
  await writeFile(join(cwd, "content/public/sitemap.md"), "# Real article");
  await writeFile(publicSitemapMdPath(cwd), "# Stale directory");
  const config = { site, content: ["content/public/sitemap.md", pattern] };
  const result = await runBuild({ cwd, config, silent: true });
  expect(result.routes).toBe(1);
  const full = await readFile(publicLlmsFullTxtPath(cwd), "utf8");
  expect(full).toContain("/public/sitemap");
  expect(full).toContain("Real article");
  expect(full).not.toContain("Stale directory");
});
