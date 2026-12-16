import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { AI_READY_DIR, publicRobotsTxtPath } from "../paths.js";

async function inspect(path: string) {
  try {
    return await lstat(path, { bigint: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return null;
    throw error;
  }
}

async function routeSource(cwd: string) {
  const dir = (await stat(join(cwd, "app")).catch(() => null))?.isDirectory() ? "app" : "src/app";
  const extensions = ["ts", "js", "tsx", "jsx"];
  for (const path of ["robots.txt", ...extensions.flatMap(ext => [`robots.${ext}`, `robots.txt/route.${ext}`])]) {
    const info = await inspect(join(cwd, dir, path));
    if (info && !info.isDirectory()) return `${dir}/${path}`;
  }
}

// Bind the private receipt to this exact file and its bytes. A copied comment
// or an old installation without a receipt is not proof of ownership.
async function identity(path: string) {
  const file = await inspect(path);
  if (!file?.isFile() || file.nlink !== 1n || !file.size) return null;
  const digest = createHash("sha256").update(await readFile(path)).digest("hex");
  return [file.dev, file.ino, file.ctimeNs, digest].join(":");
}

export async function planRobots(cwd: string, emit: boolean | undefined, log: (message: string) => void) {
  const path = publicRobotsTxtPath(cwd);
  const receipt = join(cwd, AI_READY_DIR, "robots.sha256");
  const route = await routeSource(cwd);
  const existing = await inspect(path);
  const dual = route && existing;
  const guidance = "Back up rules and sitemaps, choose one source and verify /robots.txt. " +
    "Set emit.robots to false to manage it yourself, or move conflicting sources aside before retrying. " +
    "Disabling writes does not remove existing files.";
  function skip(reason: string) {
    const message = `Skipped public/robots.txt: ${reason}. ${guidance}`;
    if (emit === true) throw new Error(message);
    log(message);
    return null;
  }
  if (dual) return skip(`both ${route} and public/robots.txt exist`);
  if (emit === false) return null;
  if (route) return skip(`found ${route}`);
  if ((await inspect(dirname(path)))?.isSymbolicLink()) return skip("public is a symbolic link");
  const marker = await inspect(receipt);
  if (marker && (!marker.isFile() || marker.nlink !== 1n)) return skip("unsafe ownership receipt");
  const prior = existing && await identity(path);
  if (existing && (!prior || !marker || await readFile(receipt, "utf8").catch(() => null) !== prior)) {
    return skip("existing file is modified, linked or has unknown ownership");
  }

  return async (text: string) => {
    await mkdir(dirname(path), { recursive: true });
    if (existing) {
      const tmp = path + "." + randomUUID();
      await writeFile(tmp, text, { flag: "wx" });
      try {
        if (await identity(path) !== prior) return skip("file changed during build");
        await rename(tmp, path);
      } finally {
        await unlink(tmp).catch(() => undefined);
      }
    } else {
      await writeFile(path, text, { flag: "wx" });
    }
    const id = await identity(path);
    if (id && id.endsWith(":" + createHash("sha256").update(text).digest("hex"))) {
      const tmp = receipt + "." + randomUUID();
      await writeFile(tmp, id, { flag: "wx" });
      await rename(tmp, receipt);
    }
    return path;
  };
}
