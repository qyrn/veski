import type { LiveCatalog, StreamCatalog } from "../lib/stream-catalog.ts";
import { registerStream } from "./stream-registry.ts";
import type { ParsedLiveInfo, ParsedVideoInfo, UpstreamFormat } from "./youtube-formats.ts";

function streamPathFor(videoId: string, format: UpstreamFormat): string {
  return `/stream/${registerStream({ videoId, formatId: format.formatId })}`;
}

export function buildStreamCatalog(
  videoId: string,
  info: ParsedVideoInfo | ParsedLiveInfo,
): StreamCatalog | LiveCatalog {
  if (info.kind === "live") {
    return {
      kind: "live",
      title: info.title,
      thumbnailUrl: info.thumbnailUrl,
      manifestUrl: info.manifestUrl,
    };
  }
  return {
    kind: "video",
    title: info.title,
    thumbnailUrl: info.thumbnailUrl,
    videoOptions: info.videoFormats.map((format) => ({
      streamPath: streamPathFor(videoId, format),
      mimeType: format.mimeType,
      codec: format.codec,
      width: format.width,
      height: format.height,
      frameRate: format.frameRate,
      bitrate: format.bitrate,
    })),
    audio: {
      streamPath: streamPathFor(videoId, info.audioFormat),
      mimeType: info.audioFormat.mimeType,
      codec: info.audioFormat.codec,
    },
    hlsManifestUrl: info.hlsManifestUrl,
    dashAvailableAtMs: Math.max(
      info.audioFormat.availableAtMs,
      ...info.videoFormats.map((format) => format.availableAtMs),
    ),
    subtitles: info.subtitles.map((subtitle) => ({
      subtitlePath: `/subtitle/${registerStream({ videoId, formatId: subtitle.trackId })}`,
      languageCode: subtitle.languageCode,
      kind: subtitle.kind,
    })),
    chapters: info.chapters,
    storyboard: info.storyboard,
  };
}
