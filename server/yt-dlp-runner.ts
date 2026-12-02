import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { jarIsFresh, runWithChromeSession } from "./cookie-jar.ts";
import { isBotCheck } from "./failure-kind.ts";

const runFile = promisify(execFile);

const YT_DLP_TIMEOUT_MS = 45_000;
const YT_DLP_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const KEEP_USING_COOKIES_MS = 30 * 60 * 1000;

const SKIP_SIGNATURES = ["--extractor-args", "youtube:player_skip=js"];

let cookiesNeededUntilMs = 0;

export interface ExtractionOptions {
  signStreams: boolean;
}

function dumpWithChromeSession(videoId: string, options: ExtractionOptions): Promise<unknown> {
  return runWithChromeSession(
    (cookieArguments) => runYtDlp(videoId, cookieArguments, options),
    isBotCheck,
  );
}

async function runYtDlp(
  videoId: string,
  cookieArguments: string[],
  { signStreams }: ExtractionOptions,
): Promise<unknown> {
  const { stdout } = await runFile(
    "yt-dlp",
    [
      "--dump-single-json",
      "--no-warnings",
      "--no-playlist",
      ...(signStreams ? [] : SKIP_SIGNATURES),
      ...cookieArguments,
      "--",
      `https://www.youtube.com/watch?v=${videoId}`,
    ],
    { timeout: YT_DLP_TIMEOUT_MS, maxBuffer: YT_DLP_MAX_OUTPUT_BYTES },
  );
  return JSON.parse(stdout);
}

export async function fetchVideoJson(
  videoId: string,
  options: ExtractionOptions,
): Promise<unknown> {
  if (Date.now() < cookiesNeededUntilMs || (await jarIsFresh())) {
    return dumpWithChromeSession(videoId, options);
  }
  try {
    return await runYtDlp(videoId, [], options);
  } catch (error) {
    if (!isBotCheck(error)) throw error;
    console.warn(`bot check on ${videoId}, retrying with the Chrome session`);
    cookiesNeededUntilMs = Date.now() + KEEP_USING_COOKIES_MS;
    return dumpWithChromeSession(videoId, options);
  }
}
