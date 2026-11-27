export interface TwitchVariant {
  name: string;
  mediaUrl: string;
}

interface MediaSegment {
  lines: string[];
  isAd: boolean;
}

interface ParsedMediaPlaylist {
  header: string[];
  mediaSequence: number;
  segments: MediaSegment[];
}

const VARIANT_NAME_PATTERN = /VIDEO="([^"]+)"/;
const MEDIA_SEQUENCE_TAG = "#EXT-X-MEDIA-SEQUENCE:";
const MAP_TAG = "#EXT-X-MAP:";
const SEGMENT_START_TAGS = ["#EXT-X-PROGRAM-DATE-TIME", "#EXTINF", "#EXT-X-DISCONTINUITY"];
const AD_ONLY_TAGS = [
  "#EXT-X-DISCONTINUITY",
  'CLASS="twitch-stitched-ad"',
  'CLASS="twitch-ad-quartile"',
];

function isUriLine(line: string): boolean {
  return line.length > 0 && !line.startsWith("#");
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim());
}

export function parseTwitchMaster(text: string): TwitchVariant[] {
  const lines = splitLines(text);
  const variants: TwitchVariant[] = [];
  lines.forEach((line, index) => {
    if (!line.startsWith("#EXT-X-STREAM-INF:")) return;
    const name = VARIANT_NAME_PATTERN.exec(line)?.[1];
    const mediaUrl = lines[index + 1];
    if (name !== undefined && mediaUrl !== undefined && isUriLine(mediaUrl)) {
      variants.push({ name, mediaUrl });
    }
  });
  return variants;
}

export function rewriteTwitchMaster(
  text: string,
  uriForVariant: (variantIndex: number) => string,
): string {
  let variantIndex = 0;
  let previousLine = "";
  const rewritten = splitLines(text).map((line) => {
    const isVariantUri = previousLine.startsWith("#EXT-X-STREAM-INF:") && isUriLine(line);
    previousLine = line;
    if (!isVariantUri) return line;
    const uri = uriForVariant(variantIndex);
    variantIndex += 1;
    return uri;
  });
  return rewritten.join("\n");
}

function isAdTitle(extinfLine: string): boolean {
  const title = extinfLine.slice(extinfLine.indexOf(",") + 1);
  return !title.startsWith("live");
}

function parseMediaPlaylist(text: string): ParsedMediaPlaylist {
  const header: string[] = [];
  const segments: MediaSegment[] = [];
  let pending: string[] = [];
  for (const line of splitLines(text)) {
    if (line.length === 0) continue;
    const segmentStarted =
      segments.length > 0 ||
      pending.length > 0 ||
      SEGMENT_START_TAGS.some((tag) => line.startsWith(tag));
    if (!segmentStarted) {
      header.push(line);
      continue;
    }
    pending.push(line);
    if (!isUriLine(line)) continue;
    const extinf = pending.find((pendingLine) => pendingLine.startsWith("#EXTINF"));
    segments.push({ lines: pending, isAd: extinf !== undefined && isAdTitle(extinf) });
    pending = [];
  }
  const sequenceLine = header.find((line) => line.startsWith(MEDIA_SEQUENCE_TAG));
  const mediaSequence = Number(sequenceLine?.slice(MEDIA_SEQUENCE_TAG.length) ?? "0") || 0;
  return { header, mediaSequence, segments };
}

export function hasAdSegments(text: string): boolean {
  return parseMediaPlaylist(text).segments.some((segment) => segment.isAd);
}

export function liveSegmentsAfterLastAd(text: string): string | null {
  const { header, mediaSequence, segments } = parseMediaPlaylist(text);
  const firstKeptIndex = segments.findLastIndex((segment) => segment.isAd) + 1;
  if (firstKeptIndex >= segments.length) return null;
  let mapInEffect = header.find((line) => line.startsWith(MAP_TAG));
  for (const segment of segments.slice(0, firstKeptIndex + 1)) {
    mapInEffect = segment.lines.findLast((line) => line.startsWith(MAP_TAG)) ?? mapInEffect;
  }
  const keptHeader = header
    .filter((line) => !line.startsWith(MAP_TAG) && !AD_ONLY_TAGS.some((tag) => line.includes(tag)))
    .map((line) =>
      line.startsWith(MEDIA_SEQUENCE_TAG)
        ? `${MEDIA_SEQUENCE_TAG}${mediaSequence + firstKeptIndex}`
        : line,
    );
  const keptLines = segments
    .slice(firstKeptIndex)
    .flatMap((segment) => segment.lines)
    .filter((line) => !line.startsWith(MAP_TAG) && !AD_ONLY_TAGS.some((tag) => line.includes(tag)));
  return [...keptHeader, ...(mapInEffect === undefined ? [] : [mapInEffect]), ...keptLines].join(
    "\n",
  );
}
