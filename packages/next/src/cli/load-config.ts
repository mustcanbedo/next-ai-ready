import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { AiReadyConfig } from "@next-ai-ready/core";
import { AiReadyError } from "./errors.js";
import { loadUserModule } from "./load-user-module.js";

const CONFIG_CANDIDATES = ["ai-ready.config.mjs", "ai-ready.config.js", "ai-ready.config.ts"] as const;

export async function findConfigFile(projectRoot: string): Promise<string | null> {
  for (const file of CONFIG_CANDIDATES) {
    if (await fileExists(join(projectRoot, file))) return file;
  }
  return null;
}

/**
 * Locate and load the user's `ai-ready.config.{mjs,js,ts}` from a project root.
 *
 * TypeScript configs load through the package's `jiti` runtime dependency.
 * ESM `.mjs`/`.js` configs continue to use native import.
 */
export async function loadConfig(projectRoot: string): Promise<AiReadyConfig | null> {
  return (await loadConfigWithFile(projectRoot))?.config ?? null;
}

export async function loadConfigWithFile(projectRoot: string) {
  const root = resolve(projectRoot);
  const file = await findConfigFile(root);
  if (!file) return null;
  const config = (await loadUserModule(join(root, file), { default: true })) as AiReadyConfig;
  if (!config || typeof config !== "object") {
    throw new AiReadyError("invalid_config", `${file} must export a config object as its default export.`, [
      "Export `export default defineConfig({ ... })` from your config file.",
    ]);
  }
  return { file, config };
}

async function fileExists(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}
