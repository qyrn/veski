import { describe, expect, it } from "vitest";
import { pickOriginalAudioTrack } from "./original-audio-track.ts";

const dubbedEnglish = {
  name: "American English - dubbed-auto",
  youtubeTags: "ChQKBWFjb250EgtkdWJiZWQtYXV0bwoNCgRsYW5nEgVlbi1VUw",
};
const originalFrench = {
  name: "Français (France) - original",
  youtubeTags: "ChEKBWFjb250EghvcmlnaW5hbAoNCgRsYW5nEgVmci1GUg",
};

describe("pickOriginalAudioTrack", () => {
  it("skips YouTube's AI dubbing for the original audio", () => {
    expect(pickOriginalAudioTrack([dubbedEnglish, originalFrench])).toBe(1);
  });

  it("falls back on the track name when YouTube's tags are missing", () => {
    expect(
      pickOriginalAudioTrack([
        { name: "English - dubbed-auto", youtubeTags: undefined },
        { name: "Deutsch - original", youtubeTags: "not base64 !" },
      ]),
    ).toBe(1);
  });

  it("finds nothing on a video with a single unnamed track", () => {
    expect(pickOriginalAudioTrack([{ name: "", youtubeTags: undefined }])).toBe(-1);
  });
});
