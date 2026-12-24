import { describe, expect, it } from "vitest";
import { playbackErrorLine } from "./playback-error-line.ts";

describe("playbackErrorLine", () => {
  it("keeps the detail on a single line", () => {
    expect(playbackErrorLine("aqz-KE-bpKQ", "video error 3:\nresolve forged\u001b[31m")).toBe(
      "playback error on aqz-KE-bpKQ: video error 3: resolve forged [31m",
    );
  });

  it("cuts a detail that is too long", () => {
    expect(playbackErrorLine("aqz-KE-bpKQ", "x".repeat(5000))).toHaveLength(331);
  });
});
