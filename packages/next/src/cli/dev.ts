import { lstatSync, readlinkSync, realpathSync, statSync } from "node:fs";
import { scanContent } from "@next-ai-ready/core";
import { dirname, relative, resolve, sep } from "node:path";
import chokidar from "chokidar";
import {
  AI_READY_DIR, publicLlmsTxtPath, publicLlmsFullTxtPath, publicSitemapMdPath,
  publicRobotsTxtPath, publicOpenApiPath, publicToolsJsonPath, publicAiPluginPath,
} from "../paths.js";
import { loadConfig } from "./load-config.js";
import { runBuild } from "./build.js";
import { invalidateGraphCache } from "../runtime/graph-loader.js";
import { invalidateManifestCache } from "../runtime/manifest-loader.js";

export interface DevOptions {
  cwd?: string;
  silent?: boolean;
}

const IGNORED_DIRS = new Set(["node_modules", ".next", "dist", AI_READY_DIR, ".git"]);

/**
 * Watch content globs and rebuild AI artifacts on change (R-07).
 * Also invalidates in-process graph/manifest caches (N-11).
 */
export async function runDev(opts: DevOptions = {}): Promise<void> {
  const cwd = resolve(opts.cwd ?? process.cwd());
  const config = await loadConfig(cwd);
  if (!config) {
    throw new Error("[next-ai-ready] No ai-ready.config found. Run `next-ai-ready init` first.");
  }

  const log = (msg: string) => {
    if (!opts.silent) console.log(`[next-ai-ready] ${msg}`);
  };

  let building = false;
  let pending = false;

  const rebuild = async () => {
    if (building) {
      pending = true;
      return;
    }
    building = true;
    try {
      do {
        pending = false;
        invalidateGraphCache();
        invalidateManifestCache();
        const result = await runBuild({ cwd, silent: opts.silent });
        log(`rebuilt — ${result.routes} routes, ${result.actions} actions`);
      } while (pending);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[next-ai-ready] rebuild failed: ${message}`);
    } finally {
      building = false;
    }
  };

  const patterns = config.content ?? [
    "app/**/*.{md,mdx}",
    "content/**/*.{md,mdx}",
    "src/app/**/*.{md,mdx}",
    "src/content/**/*.{md,mdx}",
  ];
  // Chokidar 4 watches paths, not globs. Watch from the project root so
  // even a previously absent src/content directory can appear. Only the
  // build scanner decides which files match (including braces and negation).
  const literals: string[] = [];
  const roots = patterns.filter(p => !p.startsWith("!")).map(pattern => {
    const parts = pattern.split("/");
    const wildcard = parts.findIndex(part => /[*?{[(]/.test(part));
    if (wildcard < 0) literals.push(pattern);
    return resolve(cwd, ...parts.slice(0, wildcard < 0 ? parts.length : wildcard));
  });
  const outputs = new Set([
    publicLlmsTxtPath(cwd), publicLlmsFullTxtPath(cwd),
    publicRobotsTxtPath(cwd), publicOpenApiPath(cwd), publicToolsJsonPath(cwd), publicAiPluginPath(cwd),
  ]);
  if (config.emit?.sitemapMd !== false) outputs.add(publicSitemapMdPath(cwd));
  const excluded = (absolute: string) =>
    relative(cwd, absolute).split(sep).some(part => IGNORED_DIRS.has(part)) || outputs.has(absolute);
  const watchers = [chokidar.watch(".", {
    cwd,
    ignoreInitial: true,
    followSymlinks: false,
    ignored(path) {
      const absolute = resolve(cwd, path);
      if (excluded(absolute)) return true;
      return absolute !== cwd && !roots.some(root =>
        absolute === root || absolute.startsWith(root + sep) || root.startsWith(absolute + sep));
    },
  })];
  // Keep the parent watched when an explicit file is absent or removed.
  // Follow file symlinks only here, without descending into sibling directories.
  const links = new Map<string, Set<string>>();
  const managed = new Set<string>();
  const targets = new Map<string, string>();
  const targetWatches = new Map<string, ReturnType<typeof chokidar.watch>>();
  // File notifications can arrive after the initial scan or twice for one
  // edit. Compare only explicit link targets, without using access time.
  const versions = new Map<string, string>();
  const version = (path: string) => {
    const stat = statSync(path, { bigint: true, throwIfNoEntry: false });
    return stat ? `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}` : "";
  };
  const linkTarget = (file: string) => {
    try {
      if (!lstatSync(file).isSymbolicLink()) return;
      const target = resolve(dirname(file), readlinkSync(file));
      if (!target.startsWith(cwd + sep) || excluded(target)) return;
      const canonical = resolve(realpathSync(cwd), relative(cwd, target));
      if (realpathSync(target) === canonical && lstatSync(target).isFile()) {
        return { target, current: version(target) };
      }
    } catch {
      // Leave missing or inaccessible files to the ordinary literal watch.
    }
  };
  // The root watcher reports link replacements. Share one shallow parent
  // watch per target until its last explicit link moves away.
  const refreshLink = (file: string) => {
    const previous = targets.get(file);
    const next = linkTarget(file);
    const target = next?.target;
    if (previous === target) return;
    if (previous) {
      const group = links.get(previous)!;
      group.delete(file);
      if (!group.size) {
        links.delete(previous);
        versions.delete(previous);
        void targetWatches.get(previous)!.close();
        targetWatches.delete(previous);
      }
      targets.delete(file);
    }
    if (!next || !target) return;
    targets.set(file, target);
    if (!links.has(target)) {
      links.set(target, new Set());
      versions.set(target, next.current);
      const parent = dirname(target);
      const watcher = chokidar.watch(parent, {
        cwd, depth: 0, ignoreInitial: true, followSymlinks: false,
        ignored(path, stats) {
          const absolute = resolve(cwd, path);
          return absolute !== parent && (absolute !== target || !!stats?.isDirectory());
        },
      });
      targetWatches.set(target, watcher);
      if (managed.has(file)) listen(watcher);
    }
    links.get(target)!.add(file);
  };
  if (literals.length) {
    const files = new Set(literals.map(path => resolve(cwd, path)));
    for (const file of [...files]) {
      if (excluded(file) || !file.startsWith(cwd + sep)) continue;
      refreshLink(file);
      const target = targets.get(file);
      if (target) {
        managed.add(file);
        versions.set(file, versions.get(target)!);
        files.delete(file);
      }
    }
    const parents = new Set([...files].map(dirname));
    if (parents.size) watchers.push(chokidar.watch([...parents], {
      cwd,
      depth: 0,
      ignoreInitial: true,
      ignored(path, stats) {
        const absolute = resolve(cwd, path);
        if (excluded(absolute)) return true;
        return !parents.has(absolute) && (!files.has(absolute) || !!stats?.isDirectory());
      },
    }));
  }

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const scan = async () => new Set((await scanContent({ cwd, patterns })).map(file => file.absPath));
  let known = new Set<string>();
  let changes = new Set<string>();
  const flush = async () => {
    const batch = changes;
    changes = new Set();
    try {
      const current = await scan();
      // Removed files are absent from the new scan.
      const relevant = [...batch].some(path => known.has(path) || current.has(path));
      for (const path of batch) {
        if (current.has(path)) known.add(path);
        else known.delete(path);
      }
      if (!stopped && relevant) await rebuild();
    } catch (error) {
      console.error("[next-ai-ready] content scan failed:", error);
    }
  };
  function listen(watcher: ReturnType<typeof chokidar.watch>) {
    watcher.on("error", error => console.error("[next-ai-ready] watch failed:", error));
    watcher.on("add", schedule).on("change", schedule).on("unlink", schedule);
  }
  const schedule = (path: string) => {
    const absolute = resolve(cwd, path);
    if (managed.has(absolute)) refreshLink(absolute);
    for (const item of [absolute, ...(links.get(absolute) ?? [])]) {
      if (versions.has(item)) {
        try {
          const current = version(item);
          if (current === versions.get(item)) continue;
          versions.set(item, current);
        } catch {
          // Let the normal scanner report inaccessible files.
        }
      }
      changes.add(item);
    }
    if (!changes.size) return;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), 250);
  };

  try {
    await Promise.all([...watchers, ...targetWatches.values()].map(watcher => new Promise<void>((ready, reject) => {
      watcher.once("error", reject);
      watcher.once("ready", () => {
        watcher.off("error", reject);
        listen(watcher);
        ready();
      });
    })));
    known = await scan();
    await rebuild();
    log(`watching ${patterns.join(", ")} — Ctrl+C to stop`);
    await new Promise<void>(done => process.once("SIGINT", done));
  } finally {
    stopped = true;
    clearTimeout(timer);
    await Promise.all([...watchers, ...targetWatches.values()].map(watcher => watcher.close()));
    log("stopped");
  }
}
