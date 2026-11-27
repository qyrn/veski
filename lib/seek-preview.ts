import type { Chapter, Storyboard } from "./stream-catalog.ts";

export interface StoryboardFrame {
  sheetUrl: string;
  offsetX: number;
  offsetY: number;
}

export function storyboardFrameAt(storyboard: Storyboard, seconds: number): StoryboardFrame | null {
  const framesPerSheet = storyboard.rows * storyboard.columns;
  const frameIndex = Math.max(0, Math.floor(seconds * storyboard.framesPerSecond));
  const sheetIndex = Math.min(
    Math.floor(frameIndex / framesPerSheet),
    storyboard.sheetUrls.length - 1,
  );
  const sheetUrl = storyboard.sheetUrls[sheetIndex];
  if (sheetUrl === undefined) return null;
  const tileIndex = Math.min(frameIndex - sheetIndex * framesPerSheet, framesPerSheet - 1);
  return {
    sheetUrl,
    offsetX: (tileIndex % storyboard.columns) * storyboard.tileWidth,
    offsetY: Math.floor(tileIndex / storyboard.columns) * storyboard.tileHeight,
  };
}

export function chapterAt(chapters: readonly Chapter[], seconds: number): Chapter | null {
  let current: Chapter | null = null;
  for (const chapter of chapters) {
    if (chapter.start <= seconds) current = chapter;
  }
  return current;
}
