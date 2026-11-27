import { describe, expect, it } from "vitest";
import type { VideoStreamOption } from "./stream-catalog.ts";
import { chooseBestVideoOption, type DecodingVerdict } from "./video-format-choice.ts";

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

describe("chooseBestVideoOption", () => {
  it("picks the highest resolution, then the highest frame rate", async () => {
    const choice = await chooseBestVideoOption(
      [option("vp9", 1080, 60), option("vp9", 2160, 30), option("vp9", 2160, 60)],
      async () => smoothEverywhere,
    );
    expect(choice?.streamPath).toBe("/stream/vp9-2160-60");
  });

  it("skips streams the browser cannot decode smoothly", async () => {
    const choice = await chooseBestVideoOption(
      [option("av01.0.13M.08", 2160), option("vp9", 1440)],
      async (candidate) => ({ ...smoothEverywhere, smooth: !candidate.codec.startsWith("av01") }),
    );
    expect(choice?.codec).toBe("vp9");
  });

  it("prefers hardware decoding, then the most efficient codec, at equal size", async () => {
    const options = [
      option("avc1.640033", 1080),
      option("vp9", 1080),
      option("av01.0.08M.08", 1080),
    ];
    const withHardwareVp9 = await chooseBestVideoOption(options, async (candidate) => ({
      ...smoothEverywhere,
      powerEfficient: candidate.codec === "vp9",
    }));
    expect(withHardwareVp9?.codec).toBe("vp9");
    const softwareOnly = await chooseBestVideoOption(options, async () => smoothEverywhere);
    expect(softwareOnly?.codec).toBe("av01.0.08M.08");
  });

  it("returns null when nothing is playable", async () => {
    const choice = await chooseBestVideoOption([option("vp9", 720)], async () => ({
      ...smoothEverywhere,
      supported: false,
    }));
    expect(choice).toBeNull();
  });
});
