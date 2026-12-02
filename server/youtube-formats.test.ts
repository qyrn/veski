import { describe, expect, it } from "vitest";
import { type ParsedVideoInfo, parseVideoInfo } from "./youtube-formats.ts";

const EXPIRE_SECONDS = 1_900_000_000;

function rawFormat(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    protocol: "https",
    url: `https://rr1.googlevideo.com/videoplayback?expire=${EXPIRE_SECONDS}&itag=${fields.format_id}`,
    filesize: 1000,
    http_headers: { "User-Agent": "test-agent" },
    ...fields,
  };
}

const videoFormat = (fields: Record<string, unknown>) =>
  rawFormat({
    acodec: "none",
    dynamic_range: "SDR",
    width: 1920,
    height: 1080,
    fps: 60,
    tbr: 2000,
    container: "webm_dash",
    vcodec: "vp9",
    ...fields,
  });

const audioFormat = (fields: Record<string, unknown>) =>
  rawFormat({ vcodec: "none", container: "webm_dash", acodec: "opus", abr: 128, ...fields });

function parseRecorded(rawInfo: unknown): ParsedVideoInfo {
  const info = parseVideoInfo(rawInfo);
  if (info.kind !== "video") throw new Error("expected a recorded video");
  return info;
}

describe("parseVideoInfo", () => {
  it("keeps SDR video-only streams and skips muxed, HDR and DRM ones", () => {
    const info = parseRecorded({
      title: "Clip",
      formats: [
        videoFormat({ format_id: "303" }),
        videoFormat({ format_id: "337", dynamic_range: "HDR10" }),
        videoFormat({ format_id: "999", has_drm: true }),
        rawFormat({ format_id: "18", vcodec: "avc1", acodec: "mp4a.40.2", container: "mp4" }),
        audioFormat({ format_id: "251" }),
      ],
    });
    expect(info.videoFormats.map((format) => format.formatId)).toEqual(["303"]);
    expect(info.videoFormats[0]).toMatchObject({
      mimeType: "video/webm",
      bitrate: 2_000_000,
      expiresAtMs: EXPIRE_SECONDS * 1000,
      headers: { "User-Agent": "test-agent" },
    });
  });

  it("prefers the original language, then Opus, then bitrate, and skips DRC audio", () => {
    const info = parseRecorded({
      formats: [
        videoFormat({ format_id: "303" }),
        audioFormat({ format_id: "251-drc", abr: 300 }),
        audioFormat({ format_id: "140", acodec: "mp4a.40.2", container: "m4a_dash", abr: 130 }),
        audioFormat({ format_id: "251", abr: 128 }),
        audioFormat({ format_id: "251-1", abr: 200, language_preference: -1 }),
      ],
    });
    expect(info.audioFormat.formatId).toBe("251");
  });

  it("keeps the HLS manifest of a recorded video, playable before the DASH streams", () => {
    const info = parseRecorded({
      formats: [
        videoFormat({ format_id: "313" }),
        audioFormat({ format_id: "251" }),
        {
          format_id: "628",
          protocol: "m3u8_native",
          vcodec: "vp09.00.51.08",
          acodec: "none",
          manifest_url: "https://manifest.googlevideo.com/hls_variant.m3u8",
        },
      ],
    });
    expect(info.hlsManifestUrl).toBe("https://manifest.googlevideo.com/hls_variant.m3u8");
    expect(info.videoFormats.map((format) => format.formatId)).toEqual(["313"]);
  });

  it("fails when no separate audio stream exists", () => {
    expect(() => parseVideoInfo({ formats: [videoFormat({ format_id: "303" })] })).toThrow();
  });

  it("hands live streams over as their HLS manifest", () => {
    const info = parseVideoInfo({
      title: "Live",
      live_status: "is_live",
      formats: [
        {
          format_id: "91",
          protocol: "m3u8_native",
          manifest_url: "https://manifest.googlevideo.com/live.m3u8",
        },
      ],
    });
    expect(info).toMatchObject({
      kind: "live",
      manifestUrl: "https://manifest.googlevideo.com/live.m3u8",
    });
  });
});
