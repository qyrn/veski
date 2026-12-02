import { describe, expect, it } from "vitest";
import type { VideoStreamOption } from "./stream-catalog.ts";
import { type DecodingVerdict, rankPlayableVideoOptions } from "./video-format-choice.ts";

function option(codec: string, height: number, frameRate = 30): VideoStreamOption {
  return {
    streamPath: `/stream/${codec}-${height}-${frameRate}`,
    mimeType: "video/webm",
    codec,
    width: Math.round((height * 16) / 9),
    height,
    frameRate,
    bitrate: 1000,
  };
}

const smoothEverywhere: DecodingVerdict = { supported: true, smooth: true, powerEfficient: false };

describe("rankPlayableVideoOptions", () => {
  it("ranks by resolution, then frame rate", async () => {
    const ranked = await rankPlayableVideoOptions(
      [option("vp9", 1080, 60), option("vp9", 2160, 30), option("vp9", 2160, 60)],
      async () => smoothEverywhere,
    );
    expect(ranked.map((candidate) => candidate.streamPath)).toEqual([
      "/stream/vp9-2160-60",
      "/stream/vp9-2160-30",
      "/stream/vp9-1080-60",
    ]);
  });

  it("drops streams decoded in software that the browser finds jerky", async () => {
    const ranked = await rankPlayableVideoOptions(
      [option("av01.0.13M.08", 2160), option("vp9", 1440)],
      async (candidate) => ({ ...smoothEverywhere, smooth: !candidate.codec.startsWith("av01") }),
    );
    expect(ranked.map((candidate) => candidate.codec)).toEqual(["vp9"]);
  });

  it("trusts hardware decoding even when Chrome's history marks a size as jerky", async () => {
    const ranked = await rankPlayableVideoOptions(
      [option("av01.0.09M.08", 1080), option("avc1.4D401F", 720)],
      async (candidate) => ({
        supported: true,
        smooth: candidate.height !== 1080,
        powerEfficient: true,
      }),
    );
    expect(ranked.map((candidate) => candidate.height)).toEqual([1080, 720]);
  });

  it("prefers hardware decoding, then the most efficient codec, at equal size", async () => {
    const options = [
      option("avc1.640033", 1080),
      option("vp9", 1080),
      option("av01.0.08M.08", 1080),
    ];
    const withHardwareVp9 = await rankPlayableVideoOptions(options, async (candidate) => ({
      ...smoothEverywhere,
      powerEfficient: candidate.codec === "vp9",
    }));
    expect(withHardwareVp9[0]?.codec).toBe("vp9");
    const softwareOnly = await rankPlayableVideoOptions(options, async () => smoothEverywhere);
    expect(softwareOnly.map((candidate) => candidate.codec)).toEqual([
      "av01.0.08M.08",
      "vp9",
      "avc1.640033",
    ]);
  });

  it("returns an empty list when nothing is playable", async () => {
    const ranked = await rankPlayableVideoOptions([option("vp9", 720)], async () => ({
      ...smoothEverywhere,
      supported: false,
    }));
    expect(ranked).toEqual([]);
  });
});
