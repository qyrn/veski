import { describe, expect, it } from "vitest";
import { parseRangeHeader, splitIntoChunks } from "./byte-range.ts";

describe("parseRangeHeader", () => {
  it("serves the whole file without a range header", () => {
    expect(parseRangeHeader(undefined, 100)).toEqual({ kind: "whole" });
  });

  it("reads an open-ended range as running to the last byte", () => {
    expect(parseRangeHeader("bytes=40-", 100)).toEqual({
      kind: "partial",
      range: { start: 40, end: 99 },
    });
  });

  it("clamps an end past the file size", () => {
    expect(parseRangeHeader("bytes=0-500", 100)).toEqual({
      kind: "partial",
      range: { start: 0, end: 99 },
    });
  });

  it("reads a suffix range as the last bytes", () => {
    expect(parseRangeHeader("bytes=-10", 100)).toEqual({
      kind: "partial",
      range: { start: 90, end: 99 },
    });
  });

  it("refuses a start past the end of the file", () => {
    expect(parseRangeHeader("bytes=100-", 100)).toEqual({ kind: "unsatisfiable" });
  });

  it("falls back to the whole file for multi-range requests", () => {
    expect(parseRangeHeader("bytes=0-1,5-6", 100)).toEqual({ kind: "whole" });
  });
});

describe("splitIntoChunks", () => {
  it("cuts a range into chunks with a shorter last one", () => {
    expect(splitIntoChunks({ start: 5, end: 29 }, 10)).toEqual([
      { start: 5, end: 14 },
      { start: 15, end: 24 },
      { start: 25, end: 29 },
    ]);
  });
});
