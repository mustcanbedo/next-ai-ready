import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runDoctor } from "../src/cli/doctor.js";

describe("doctor configuration selection", () => {
  let cwd: string;
  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), "doctor-config-"));
    await writeFile(join(cwd, "package.json"), '{"type":"module"}');
  });
  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true });
  });

  async function put(ext: string, value: string) {
    await writeFile(join(cwd, `ai-ready.config.${ext}`), `export default ${value};`);
  }

  it.each(["ts", "js", "mjs", "js ts", "mjs ts", "mjs js ts"])("reports the selected file for %s", async (files) => {
    const extensions = files.split(" ");
    for (const ext of extensions) await put(ext, `{site: {name: "${ext}", baseUrl: "https://example.com"}}`);
    const { report } = await runDoctor({ cwd, json: true });
    expect(report?.project).toBe(extensions[0]);
    expect(report?.checks[0]).toMatchObject({ level: "ok", message: `Found ai-ready.config.${extensions[0]}` });
  });

  it.each(["ts", "js", "mjs"])("points site.name fixes to the selected %s file", async (ext) => {
    await put(ext, '{site: {baseUrl: "https://example.com"}}');
    const result = await runDoctor({ cwd, score: true, json: true });
    expect(result.actionItems).toContain(`Set \`site.name\` in ai-ready.config.${ext}.`);
    expect(result.report?.actionItems).toEqual(result.actionItems);
  });

  it("lists supported files only when none exists", async () => {
    const result = await runDoctor({ cwd, json: true });
    expect(result.errors).toBe(1);
    expect(result.report?.checks).toHaveLength(1);
    for (const ext of ["mjs", "js", "ts"]) expect(result.diagnostics[0].message).toContain(`ai-ready.config.${ext}`);
    expect(result.actionItems).toEqual(["Run `npx next-ai-ready init` to scaffold a config and route stubs."]);
  });

  it("does not fall back from an invalid higher-priority file", async () => {
    await put("ts", '{site: {name: "ignored"}}');
    await put("mjs", "42");
    await expect(runDoctor({ cwd })).rejects.toMatchObject({ code: "invalid_config" });
  });
});
