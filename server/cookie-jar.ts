import { randomBytes } from "node:crypto";
import { copyFile, mkdir, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const COOKIE_SOURCE = "chrome";
const JAR_MAX_AGE_MS = 30 * 60 * 1000;
const PRIVATE_DIRECTORY_MODE = 0o700;

const jarDirectory = join(process.env.XDG_RUNTIME_DIR ?? join(homedir(), ".cache"), "veski");
const jarPath = join(jarDirectory, "cookies.txt");

export interface CookieRun {
  arguments: string[];
  finish(): Promise<void>;
}

async function jarIsFresh(): Promise<boolean> {
  try {
    const { mtimeMs } = await stat(jarPath);
    return Date.now() - mtimeMs < JAR_MAX_AGE_MS;
  } catch {
    return false;
  }
}

export async function prepareCookieRun(): Promise<CookieRun> {
  await mkdir(jarDirectory, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  if (!(await jarIsFresh())) {
    return {
      arguments: ["--cookies-from-browser", COOKIE_SOURCE, "--cookies", jarPath],
      finish: async () => undefined,
    };
  }
  const runJarPath = join(jarDirectory, `run-${randomBytes(6).toString("hex")}.txt`);
  await copyFile(jarPath, runJarPath);
  return {
    arguments: ["--cookies", runJarPath],
    finish: () => rm(runJarPath, { force: true }),
  };
}
