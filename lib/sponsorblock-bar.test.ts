import { describe, expect, it } from "vitest";
import { isSponsorBlockSegment, percentToFraction } from "./sponsorblock-bar.ts";

describe("percentToFraction", () => {
  it("reads the percentages SponsorBlock writes on its bar", () => {
    expect(percentToFraction("12.5%")).toBe(0.125);
    expect(percentToFraction("100%")).toBe(1);
  });

  it("refuses anything that is not a plain percentage", () => {
    expect(percentToFraction("")).toBeNull();
    expect(percentToFraction("40px")).toBeNull();
  });
});

describe("isSponsorBlockSegment", () => {
  const sponsor = { start: 0.1, end: 0.2, color: "rgb(0, 212, 0)", opacity: 0.7 };

  it("accepts a segment read from the bar", () => {
    expect(isSponsorBlockSegment(sponsor)).toBe(true);
  });

  it("refuses empty segments and colors that are not rgb()", () => {
    expect(isSponsorBlockSegment({ ...sponsor, end: 0.1 })).toBe(false);
    expect(isSponsorBlockSegment({ ...sponsor, color: "url(https://example.com)" })).toBe(false);
  });
});
