import { describe, expect, it } from "vitest";
import { matchesTarget, pickBridgeLevel } from "./hls-bridge-level.ts";

const level = (height: number, frameRate: number) => ({
  width: Math.round((height * 16) / 9),
  height,
  frameRate,
});

describe("pickBridgeLevel", () => {
  it("takes the largest, then smoothest, level the browser plays smoothly in DASH", () => {
    const levels = [level(720, 60), level(2160, 60), level(1080, 30), level(1080, 60)];
    expect(pickBridgeLevel(levels, level(2160, 60))).toBe(1);
    expect(pickBridgeLevel(levels, level(1080, 60))).toBe(3);
    expect(pickBridgeLevel(levels, level(1440, 30))).toBe(2);
  });

  it("finds nothing when every level is above what the browser handles", () => {
    expect(pickBridgeLevel([level(2160, 60)], level(1080, 60))).toBe(-1);
  });
});

describe("matchesTarget", () => {
  it("tells whether the HLS level is as good as the DASH stream", () => {
    expect(matchesTarget(level(2160, 60), level(2160, 60))).toBe(true);
    expect(matchesTarget(level(2160, 59.94), level(2160, 60))).toBe(true);
    expect(matchesTarget(level(1080, 60), level(2160, 60))).toBe(false);
    expect(matchesTarget(level(2160, 30), level(2160, 60))).toBe(false);
  });
});
