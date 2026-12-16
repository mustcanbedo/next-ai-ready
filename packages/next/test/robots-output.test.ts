import { afterEach, beforeEach, it, expect } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, symlink, link, rm, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { runBuild } from "../src/cli/build.js";

let cwd: string;
let file: string;
beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "robots-"));
  file = join(cwd, "public/robots.txt");
  await mkdir(dirname(file));
});
afterEach(async () => { await rm(cwd, { recursive: true, force: true }); });

function build(robots?: boolean, baseUrl = "https://one.example") {
  return runBuild({ cwd, silent: true, config: {
    site: { name: "Example", baseUrl },
    emit: robots === undefined ? {} : { robots },
    robots: { sitemap: true, aiBots: "allow", extra: ["# custom"] },
  } });
}

it("regenerates only an unchanged owned output", async () => {
  expect((await build(false)).filesWritten).not.toContain(file);
  expect((await build()).filesWritten).toContain(file);
  const original = await readFile(file, "utf8");
  await build();
  expect(await readFile(file, "utf8")).toBe(original);
  await build(true, "https://two.example");
  const updated = await readFile(file, "utf8");
  expect(updated).toContain("Sitemap: https://two.example/sitemap.xml");
  expect(updated).toContain("# custom");
  await writeFile(file, updated + "Disallow: /keep\n");
  expect((await build()).filesWritten).not.toContain(file);
  await expect(build(true)).rejects.toThrow("emit.robots");
  expect(await readFile(file, "utf8")).toBe(updated + "Disallow: /keep\n");
});

it.each(["empty", "manual", "unknown", "symbolic", "hard", "dangling"])("protects %s files", async kind => {
  const other = join(cwd, "policy");
  await writeFile(other, "original");
  if (kind === "empty") await writeFile(file, "");
  if (kind === "manual") await writeFile(file, "Disallow: /private");
  if (kind === "unknown") {
    await build();
    await unlink(join(cwd, ".next-ai-ready/robots.sha256"));
  }
  if (kind === "symbolic") await symlink(other, file);
  if (kind === "dangling") await symlink(other + ".missing", file);
  if (kind === "hard") await link(other, file);
  const bytes = () => readFile(file, "utf8").catch(() => null);
  const before = await bytes();
  for (const setting of [undefined, false]) {
    const result = await build(setting);
    expect(result.filesWritten).not.toContain(file);
    expect(result.filesWritten).toContain(join(cwd, "public/llms.txt"));
  }
  await expect(build(true)).rejects.toThrow("public/robots.txt");
  expect(await bytes()).toBe(before);
  expect(await readFile(other, "utf8")).toBe("original");
});

for (const dir of ["app", "src/app"]) {
  it.each(["robots.ts", "robots.js", "robots.txt", "robots.txt/route.ts", "robots.txt/route.js"])(
    `respects ${dir}/%s with or without a public file`, async name => {
      const route = join(cwd, dir, name);
      await mkdir(dirname(route), { recursive: true });
      await writeFile(route, "original");
      expect((await build()).filesWritten).not.toContain(file);
      await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(build(true)).rejects.toThrow(name);
      await writeFile(file, "private");
      await build(false);
      await build();
      expect(await readFile(file, "utf8")).toBe("private");
      expect(await readFile(route, "utf8")).toBe("original");
    },
  );
}
