import { mkdir, mkdtemp, readFile, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { expect, it, vi } from "vitest";
import { runDev } from "../src/cli/dev.js";

it.each([
  { name: "defaults", content: undefined, file: "src/app/docs/page.mdx" },
  { name: "negation", content: ["**/*.{md,mdx}", "!private/**", "!public/**"], file: "content/new.md" },
  { name: "literal", content: ["content/new.md"], file: "content/new.md" },
  { name: "sibling", content: ["../shared/article.md"], file: "../shared/article.md" },
  { name: "sibling cold", content: ["../shared/article.md"], file: "../shared/article.md" },
  { name: "shared link", content: ["content/entry.mdx", "content/other.mdx"], file: "assets/real.md" },
  { name: "file link", content: ["content/entry.mdx"], file: "assets/real.md" },
])("dev follows $name", async ({ name, content, file }) => {
  const fixture = await mkdtemp(join(tmpdir(), "dev-watch-"));
  const cwd = join(fixture, "project");
  await mkdir(cwd);
  const config = { site: { name: "Test", baseUrl: "https://example.org" }, content };
  await writeFile(join(cwd, "ai-ready.config.mjs"), "export default " + JSON.stringify(config));
  const put = async (path: string, body: string) => {
    await mkdir(dirname(join(cwd, path)), { recursive: true });
    await writeFile(join(cwd, path), "# Example\n\n" + body);
  };
  const linked = name === "file link" || name === "shared link";
  const existing = name === "sibling" || linked;
  if (name === "sibling cold") await mkdir(join(fixture, "shared"));
  if (existing) await put(file, "OriginalMarker");
  if (linked) {
    await mkdir(join(cwd, "content"));
    await symlink("../assets/real.md", join(cwd, "content/entry.mdx"));
    if (name === "shared link") await symlink("../assets/real.md", join(cwd, "content/other.mdx"));
  }
  const full = join(cwd, "public/llms-full.txt");
  const read = () => readFile(full, "utf8");
  const previous = new Set(process.rawListeners("SIGINT"));
  const stop = () => process.rawListeners("SIGINT").find(fn => !previous.has(fn));
  const session = runDev({ cwd, silent: true });
  const wait = { timeout: 3500 };
  try {
    await vi.waitFor(() => expect(stop()).toBeDefined(), wait);
    if (existing) {
      expect(await read()).toContain("OriginalMarker");
      const initial = (await stat(full)).mtimeMs;
      await delay(650);
      expect((await stat(full)).mtimeMs).toBe(initial);
    }
    await put(file, "FirstMarker");
    await vi.waitFor(async () => expect(await read()).toContain("FirstMarker"), wait);
    await put(file, "SecondMarker");
    await vi.waitFor(async () => expect(await read()).toContain("SecondMarker"), wait);
    expect(await read()).not.toContain("FirstMarker");
    const time = (await stat(full)).mtimeMs;
    await put("../shared/other.md", "Excluded");
    await put("../shared/nested/article.md", "Excluded");
    await put("private/no.md", "Excluded");
    await put("content/dist/no.md", "Excluded");
    await put("public/sitemap.md", "Output");
    await delay(800);
    expect((await stat(full)).mtimeMs).toBe(time);
    if (linked) {
      await put("assets/unrelated.md", "Unrelated");
      await put("assets/nested/real.md", "Unrelated");
      await delay(650);
      expect((await stat(full)).mtimeMs).toBe(time);
    }
    await rm(join(cwd, file));
    await vi.waitFor(async () => expect(await read()).not.toContain("SecondMarker"), wait);
    if (existing) {
      const graph = () => readFile(join(cwd, ".next-ai-ready/graph.json"), "utf8");
      expect(await graph()).not.toContain("SecondMarker");
      await put(file, "SecondMarker");
      await vi.waitFor(async () => expect(await read()).toContain("SecondMarker"), wait);
      expect(await graph()).toContain("SecondMarker");
      await put(file, "RestoredEdit");
      await vi.waitFor(async () => expect(await read()).toContain("RestoredEdit"), wait);
      expect(await graph()).toContain("RestoredEdit");
      expect(await graph()).not.toContain("SecondMarker");
      if (linked) {
        const next = "alternate/new.md";
        await put(next, "NewTarget");
        await symlink("../" + next, join(cwd, "content/temp"));
        await rename(join(cwd, "content/temp"), join(cwd, "content/entry.mdx"));
        await vi.waitFor(async () => expect(await read()).toContain("NewTarget"), wait);
        await put(next, "NewEdit");
        await vi.waitFor(async () => expect(await read()).toContain("NewEdit"), wait);
        expect(await graph()).toContain("NewEdit");
        const changed = (await stat(full)).mtimeMs;
        await put(file, "OldEdit");
        if (name === "shared link") {
          await vi.waitFor(async () => expect(await read()).toContain("OldEdit"), wait);
        } else {
          await delay(750);
          expect((await stat(full)).mtimeMs).toBe(changed);
          expect(await graph()).not.toContain("OldEdit");
        }
        expect(await read()).toContain("NewEdit");
      }
    }
  } finally {
    stop()?.call(process, "SIGINT");
    await session;
    await rm(fixture, { recursive: true, force: true });
  }
});

it.each([
  { name: "literal", content: ["public/sitemap.md"], emit: false, refresh: true },
  { name: "wide", content: ["**/*.md"], emit: false, refresh: true },
  { name: "excluded", content: ["**/*.md", "!public/sitemap.md"], emit: false, refresh: false },
  { name: "unmatched", content: ["content/**/*.md"], emit: false, refresh: false },
  { name: "generated", content: ["**/*.md"], emit: true, refresh: false },
  { name: "default", content: ["**/*.md"], emit: undefined, refresh: false },
])("dev sitemap: $name", async ({ content, emit, refresh }) => {
  const cwd = await mkdtemp(join(tmpdir(), "dev-sitemap-"));
  const file = join(cwd, "public/sitemap.md");
  const full = join(cwd, "public/llms-full.txt");
  const graph = join(cwd, ".next-ai-ready/graph.json");
  const config = { site: { name: "Test", baseUrl: "https://example.org" }, content, emit: { sitemapMd: emit } };
  await mkdir(dirname(file));
  if (emit === false) await writeFile(file, "# Manual\n\nBeforeEdit");
  await writeFile(join(cwd, "ai-ready.config.mjs"), "export default " + JSON.stringify(config));
  const previous = new Set(process.rawListeners("SIGINT"));
  const stop = () => process.rawListeners("SIGINT").find(fn => !previous.has(fn));
  const session = runDev({ cwd, silent: true });
  try {
    await vi.waitFor(() => expect(stop()).toBeDefined(), { timeout: 3500 });
    const initial = (await stat(full)).mtimeMs;
    expect((await readFile(full, "utf8")).includes("BeforeEdit")).toBe(refresh);
    await writeFile(file, "# Manual\n\nAfterEdit");
    if (refresh) {
      await vi.waitFor(async () => expect(await readFile(full, "utf8")).toContain("AfterEdit"), { timeout: 3500 });
    }
    await delay(750);
    if (!refresh) expect((await stat(full)).mtimeMs).toBe(initial);
    for (const path of [graph, full]) {
      const body = await readFile(path, "utf8");
      expect(body.includes("AfterEdit")).toBe(refresh);
      expect(body).not.toContain("BeforeEdit");
    }
    expect(await readFile(file, "utf8")).toBe("# Manual\n\nAfterEdit");
  } finally {
    stop()?.call(process, "SIGINT");
    await session;
    await rm(cwd, { recursive: true, force: true });
  }
});
