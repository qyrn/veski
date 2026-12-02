import {
  type ParsedLiveInfo,
  type ParsedVideoInfo,
  parseVideoInfo,
  type UpstreamFormat,
} from "./youtube-formats.ts";
import type { UpstreamSubtitle } from "./youtube-subtitles.ts";
import { fetchVideoJson } from "./yt-dlp-runner.ts";

const EXPIRY_SAFETY_MARGIN_MS = 10 * 60 * 1000;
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

async function runYtDlp(videoId: string): Promise<ResolvedInfo> {
  const info = parseVideoInfo(await fetchVideoJson(videoId, { signStreams: true }));
  const nowMs = Date.now();
  dropExpiredEntries(nowMs);
  cachedInfoByVideoId.set(videoId, {
    info,
    validUntilMs: earliestExpiry(info) - EXPIRY_SAFETY_MARGIN_MS,
  });
  return info;
}

function hasFreshInfo(videoId: string): boolean {
  const cached = cachedInfoByVideoId.get(videoId);
  return cached !== undefined && cached.validUntilMs > Date.now();
}

export function isResolvedOrPending(videoId: string): boolean {
  return hasFreshInfo(videoId) || pendingResolutionByVideoId.has(videoId);
}

export async function resolveVideo(
  videoId: string,
  { bypassCache }: { bypassCache: boolean } = { bypassCache: false },
): Promise<ResolvedInfo> {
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
    return signed;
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
