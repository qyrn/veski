import { describe, expect, it } from "vitest";
import {
  hasAdSegments,
  liveSegmentsAfterLastAd,
  parseTwitchMaster,
  rewriteTwitchMaster,
} from "./twitch-playlist.ts";

const MASTER = [
  "#EXTM3U",
  '#EXT-X-TWITCH-INFO:NODE="video-edge",SERVER-TIME="1795785471.50"',
  '#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="1080p60",NAME="1080p60",AUTOSELECT=YES,DEFAULT=YES',
  '#EXT-X-STREAM-INF:BANDWIDTH=8042999,RESOLUTION=1920x1080,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="1080p60",FRAME-RATE=60.000',
  "https://euc11.playlist.ttvnw.net/v1/playlist/high.m3u8",
  '#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="720p60",NAME="720p60",AUTOSELECT=YES,DEFAULT=YES',
  '#EXT-X-STREAM-INF:BANDWIDTH=3422999,RESOLUTION=1280x720,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="720p60",FRAME-RATE=60.000',
  "https://euc11.playlist.ttvnw.net/v1/playlist/mid.m3u8",
].join("\n");

function liveSegment(second: number): string[] {
  return [
    `#EXT-X-PROGRAM-DATE-TIME:2026-11-27T13:17:${String(second).padStart(2, "0")}.317Z`,
    "#EXTINF:2.000,live",
    `https://cdn.hls.ttvnw.net/v1/segment/live-${second}.mp4`,
  ];
}

function adSegment(second: number): string[] {
  return [
    `#EXT-X-PROGRAM-DATE-TIME:2026-11-27T13:17:${String(second).padStart(2, "0")}.317Z`,
    "#EXTINF:2.000,Amazon|2474283100495.0",
    `https://cdn.hls.ttvnw.net/v1/segment/ad-${second}.mp4`,
  ];
}

function mediaPlaylist(segments: string[][], adStartsAt?: number): string {
  return [
    "#EXTM3U",
    "#EXT-X-VERSION:6",
    "#EXT-X-TARGETDURATION:6",
    "#EXT-X-MEDIA-SEQUENCE:5675",
    '#EXT-X-DATERANGE:ID="source-1",CLASS="twitch-stream-source",START-DATE="2026-11-27T13:17:19.317Z"',
    '#EXT-X-MAP:URI="https://cdn.hls.ttvnw.net/v1/segment/live-init.mp4"',
    ...segments.flatMap((segment, index) =>
      index === adStartsAt
        ? [
            '#EXT-X-DATERANGE:ID="stitched-ad-1",CLASS="twitch-stitched-ad",START-DATE="2026-11-27T13:17:21.317Z",DURATION=4.000',
            "#EXT-X-DISCONTINUITY",
            '#EXT-X-MAP:URI="https://cdn.hls.ttvnw.net/v1/segment/ad-init.mp4"',
            ...segment,
          ]
        : segment,
    ),
  ].join("\n");
}

describe("parseTwitchMaster", () => {
  it("lists each quality with its media playlist", () => {
    expect(parseTwitchMaster(MASTER)).toEqual([
      { name: "1080p60", mediaUrl: "https://euc11.playlist.ttvnw.net/v1/playlist/high.m3u8" },
      { name: "720p60", mediaUrl: "https://euc11.playlist.ttvnw.net/v1/playlist/mid.m3u8" },
    ]);
  });
});

describe("rewriteTwitchMaster", () => {
  it("points every quality to the local server and keeps the tags", () => {
    const rewritten = rewriteTwitchMaster(MASTER, (index) => `http://127.0.0.1/media/${index}`);
    expect(rewritten).toContain("http://127.0.0.1/media/0");
    expect(rewritten).toContain("http://127.0.0.1/media/1");
    expect(rewritten).not.toContain("ttvnw.net/v1/playlist");
    expect(rewritten).toContain('VIDEO="720p60"');
  });
});

describe("hasAdSegments", () => {
  it("spots stitched ads by their segment title", () => {
    expect(hasAdSegments(mediaPlaylist([liveSegment(19), adSegment(21)], 1))).toBe(true);
    expect(hasAdSegments(mediaPlaylist([liveSegment(19), liveSegment(21)]))).toBe(false);
  });
});

describe("liveSegmentsAfterLastAd", () => {
  it("keeps the live segments after the ad, renumbered, with the live init segment", () => {
    const playlist = mediaPlaylist(
      [adSegment(19), adSegment(21), liveSegment(23), liveSegment(25)],
      0,
    );
    const withLiveMap = playlist.replace(
      "#EXTINF:2.000,live\nhttps://cdn.hls.ttvnw.net/v1/segment/live-23.mp4",
      '#EXT-X-DISCONTINUITY\n#EXT-X-MAP:URI="https://cdn.hls.ttvnw.net/v1/segment/live-init-2.mp4"\n#EXTINF:2.000,live\nhttps://cdn.hls.ttvnw.net/v1/segment/live-23.mp4',
    );
    const stripped = liveSegmentsAfterLastAd(withLiveMap) ?? "";
    expect(stripped).toContain("#EXT-X-MEDIA-SEQUENCE:5677");
    expect(stripped).not.toContain("ad-");
    expect(stripped).not.toContain("DISCONTINUITY");
    expect(stripped).not.toContain("stitched-ad");
    expect(stripped.match(/#EXT-X-MAP/g)).toHaveLength(1);
    expect(stripped).toContain("live-init-2.mp4");
    expect(stripped.split("\n").filter((line) => line.startsWith("https://"))).toEqual([
      "https://cdn.hls.ttvnw.net/v1/segment/live-23.mp4",
      "https://cdn.hls.ttvnw.net/v1/segment/live-25.mp4",
    ]);
  });

  it("keeps the header init segment when no ad is in the window", () => {
    const stripped = liveSegmentsAfterLastAd(mediaPlaylist([liveSegment(19)])) ?? "";
    expect(stripped).toContain("#EXT-X-MEDIA-SEQUENCE:5675");
    expect(stripped).toContain("live-init.mp4");
  });

  it("gives nothing back while the ad is still running", () => {
    expect(liveSegmentsAfterLastAd(mediaPlaylist([liveSegment(19), adSegment(21)], 1))).toBeNull();
  });
});
