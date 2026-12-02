import type { Chapter, Storyboard } from "../lib/stream-catalog.ts";
import { isJsonObject, type JsonObject, readNumber, readString } from "./json-reading.ts";
import { parseChapters, parseLargestStoryboard } from "./youtube-extras.ts";
import { parseSubtitleTracks, type UpstreamSubtitle } from "./youtube-subtitles.ts";

export interface UpstreamFormat {
  formatId: string;
  url: string;
  headers: Record<string, string>;
  sizeInBytes: number;
  mimeType: string;
  codec: string;
  availableAtMs: number;
  expiresAtMs: number;
}

export interface UpstreamVideoFormat extends UpstreamFormat {
  width: number;
  height: number;
  frameRate: number;
  bitrate: number;
}

export interface ParsedVideoInfo {
  kind: "video";
  title: string;
  thumbnailUrl: string | null;
  videoFormats: UpstreamVideoFormat[];
  audioFormat: UpstreamFormat;
  hlsManifestUrl: string | null;
  subtitles: UpstreamSubtitle[];
  chapters: Chapter[];
  storyboard: Storyboard | null;
}

export interface ParsedLiveInfo {
  kind: "live";
  title: string;
  thumbnailUrl: string | null;
  manifestUrl: string;
  expiresAtMs: number;
}

const DEFAULT_URL_LIFETIME_MS = 60 * 60 * 1000;

function readHeaders(source: JsonObject): Record<string, string> {
  const rawHeaders = source.http_headers;
  if (!isJsonObject(rawHeaders)) return {};
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(rawHeaders)) {
    if (typeof value === "string") headers[name] = value;
  }
  return headers;
}

function readExpiry(url: string): number {
  const expireParameter = new URL(url).searchParams.get("expire");
  const expireSeconds = expireParameter === null ? Number.NaN : Number(expireParameter);
  return Number.isFinite(expireSeconds)
    ? expireSeconds * 1000
    : Date.now() + DEFAULT_URL_LIFETIME_MS;
}

function mimeTypeFor(container: string, kind: "video" | "audio"): string | null {
  if (container === "webm_dash") return `${kind}/webm`;
  if (container === "mp4_dash" || container === "m4a_dash") return `${kind}/mp4`;
  return null;
}

function parseCommonFields(raw: JsonObject, kind: "video" | "audio"): UpstreamFormat | null {
  const formatId = readString(raw, "format_id");
  const url = readString(raw, "url");
  const sizeInBytes = readNumber(raw, "filesize");
  const container = readString(raw, "container");
  const codec = readString(raw, kind === "video" ? "vcodec" : "acodec");
  if (formatId === null || url === null || sizeInBytes === null || container === null) return null;
  if (codec === null || codec === "none") return null;
  if (readString(raw, "protocol") !== "https" || raw.has_drm === true) return null;
  const mimeType = mimeTypeFor(container, kind);
  if (mimeType === null) return null;
  return {
    formatId,
    url,
    headers: readHeaders(raw),
    sizeInBytes,
    mimeType,
    codec,
    availableAtMs: (readNumber(raw, "available_at") ?? 0) * 1000,
    expiresAtMs: readExpiry(url),
  };
}

function parseVideoFormat(raw: JsonObject): UpstreamVideoFormat | null {
  if (readString(raw, "acodec") !== "none") return null;
  if (readString(raw, "dynamic_range") !== "SDR") return null;
  const common = parseCommonFields(raw, "video");
  const width = readNumber(raw, "width");
  const height = readNumber(raw, "height");
  if (common === null || width === null || height === null) return null;
  return {
    ...common,
    width,
    height,
    frameRate: readNumber(raw, "fps") ?? 30,
    bitrate: Math.round((readNumber(raw, "tbr") ?? 0) * 1000),
  };
}

interface RankedAudioFormat {
  format: UpstreamFormat;
  languagePreference: number;
  isOpus: boolean;
  averageBitrate: number;
}

function parseAudioFormat(raw: JsonObject): RankedAudioFormat | null {
  if (readString(raw, "vcodec") !== "none") return null;
  if (readString(raw, "format_id")?.endsWith("-drc")) return null;
  const format = parseCommonFields(raw, "audio");
  if (format === null) return null;
  return {
    format,
    languagePreference: readNumber(raw, "language_preference") ?? 0,
    isOpus: format.codec === "opus",
    averageBitrate: readNumber(raw, "abr") ?? 0,
  };
}

function pickBestAudio(candidates: RankedAudioFormat[]): UpstreamFormat | null {
  const ranked = [...candidates].sort(
    (first, second) =>
      second.languagePreference - first.languagePreference ||
      Number(second.isOpus) - Number(first.isOpus) ||
      second.averageBitrate - first.averageBitrate,
  );
  return ranked[0]?.format ?? null;
}

function findHlsManifestUrl(rawFormats: unknown[]): string | null {
  for (const rawFormat of rawFormats) {
    if (!isJsonObject(rawFormat) || readString(rawFormat, "protocol") !== "m3u8_native") continue;
    const manifestUrl = readString(rawFormat, "manifest_url");
    if (manifestUrl !== null) return manifestUrl;
  }
  return null;
}

function parseLiveInfo(rawInfo: JsonObject, rawFormats: unknown[]): ParsedLiveInfo {
  const manifestUrl = findHlsManifestUrl(rawFormats);
  if (manifestUrl === null) throw new Error("live stream has no HLS manifest");
  return {
    kind: "live",
    title: readString(rawInfo, "title") ?? "",
    thumbnailUrl: readString(rawInfo, "thumbnail"),
    manifestUrl,
    expiresAtMs: Date.now() + DEFAULT_URL_LIFETIME_MS,
  };
}

export function parseVideoInfo(rawInfo: unknown): ParsedVideoInfo | ParsedLiveInfo {
  if (!isJsonObject(rawInfo) || !Array.isArray(rawInfo.formats)) {
    throw new Error("yt-dlp returned no format list");
  }
  if (readString(rawInfo, "live_status") === "is_live") {
    return parseLiveInfo(rawInfo, rawInfo.formats);
  }
  const videoFormats: UpstreamVideoFormat[] = [];
  const audioCandidates: RankedAudioFormat[] = [];
  for (const rawFormat of rawInfo.formats) {
    if (!isJsonObject(rawFormat)) continue;
    const videoFormat = parseVideoFormat(rawFormat);
    if (videoFormat !== null) videoFormats.push(videoFormat);
    const audioCandidate = parseAudioFormat(rawFormat);
    if (audioCandidate !== null) audioCandidates.push(audioCandidate);
  }
  const audioFormat = pickBestAudio(audioCandidates);
  if (videoFormats.length === 0 || audioFormat === null) {
    throw new Error("no separate audio and video streams available");
  }
  return {
    kind: "video",
    title: readString(rawInfo, "title") ?? "",
    thumbnailUrl: readString(rawInfo, "thumbnail"),
    videoFormats,
    audioFormat,
    hlsManifestUrl: findHlsManifestUrl(rawInfo.formats),
    subtitles: parseSubtitleTracks(rawInfo),
    chapters: parseChapters(rawInfo),
    storyboard: parseLargestStoryboard(rawInfo.formats),
  };
}
