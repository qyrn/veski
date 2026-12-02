import type { LiveCatalog, StreamCatalog } from "../lib/stream-catalog.ts";
import { registerStream } from "./stream-registry.ts";
import { BEST_AUDIO_FORMAT_ID, type CatalogInfo } from "./youtube-resolver.ts";

function streamPathFor(videoId: string, formatId: string): string {
  return `/stream/${registerStream({ videoId, formatId })}`;
}

export function buildStreamCatalog(
  videoId: string,
  { info, streamsSigned }: CatalogInfo,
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
      streamPath: streamPathFor(videoId, format.formatId),
      mimeType: format.mimeType,
      codec: format.codec,
      width: format.width,
      height: format.height,
      frameRate: format.frameRate,
      bitrate: format.bitrate,
    })),
    audio: {
      streamPath: streamPathFor(videoId, BEST_AUDIO_FORMAT_ID),
      mimeType: info.audioFormat.mimeType,
      codec: info.audioFormat.codec,
    },
    hlsManifestUrl: info.hlsManifestUrl,
    dashAvailableAtMs: streamsSigned
      ? Math.max(
          info.audioFormat.availableAtMs,
          ...info.videoFormats.map((format) => format.availableAtMs),
        )
      : null,
    subtitles: info.subtitles.map((subtitle) => ({
      subtitlePath: `/subtitle/${registerStream({ videoId, formatId: subtitle.trackId })}`,
      languageCode: subtitle.languageCode,
      kind: subtitle.kind,
    })),
    chapters: info.chapters,
    storyboard: info.storyboard,
  };
}
