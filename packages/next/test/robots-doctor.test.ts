import { expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { runDoctor } from "../src/cli/doctor.js";

it.each(["app/robots.ts", "app/robots.js", "src/app/robots.ts", "src/app/robots.txt/route.js", "app/robots.txt"])(
  "reports %s without promising precedence", async (path) => {
    const cwd = await mkdtemp(join(tmpdir(), "policy-"));
    try {
      await writeFile(join(cwd, "ai-ready.config.mjs"), 'export default {site:{name:"Test",baseUrl:"https://example.org"},emit:{robots:false}}');
      await mkdir(dirname(join(cwd, path)), { recursive: true });
      await writeFile(join(cwd, path), "fixture");
      const read = async () => (await runDoctor({ cwd, json: true })).report!.checks.find(c => c.id === "robots-strategy");
      expect(await read()).toMatchObject({ level: "ok", message: expect.stringContaining(path) });
      await mkdir(join(cwd, "public"));
      await writeFile(join(cwd, "public/robots.txt"), "User-agent: *\nAllow: /");
      const dual = await read();
      expect(dual?.level).toBe("warn");
      expect(dual?.message).toContain(path);
      expect(dual?.message).toContain("does not remove");
      expect(dual?.message).not.toContain("Next.js serves");
      if (path.startsWith("src/")) {
        await mkdir(join(cwd, "app"));
        expect(await read()).toBeUndefined();
      }
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  },
);

it.each(["app", "src/app"])("detects multiple robots sources under %s without guessing precedence", async (dir) => {
  const cwd = await mkdtemp(join(tmpdir(), "policy-"));
  try {
    const write = async (path: string, body = "fixture") => {
      await mkdir(dirname(join(cwd, path)), { recursive: true });
      await writeFile(join(cwd, path), body);
    };
    const read = async () => (await runDoctor({ cwd, json: true })).report!.checks;
    await write("ai-ready.config.mjs", 'export default {site:{name:"Test",baseUrl:"https://example.org"},emit:{robots:false}}');
    const text = `${dir}/robots.txt`;
    const meta = `${dir}/robots.ts`;
    const route = `${text}/route.ts`;
    await write(meta);
    await write(text);
    const checkMultiple = async (paths: string[]) => {
      const checks = await read();
      const strategy = checks.filter(c => c.id === "robots-strategy");
      expect(strategy).toHaveLength(1);
      expect(strategy[0]?.level).toBe("warn");
      for (const path of paths) expect(strategy[0]?.message).toContain(path);
      expect(checks.some(c => c.message.includes("only robots source"))).toBe(false);
      return checks;
    };
    await checkMultiple([meta, text]);
    await rm(join(cwd, text));
    await write(route);
    await checkMultiple([meta, route]);
    await rm(join(cwd, meta));
    const single = (await read()).find(c => c.id === "robots-strategy");
    expect(single).toMatchObject({ level: "ok", message: expect.stringContaining(route) });
    await write(meta);
    await write("public/robots.txt", "User-agent: OAI-SearchBot\nDisallow: /");
    const checks = await checkMultiple([meta, route, "public/robots.txt"]);
    expect(checks.find(c => c.id === "robots-ai-bots")?.level).toBe("warn");
    if (dir === "src/app") {
      await write("app/robots.js");
      const root = (await read()).find(c => c.id === "robots-strategy");
      expect(root?.message).toContain("app/robots.js");
      expect(root?.message).not.toContain("src/app");
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
