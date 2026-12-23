import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { botCheckIsRecent, noteBotCheck } from "./bot-check-window.ts";
import { jarIsFresh, runWithChromeSession } from "./cookie-jar.ts";
import { environmentWithDesktop } from "./desktop-environment.ts";
import { isBotCheck } from "./failure-kind.ts";

const runFile = promisify(execFile);

const YT_DLP_TIMEOUT_MS = 45_000;
const YT_DLP_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

const SKIP_SIGNATURES = ["--extractor-args", "youtube:player_skip=js"];

export interface ExtractionOptions {
  signStreams: boolean;
}

async function dumpWithChromeSession(
  videoId: string,
  options: ExtractionOptions,
): Promise<unknown> {
  try {
    return await runWithChromeSession(
      (cookieArguments) => runYtDlp(videoId, cookieArguments, options),
      isBotCheck,
    );
  } catch (error) {
    if (isBotCheck(error)) noteBotCheck();
    throw error;
  }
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
    {
      timeout: YT_DLP_TIMEOUT_MS,
      maxBuffer: YT_DLP_MAX_OUTPUT_BYTES,
      env: await environmentWithDesktop(),
    },
  );
  return JSON.parse(stdout);
}

export async function fetchVideoJsonWithoutAccount(
  videoId: string,
  options: ExtractionOptions,
): Promise<unknown> {
  try {
    return await runYtDlp(videoId, [], options);
  } catch (error) {
    if (isBotCheck(error)) noteBotCheck();
    throw error;
  }
}

export async function fetchVideoJson(
  videoId: string,
  options: ExtractionOptions,
): Promise<unknown> {
  if (botCheckIsRecent() || (await jarIsFresh())) {
    return dumpWithChromeSession(videoId, options);
  }
  try {
    return await fetchVideoJsonWithoutAccount(videoId, options);
  } catch (error) {
    if (!isBotCheck(error)) throw error;
    console.warn(`bot check on ${videoId}, retrying with the Chrome session`);
    return dumpWithChromeSession(videoId, options);
  }
}
