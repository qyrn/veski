import { describe, expect, it } from "vitest";
import { parseChapters, parseLargestStoryboard } from "./youtube-extras.ts";

const storyboardFormat = (formatId: string, width: number, urls: string[]) => ({
  format_id: formatId,
  format_note: "storyboard",
  width,
  height: (width * 9) / 16,
  rows: 5,
  columns: 5,
  fps: 0.1,
  fragments: urls.map((url) => ({ url, duration: 250 })),
});

describe("parseChapters", () => {
  it("keeps chapters with a start and a title", () => {
    expect(
      parseChapters({
        chapters: [
          { start_time: 0, end_time: 105, title: "Introduction" },
          { start_time: 105, title: "" },
          "noise",
        ],
      }),
    ).toEqual([{ start: 0, title: "Introduction" }]);
  });
});

describe("parseLargestStoryboard", () => {
  it("picks the widest storyboard served from i.ytimg.com", () => {
    const storyboard = parseLargestStoryboard([
      storyboardFormat("sb1", 80, ["https://i.ytimg.com/sb/L1/M0.jpg"]),
      storyboardFormat("sb0", 160, ["https://i.ytimg.com/sb/L2/M0.jpg", "https://evil.test/x.jpg"]),
      { format_id: "251", format_note: "medium" },
    ]);
    expect(storyboard).toMatchObject({
      tileWidth: 160,
      sheetUrls: ["https://i.ytimg.com/sb/L2/M0.jpg"],
    });
  });

  it("returns null without storyboards", () => {
    expect(parseLargestStoryboard([{ format_id: "251" }])).toBeNull();
  });
});
