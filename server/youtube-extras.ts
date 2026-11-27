import type { Chapter, Storyboard } from "../lib/stream-catalog.ts";
import { isJsonObject, type JsonObject, readNumber, readString } from "./json-reading.ts";

const STORYBOARD_HOST = "https://i.ytimg.com/";

export function parseChapters(rawInfo: JsonObject): Chapter[] {
  if (!Array.isArray(rawInfo.chapters)) return [];
  return rawInfo.chapters.flatMap((rawChapter) => {
    if (!isJsonObject(rawChapter)) return [];
    const start = readNumber(rawChapter, "start_time");
    const title = readString(rawChapter, "title");
    return start === null || title === null ? [] : [{ start, title }];
  });
}

function parseStoryboard(rawFormat: JsonObject): Storyboard | null {
  if (readString(rawFormat, "format_note") !== "storyboard") return null;
  const tileWidth = readNumber(rawFormat, "width");
  const tileHeight = readNumber(rawFormat, "height");
  const rows = readNumber(rawFormat, "rows");
  const columns = readNumber(rawFormat, "columns");
  const framesPerSecond = readNumber(rawFormat, "fps");
  const fragments = Array.isArray(rawFormat.fragments) ? rawFormat.fragments : [];
  const sheetUrls = fragments
    .map((fragment) => (isJsonObject(fragment) ? readString(fragment, "url") : null))
    .filter((url): url is string => url?.startsWith(STORYBOARD_HOST) ?? false);
  if (tileWidth === null || tileHeight === null || rows === null || columns === null) return null;
  if (framesPerSecond === null || framesPerSecond <= 0 || sheetUrls.length === 0) return null;
  return { tileWidth, tileHeight, rows, columns, framesPerSecond, sheetUrls };
}

export function parseLargestStoryboard(rawFormats: unknown[]): Storyboard | null {
  let largest: Storyboard | null = null;
  for (const rawFormat of rawFormats) {
    if (!isJsonObject(rawFormat)) continue;
    const storyboard = parseStoryboard(rawFormat);
    if (storyboard !== null && storyboard.tileWidth > (largest?.tileWidth ?? 0)) {
      largest = storyboard;
    }
  }
  return largest;
}
