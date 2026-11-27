export interface ByteRange {
  start: number;
  end: number;
}

export type RangeRequest =
  | { kind: "whole" }
  | { kind: "partial"; range: ByteRange }
  | { kind: "unsatisfiable" };

const SINGLE_RANGE_PATTERN = /^bytes=(\d*)-(\d*)$/;

export function parseRangeHeader(header: string | undefined, totalSize: number): RangeRequest {
  if (header === undefined) return { kind: "whole" };
  const match = SINGLE_RANGE_PATTERN.exec(header.trim());
  if (match === null) return { kind: "whole" };
  const [, startText = "", endText = ""] = match;
  if (startText === "" && endText === "") return { kind: "unsatisfiable" };
  if (startText === "") {
    const suffixLength = Math.min(Number(endText), totalSize);
    if (suffixLength === 0) return { kind: "unsatisfiable" };
    return { kind: "partial", range: { start: totalSize - suffixLength, end: totalSize - 1 } };
  }
  const start = Number(startText);
  const end = endText === "" ? totalSize - 1 : Math.min(Number(endText), totalSize - 1);
  if (start >= totalSize || end < start) return { kind: "unsatisfiable" };
  return { kind: "partial", range: { start, end } };
}

export function splitIntoChunks(range: ByteRange, chunkSize: number): ByteRange[] {
  const chunks: ByteRange[] = [];
  for (let chunkStart = range.start; chunkStart <= range.end; chunkStart += chunkSize) {
    chunks.push({ start: chunkStart, end: Math.min(chunkStart + chunkSize - 1, range.end) });
  }
  return chunks;
}
