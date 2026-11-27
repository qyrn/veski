import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { prepareCookieRun } from "./cookie-jar.ts";

const runFile = promisify(execFile);

const YT_DLP_TIMEOUT_MS = 45_000;
const YT_DLP_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const KEEP_USING_COOKIES_MS = 30 * 60 * 1000;
const BOT_CHECK_PATTERN = /confirm you.re not a bot/i;

let cookiesNeededUntilMs = 0;

function isBotCheck(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const stderr = "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
  return BOT_CHECK_PATTERN.test(`${error.message}\n${stderr}`);
}

async function dumpVideoJson(videoId: string, withCookies: boolean): Promise<unknown> {
  const cookieRun = withCookies ? await prepareCookieRun() : null;
  try {
    return await runYtDlp(videoId, cookieRun?.arguments ?? []);
  } finally {
    await cookieRun?.finish();
  }
}

async function runYtDlp(videoId: string, cookieArguments: string[]): Promise<unknown> {
  const { stdout } = await runFile(
    "yt-dlp",
    [
      "--dump-single-json",
      "--no-warnings",
      "--no-playlist",
      ...cookieArguments,
      "--",
      `https://www.youtube.com/watch?v=${videoId}`,
    ],
    { timeout: YT_DLP_TIMEOUT_MS, maxBuffer: YT_DLP_MAX_OUTPUT_BYTES },
  );
  return JSON.parse(stdout);
}

export async function fetchVideoJson(videoId: string): Promise<unknown> {
  if (Date.now() < cookiesNeededUntilMs) return dumpVideoJson(videoId, true);
  try {
    return await dumpVideoJson(videoId, false);
  } catch (error) {
    if (!isBotCheck(error)) throw error;
    console.warn(`bot check on ${videoId}, retrying with the Chrome session`);
    cookiesNeededUntilMs = Date.now() + KEEP_USING_COOKIES_MS;
    return dumpVideoJson(videoId, true);
  }
}
