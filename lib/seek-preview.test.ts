import { describe, expect, it } from "vitest";
import { chapterAt, storyboardFrameAt } from "./seek-preview.ts";
import type { Storyboard } from "./stream-catalog.ts";

const storyboard: Storyboard = {
  tileWidth: 160,
  tileHeight: 90,
  rows: 5,
  columns: 5,
  framesPerSecond: 0.1,
  sheetUrls: ["https://i.ytimg.com/sb/M0.jpg", "https://i.ytimg.com/sb/M1.jpg"],
};

describe("storyboardFrameAt", () => {
  it("finds the tile of a moment on the right sheet", () => {
    expect(storyboardFrameAt(storyboard, 0)).toEqual({
      sheetUrl: "https://i.ytimg.com/sb/M0.jpg",
      offsetX: 0,
      offsetY: 0,
    });
    expect(storyboardFrameAt(storyboard, 75)).toEqual({
      sheetUrl: "https://i.ytimg.com/sb/M0.jpg",
      offsetX: 320,
      offsetY: 90,
    });
    expect(storyboardFrameAt(storyboard, 260)).toEqual({
      sheetUrl: "https://i.ytimg.com/sb/M1.jpg",
      offsetX: 160,
      offsetY: 0,
    });
  });

  it("sticks to the last tile past the end", () => {
    expect(storyboardFrameAt(storyboard, 99_999)).toEqual({
      sheetUrl: "https://i.ytimg.com/sb/M1.jpg",
      offsetX: 640,
      offsetY: 360,
    });
  });
});

describe("chapterAt", () => {
  const chapters = [
    { start: 0, title: "Intro" },
    { start: 105, title: "Install" },
    { start: 400, title: "Variables" },
  ];

  it("returns the chapter running at that moment", () => {
    expect(chapterAt(chapters, 50)?.title).toBe("Intro");
    expect(chapterAt(chapters, 105)?.title).toBe("Install");
    expect(chapterAt(chapters, 9000)?.title).toBe("Variables");
    expect(chapterAt([], 10)).toBeNull();
  });
});
