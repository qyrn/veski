import { describe, expect, it } from "vitest";
import { startSeconds, watchedVideoId } from "./youtube-url.ts";

const youtube = (pathAndQuery: string) => new URL(pathAndQuery, "https://www.youtube.com");

describe("watchedVideoId", () => {
  it("reads the id of a watch page", () => {
    expect(watchedVideoId(youtube("/watch?v=aqz-KE-bpKQ&list=PL1"))).toBe("aqz-KE-bpKQ");
  });

  it("ignores other pages and malformed ids", () => {
    expect(watchedVideoId(youtube("/shorts/aqz-KE-bpKQ"))).toBeNull();
    expect(watchedVideoId(youtube("/watch?v=short"))).toBeNull();
    expect(watchedVideoId(youtube("/watch?v=aqz-KE-bpK%22"))).toBeNull();
  });
});

describe("startSeconds", () => {
  it.each([
    ["/watch?v=aqz-KE-bpKQ", 0],
    ["/watch?v=aqz-KE-bpKQ&t=90", 90],
    ["/watch?v=aqz-KE-bpKQ&t=90s", 90],
    ["/watch?v=aqz-KE-bpKQ&t=1m30s", 90],
    ["/watch?v=aqz-KE-bpKQ&t=1h2m3s", 3723],
    ["/watch?v=aqz-KE-bpKQ&t=nope", 0],
  ])("reads %s as %i seconds", (pathAndQuery, expected) => {
    expect(startSeconds(youtube(pathAndQuery))).toBe(expected);
  });
});
