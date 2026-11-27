import { describe, expect, it } from "vitest";
import {
  findMatchingVariant,
  hasAdSegments,
  keepMasterVariants,
  liveSegmentsAfterLastAd,
  parseTwitchMaster,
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

const SITE_MASTER = [
  "#EXTM3U",
  '#EXT-X-STREAM-INF:BANDWIDTH=8042999,RESOLUTION=1920x1080,CODECS="avc1.4D401F,mp4a.40.2",FRAME-RATE=60.000,STABLE-VARIANT-ID="1080p60",IVS-NAME="1080p60"',
  "https://euc12.playlist.ttvnw.net/v1/playlist/site-high.m3u8",
  '#EXT-X-STREAM-INF:BANDWIDTH=627900,RESOLUTION=640x360,CODECS="avc1.4D401F,mp4a.40.2",FRAME-RATE=30.000,STABLE-VARIANT-ID="360p30"',
  "https://euc12.playlist.ttvnw.net/v1/playlist/site-low.m3u8",
].join("\n");

describe("parseTwitchMaster", () => {
  it("reads the older VIDEO names", () => {
    expect(parseTwitchMaster(MASTER)).toEqual([
      {
        name: "1080p60",
        resolution: "1920x1080",
        videoCodec: "avc1",
        mediaUrl: "https://euc11.playlist.ttvnw.net/v1/playlist/high.m3u8",
      },
      {
        name: "720p60",
        resolution: "1280x720",
        videoCodec: "avc1",
        mediaUrl: "https://euc11.playlist.ttvnw.net/v1/playlist/mid.m3u8",
      },
    ]);
  });

  it("reads the stable variant ids of the site player", () => {
    expect(parseTwitchMaster(SITE_MASTER).map((variant) => variant.name)).toEqual([
      "1080p60",
      "360p30",
    ]);
  });
});

describe("keepMasterVariants", () => {
  it("drops a quality with its media line and keeps the rest intact", () => {
    const kept = keepMasterVariants(MASTER, (variant) => variant.name === "720p60");
    expect(kept).not.toContain("1080p60");
    expect(kept).toContain('GROUP-ID="720p60"');
    expect(kept).toContain("https://euc11.playlist.ttvnw.net/v1/playlist/mid.m3u8");
    expect(kept).toContain("#EXT-X-TWITCH-INFO");
  });
});

describe("findMatchingVariant", () => {
  const backups = parseTwitchMaster(MASTER);

  it("finds the same quality by name, then by resolution", () => {
    const [siteHigh] = parseTwitchMaster(SITE_MASTER);
    if (siteHigh === undefined) throw new Error("fixture broken");
    expect(findMatchingVariant(siteHigh, backups)?.mediaUrl).toContain("high.m3u8");
    expect(findMatchingVariant({ ...siteHigh, name: "chunked" }, backups)?.mediaUrl).toContain(
      "high.m3u8",
    );
  });

  it("never hands over another codec, the player would refuse it", () => {
    const [siteHigh] = parseTwitchMaster(SITE_MASTER);
    if (siteHigh === undefined) throw new Error("fixture broken");
    const hevcBackups = backups.map((variant) => ({ ...variant, videoCodec: "hev1" }));
    expect(findMatchingVariant(siteHigh, hevcBackups)).toBeNull();
    expect(findMatchingVariant(siteHigh, [...hevcBackups, ...backups])?.videoCodec).toBe("avc1");
  });

  it("falls back to the closest height when the backup lacks the quality", () => {
    const [siteHigh, siteLow] = parseTwitchMaster(SITE_MASTER);
    if (siteHigh === undefined || siteLow === undefined) throw new Error("fixture broken");
    const quadHd = { ...siteHigh, name: "1440p60", resolution: "2560x1440" };
    expect(findMatchingVariant(quadHd, backups)?.mediaUrl).toContain("high.m3u8");
    expect(findMatchingVariant(siteLow, backups)?.mediaUrl).toContain("mid.m3u8");
    expect(findMatchingVariant(siteLow, [])).toBeNull();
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
