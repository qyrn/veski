import { describe, expect, it } from "vitest";
import { qualityLevels } from "./quality-levels.ts";
import type { VideoStreamOption } from "./stream-catalog.ts";

function option(
  codec: string,
  width: number,
  height: number,
  frameRate: number,
): VideoStreamOption {
  return {
    streamPath: `/${codec}`,
    mimeType: "video/webm",
    codec,
    width,
    height,
    frameRate,
    bitrate: 1,
  };
}

describe("qualityLevels", () => {
  it("keeps the best ranked codec for each resolution and frame rate", () => {
    const levels = qualityLevels([
      option("av01.0.13M.08", 3840, 2160, 60),
      option("vp9", 3840, 2160, 60),
      option("vp9", 1920, 1080, 60),
      option("avc1.4D401F", 1280, 720, 30),
    ]);
    expect(levels.map((level) => `${level.label} ${level.codecName}`)).toEqual([
      "2160p60 AV1",
      "1080p60 VP9",
      "720p H.264",
    ]);
  });

  it("names vertical videos by their short side like YouTube", () => {
    expect(qualityLevels([option("vp9", 1080, 1920, 30)])[0]?.label).toBe("1080p");
  });
});
