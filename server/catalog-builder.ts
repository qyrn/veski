import type { StreamCatalog } from "../lib/stream-catalog.ts";
import { registerStream } from "./stream-registry.ts";
import type { ParsedVideoInfo, UpstreamFormat } from "./youtube-formats.ts";

function streamPathFor(videoId: string, format: UpstreamFormat): string {
  return `/stream/${registerStream({ videoId, formatId: format.formatId })}`;
}

export function buildStreamCatalog(videoId: string, info: ParsedVideoInfo): StreamCatalog {
  return {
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
  };
}
