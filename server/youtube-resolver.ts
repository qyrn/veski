import { setTimeout as wait } from "node:timers/promises";
import { isBotCheck } from "./failure-kind.ts";
import {
  type ParsedLiveInfo,
  type ParsedVideoInfo,
  parseVideoInfo,
  type UpstreamFormat,
} from "./youtube-formats.ts";
import type { UpstreamSubtitle } from "./youtube-subtitles.ts";
import { fetchVideoJson, fetchVideoJsonWithoutAccount } from "./yt-dlp-runner.ts";

const EXPIRY_SAFETY_MARGIN_MS = 10 * 60 * 1000;
const LAST_ATTEMPT_DELAY_MS = 5000;
export const BEST_AUDIO_FORMAT_ID = "best-audio";

type ResolvedInfo = ParsedVideoInfo | ParsedLiveInfo;

export interface CatalogInfo {
  info: ResolvedInfo;
  streamsSigned: boolean;
}

interface CachedVideoInfo {
  info: ResolvedInfo;
  validUntilMs: number;
}

const cachedInfoByVideoId = new Map<string, CachedVideoInfo>();
const pendingResolutionByVideoId = new Map<string, Promise<ResolvedInfo>>();
const pendingUnsignedByVideoId = new Map<string, Promise<ResolvedInfo>>();

function earliestExpiry(info: ResolvedInfo): number {
  if (info.kind === "live") return info.expiresAtMs;
  const allFormats = [...info.videoFormats, info.audioFormat];
  return Math.min(...allFormats.map((format) => format.expiresAtMs));
}

function dropExpiredEntries(nowMs: number): void {
  for (const [videoId, cached] of cachedInfoByVideoId) {
    if (cached.validUntilMs <= nowMs) cachedInfoByVideoId.delete(videoId);
  }
}

function parseAndCache(videoId: string, videoJson: unknown): ResolvedInfo {
  const info = parseVideoInfo(videoJson);
  const nowMs = Date.now();
  dropExpiredEntries(nowMs);
  cachedInfoByVideoId.set(videoId, {
    info,
    validUntilMs: earliestExpiry(info) - EXPIRY_SAFETY_MARGIN_MS,
  });
  return info;
}

async function runYtDlp(videoId: string): Promise<ResolvedInfo> {
  return parseAndCache(videoId, await fetchVideoJson(videoId, { signStreams: true }));
}

async function runLastAttempt(videoId: string): Promise<ResolvedInfo> {
  console.warn(`Chrome session refused on ${videoId}, last attempt without account`);
  await wait(LAST_ATTEMPT_DELAY_MS);
  const videoJson = await fetchVideoJsonWithoutAccount(videoId, { signStreams: true });
  return parseAndCache(videoId, videoJson);
}

function hasFreshInfo(videoId: string): boolean {
  const cached = cachedInfoByVideoId.get(videoId);
  return cached !== undefined && cached.validUntilMs > Date.now();
}

export function isResolvedOrPending(videoId: string): boolean {
  return hasFreshInfo(videoId) || pendingResolutionByVideoId.has(videoId);
}

function joinOrStartResolution(
  videoId: string,
  start: (videoId: string) => Promise<ResolvedInfo>,
): Promise<ResolvedInfo> {
  const pending = pendingResolutionByVideoId.get(videoId);
  if (pending !== undefined) return pending;
  const resolution = start(videoId).finally(() => pendingResolutionByVideoId.delete(videoId));
  pendingResolutionByVideoId.set(videoId, resolution);
  return resolution;
}

export async function resolveVideo(
  videoId: string,
  { bypassCache }: { bypassCache: boolean } = { bypassCache: false },
): Promise<ResolvedInfo> {
  const cached = cachedInfoByVideoId.get(videoId);
  if (!bypassCache && cached !== undefined && cached.validUntilMs > Date.now()) {
    return cached.info;
  }
  return joinOrStartResolution(videoId, runYtDlp);
}

function resolveWithoutSignatures(videoId: string): Promise<ResolvedInfo> {
  const pending = pendingUnsignedByVideoId.get(videoId);
  if (pending !== undefined) return pending;
  const resolution = fetchVideoJson(videoId, { signStreams: false })
    .then(parseVideoInfo)
    .finally(() => pendingUnsignedByVideoId.delete(videoId));
  pendingUnsignedByVideoId.set(videoId, resolution);
  return resolution;
}

export async function resolveCatalogInfo(videoId: string): Promise<CatalogInfo> {
  const signed = resolveVideo(videoId).then((info) => ({ info, streamsSigned: true }));
  if (hasFreshInfo(videoId)) return signed;
  const unsigned = resolveWithoutSignatures(videoId).then((info) => ({
    info,
    streamsSigned: false,
  }));
  try {
    return await Promise.any([signed, unsigned]);
  } catch {
    return signed.catch(async (error: unknown) => {
      if (!isBotCheck(error)) throw error;
      const info = await joinOrStartResolution(videoId, runLastAttempt);
      return { info, streamsSigned: true };
    });
  }
}

async function resolveRecordedVideo(
  videoId: string,
  options: { bypassCache: boolean },
): Promise<ParsedVideoInfo> {
  const info = await resolveVideo(videoId, options);
  if (info.kind === "live") throw new Error(`${videoId} is a live stream`);
  return info;
}

export async function resolveFormat(
  videoId: string,
  formatId: string,
  options: { bypassCache: boolean },
): Promise<UpstreamFormat> {
  const info = await resolveRecordedVideo(videoId, options);
  const format =
    formatId === BEST_AUDIO_FORMAT_ID
      ? info.audioFormat
      : info.videoFormats.find((candidate) => candidate.formatId === formatId);
  if (format === undefined) throw new Error(`format ${formatId} vanished from ${videoId}`);
  return format;
}

export async function resolveSubtitle(
  videoId: string,
  trackId: string,
  options: { bypassCache: boolean },
): Promise<UpstreamSubtitle> {
  const info = await resolveRecordedVideo(videoId, options);
  const subtitle = info.subtitles.find((candidate) => candidate.trackId === trackId);
  if (subtitle === undefined) throw new Error(`subtitle ${trackId} vanished from ${videoId}`);
  return subtitle;
}
