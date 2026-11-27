import { randomBytes } from "node:crypto";
import { copyFile, mkdir, rename, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const COOKIE_SOURCE = "chrome";
const JAR_MAX_AGE_MS = 30 * 60 * 1000;
const PRIVATE_DIRECTORY_MODE = 0o700;

const jarDirectory = join(process.env.XDG_RUNTIME_DIR ?? join(homedir(), ".cache"), "veski");
const jarPath = join(jarDirectory, "cookies.txt");

let browserReads: Promise<unknown> = Promise.resolve();

type CookieCommand<Result> = (cookieArguments: string[]) => Promise<Result>;

export async function jarIsFresh(): Promise<boolean> {
  try {
    const { mtimeMs } = await stat(jarPath);
    return Date.now() - mtimeMs < JAR_MAX_AGE_MS;
  } catch {
    return false;
  }
}

function runFilePath(): string {
  return join(jarDirectory, `run-${randomBytes(6).toString("hex")}.txt`);
}

async function runWithSavedJar<Result>(command: CookieCommand<Result>): Promise<Result> {
  const runJarPath = runFilePath();
  await copyFile(jarPath, runJarPath);
  try {
    return await command(["--cookies", runJarPath]);
  } finally {
    await rm(runJarPath, { force: true });
  }
}

async function runWithBrowserCookies<Result>(command: CookieCommand<Result>): Promise<Result> {
  const freshJarPath = runFilePath();
  try {
    const result = await command([
      "--cookies-from-browser",
      COOKIE_SOURCE,
      "--cookies",
      freshJarPath,
    ]);
    await rename(freshJarPath, jarPath);
    return result;
  } finally {
    await rm(freshJarPath, { force: true });
  }
}

function oneBrowserReadAtATime<Result>(task: () => Promise<Result>): Promise<Result> {
  const queued = browserReads.then(task, task);
  browserReads = queued.catch(() => undefined);
  return queued;
}

export async function runWithChromeSession<Result>(
  command: CookieCommand<Result>,
  isRejectedSession: (error: unknown) => boolean,
): Promise<Result> {
  await mkdir(jarDirectory, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  if (await jarIsFresh()) {
    try {
      return await runWithSavedJar(command);
    } catch (error) {
      if (!isRejectedSession(error)) throw error;
      await rm(jarPath, { force: true });
    }
  }
  return oneBrowserReadAtATime(async () =>
    (await jarIsFresh()) ? runWithSavedJar(command) : runWithBrowserCookies(command),
  );
}
