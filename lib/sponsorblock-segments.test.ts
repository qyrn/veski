import { describe, expect, it } from "vitest";
import { hashPrefix, isSponsorBlockSegment, pickVideoSegments } from "./sponsorblock-segments.ts";

describe("hashPrefix", () => {
  it("sends only the start of the SHA-256 of the video id", async () => {
    expect(await hashPrefix("dQw4w9WgXcQ")).toMatch(/^[\da-f]{4}$/);
  });
});

describe("pickVideoSegments", () => {
  const response = [
    { videoID: "other", segments: [{ category: "sponsor", segment: [1, 2] }] },
    {
      videoID: "I3qXBuRzIvg",
      segments: [
        { category: "sponsor", segment: [10.8, 83] },
        { category: "outro", segment: [500, 520] },
        { category: "unknown", segment: [5, 6] },
      ],
    },
  ];
  const colors: Record<string, string> = { sponsor: "#00d400", outro: "#0202ed" };

  it("keeps the segments of the video, colored like SponsorBlock", () => {
    expect(
      pickVideoSegments(response, "I3qXBuRzIvg", (category) => colors[category] ?? null),
    ).toEqual([
      { start: 10.8, end: 83, color: "#00d400" },
      { start: 500, end: 520, color: "#0202ed" },
    ]);
  });

  it("returns nothing for an unexpected answer", () => {
    expect(pickVideoSegments({ error: true }, "I3qXBuRzIvg", () => "#fff")).toEqual([]);
  });
});

describe("isSponsorBlockSegment", () => {
  it("refuses empty segments and colors that are not plain colors", () => {
    expect(isSponsorBlockSegment({ start: 3, end: 3, color: "#fff" })).toBe(false);
    expect(isSponsorBlockSegment({ start: 1, end: 3, color: "url(x)" })).toBe(false);
  });
});
