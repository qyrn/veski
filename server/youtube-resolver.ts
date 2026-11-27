import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { type ParsedVideoInfo, parseVideoInfo, type UpstreamFormat } from "./youtube-formats.ts";

const runFile = promisify(execFile);

const YT_DLP_TIMEOUT_MS = 45_000;
const YT_DLP_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const EXPIRY_SAFETY_MARGIN_MS = 10 * 60 * 1000;

interface CachedVideoInfo {
  info: ParsedVideoInfo;
  validUntilMs: number;
}

const cachedInfoByVideoId = new Map<string, CachedVideoInfo>();
const pendingResolutionByVideoId = new Map<string, Promise<ParsedVideoInfo>>();

function earliestExpiry(info: ParsedVideoInfo): number {
  const allFormats = [...info.videoFormats, info.audioFormat];
  return Math.min(...allFormats.map((format) => format.expiresAtMs));
}

function dropExpiredEntries(nowMs: number): void {
  for (const [videoId, cached] of cachedInfoByVideoId) {
    if (cached.validUntilMs <= nowMs) cachedInfoByVideoId.delete(videoId);
  }
}

async function runYtDlp(videoId: string): Promise<ParsedVideoInfo> {
  const { stdout } = await runFile(
    "yt-dlp",
    [
      "--dump-single-json",
      "--no-warnings",
      "--no-playlist",
      "--",
      `https://www.youtube.com/watch?v=${videoId}`,
    ],
    { timeout: YT_DLP_TIMEOUT_MS, maxBuffer: YT_DLP_MAX_OUTPUT_BYTES },
  );
  const info = parseVideoInfo(JSON.parse(stdout));
  const nowMs = Date.now();
  dropExpiredEntries(nowMs);
  cachedInfoByVideoId.set(videoId, {
    info,
    validUntilMs: earliestExpiry(info) - EXPIRY_SAFETY_MARGIN_MS,
  });
  return info;
}

export async function resolveVideo(
  videoId: string,
  { bypassCache }: { bypassCache: boolean } = { bypassCache: false },
): Promise<ParsedVideoInfo> {
  const cached = cachedInfoByVideoId.get(videoId);
  if (!bypassCache && cached !== undefined && cached.validUntilMs > Date.now()) {
    return cached.info;
  }
  const pending = pendingResolutionByVideoId.get(videoId);
  if (pending !== undefined) return pending;
  const resolution = runYtDlp(videoId).finally(() => pendingResolutionByVideoId.delete(videoId));
  pendingResolutionByVideoId.set(videoId, resolution);
  return resolution;
}

export async function resolveFormat(
  videoId: string,
  formatId: string,
  options: { bypassCache: boolean },
): Promise<UpstreamFormat> {
  const info = await resolveVideo(videoId, options);
  const format = [...info.videoFormats, info.audioFormat].find(
    (candidate) => candidate.formatId === formatId,
  );
  if (format === undefined) throw new Error(`format ${formatId} vanished from ${videoId}`);
  return format;
}
