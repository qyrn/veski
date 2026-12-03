import { describe, expect, it } from "vitest";
import {
  chapterStepTarget,
  clampedSeekTarget,
  frameDuration,
  steppedSpeed,
  steppedVolume,
} from "./playback-steps.ts";

describe("playback steps", () => {
  it("keeps seeks inside the video", () => {
    expect(clampedSeekTarget(3, -10, 100)).toBe(0);
    expect(clampedSeekTarget(95, 10, 100)).toBe(100);
    expect(clampedSeekTarget(95, 10, Number.NaN)).toBe(105);
  });

  it("steps the volume by 5 % without leaving 0 to 1", () => {
    expect(steppedVolume(0.5, 1)).toBe(0.55);
    expect(steppedVolume(0.02, -1)).toBe(0);
    expect(steppedVolume(1, 1)).toBe(1);
  });

  it("moves to the next listed speed, even from a custom one", () => {
    expect(steppedSpeed(1, 1)).toBe(1.25);
    expect(steppedSpeed(2, 1)).toBe(2);
    expect(steppedSpeed(0.25, -1)).toBe(0.25);
    expect(steppedSpeed(1.1, -1)).toBe(1);
  });

  it("steps one frame at the video's frame rate", () => {
    expect(frameDuration(60)).toBeCloseTo(1 / 60);
    expect(frameDuration(null)).toBeCloseTo(1 / 30);
  });

  it("jumps between chapters, back to the current one only past its first second", () => {
    const starts = [0, 60, 120];
    expect(chapterStepTarget(starts, 70, 1)).toBe(120);
    expect(chapterStepTarget(starts, 130, 1)).toBeNull();
    expect(chapterStepTarget(starts, 70, -1)).toBe(60);
    expect(chapterStepTarget(starts, 60.5, -1)).toBe(0);
  });
});
