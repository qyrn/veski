import { describe, expect, it } from "vitest";
import { formatTime } from "./format-time.ts";

describe("formatTime", () => {
  it.each([
    [0, "0:00"],
    [9.7, "0:09"],
    [281, "4:41"],
    [3723, "1:02:03"],
    [Number.NaN, "0:00"],
  ])("formats %d seconds as %s", (seconds, expected) => {
    expect(formatTime(seconds)).toBe(expected);
  });
});
