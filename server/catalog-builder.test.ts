import { describe, expect, it } from "vitest";
import { buildStreamCatalog } from "./catalog-builder.ts";
import { findStream } from "./stream-registry.ts";
import type { ParsedVideoInfo, UpstreamVideoFormat } from "./youtube-formats.ts";
import { BEST_AUDIO_FORMAT_ID } from "./youtube-resolver.ts";

const upstream = {
  url: "https://rr1.googlevideo.com/videoplayback",
  headers: {},
  sizeInBytes: 1000,
  mimeType: "video/webm",
  codec: "vp9",
  availableAtMs: 1_000,
  expiresAtMs: 9_000,
};

const videoFormat: UpstreamVideoFormat = {
  ...upstream,
  formatId: "313",
  width: 3840,
  height: 2160,
  frameRate: 60,
  bitrate: 20_000_000,
  availableAtMs: 4_000,
};

const info: ParsedVideoInfo = {
  kind: "video",
  title: "Clip",
  thumbnailUrl: null,
  videoFormats: [videoFormat],
  audioFormat: { ...upstream, formatId: "251-1", mimeType: "audio/webm", codec: "opus" },
  hlsManifestUrl: "https://manifest.googlevideo.com/hls_variant.m3u8",
  subtitles: [],
  chapters: [],
  storyboard: null,
};

function streamTargetOf(path: string) {
  return findStream(path.replace("/stream/", ""));
}

describe("buildStreamCatalog", () => {
  it("tells when the DASH streams become playable once they are signed", () => {
    const catalog = buildStreamCatalog("aqz-KE-bpKQ", { info, streamsSigned: true });
    expect(catalog.kind === "video" && catalog.dashAvailableAtMs).toBe(4_000);
  });

  it("leaves the DASH start unknown while only the unsigned streams are known", () => {
    const catalog = buildStreamCatalog("aqz-KE-bpKQ", { info, streamsSigned: false });
    expect(catalog.kind === "video" && catalog.dashAvailableAtMs).toBeNull();
  });

  it("asks for the best audio rather than a format id, which changes meaning between runs", () => {
    const catalog = buildStreamCatalog("aqz-KE-bpKQ", { info, streamsSigned: false });
    if (catalog.kind !== "video") throw new Error("expected a recorded video");
    expect(streamTargetOf(catalog.audio.streamPath)?.formatId).toBe(BEST_AUDIO_FORMAT_ID);
    expect(streamTargetOf(catalog.videoOptions[0]?.streamPath ?? "")?.formatId).toBe("313");
  });
});
