import { expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { runInit } from "../src/cli/init.js";

it.each(["public/robots.txt", "app/robots.ts", "app/robots.js", "app/robots.txt", "app/robots.txt/route.ts", "src/app/robots.js"])(
  "respects %s", async (path) => {
    const cwd = await mkdtemp(join(tmpdir(), "policy-"));
    try {
      await mkdir(dirname(join(cwd, path)), { recursive: true });
      await writeFile(join(cwd, path), "original");
      const opts = { cwd, silent: true, withCapabilities: true };
      if (path.startsWith("src/")) {
        await expect(runInit(opts)).rejects.toMatchObject({ code: "src_app_conflict" });
        expect(await readdir(cwd)).toEqual(["src"]);
      } else {
        await runInit(opts);
        const file = join(cwd, "ai-ready.config.mjs");
        const config = await readFile(file, "utf8");
        expect(config).toContain("emit: { robots: false }");
        expect(config).toContain("actions:");
        await runInit(opts);
        await expect(runInit({ ...opts, force: true })).rejects.toMatchObject({ code: "robots_conflict" });
        expect(await readFile(file, "utf8")).toBe(config);
      }
      expect(await readFile(join(cwd, path), "utf8")).toBe("original");
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  },
);

it("refuses to shadow src/app even without robots, but respects an existing root app", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "src-app-"));
  try {
    await mkdir(join(cwd, "src/app"), { recursive: true });
    await writeFile(join(cwd, "src/app/page.tsx"), "original");
    for (const options of [{}, { force: true }, { withCapabilities: true }]) {
      await expect(runInit({ cwd, silent: true, ...options })).rejects.toMatchObject({ code: "src_app_conflict" });
      expect(await readdir(cwd)).toEqual(["src"]);
    }
    await mkdir(join(cwd, "app"));
    await runInit({ cwd, silent: true });
    expect(await readFile(join(cwd, "src/app/page.tsx"), "utf8")).toBe("original");
    expect(await readFile(join(cwd, "ai-ready.config.mjs"), "utf8")).not.toContain("robots: false");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
