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
