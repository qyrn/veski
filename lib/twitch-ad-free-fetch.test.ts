import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAdFreeFetch } from "./twitch-ad-free-fetch.ts";

const SITE_MASTER_URL =
  "https://usher.ttvnw.net/api/v2/channel/hls/nix.m3u8?token=site&supported_codecs=h264,av1";
const SITE_MEDIA_URL = "https://euc12.playlist.ttvnw.net/v1/playlist/site-1080.m3u8";

const routes = new Map<string, string>();
const gqlCalls: string[] = [];
const backupCodecs: string[] = [];
const reports: string[] = [];

function master(mediaUrl: string, nameAttribute: string): string {
  return [
    "#EXTM3U",
    `#EXT-X-STREAM-INF:BANDWIDTH=8042999,RESOLUTION=1920x1080,FRAME-RATE=60.000,${nameAttribute}="1080p60"`,
    mediaUrl,
  ].join("\n");
}

function playlist(...titles: string[]): string {
  return [
    "#EXTM3U",
    "#EXT-X-MEDIA-SEQUENCE:100",
    ...titles.flatMap((title, index) => [
      `#EXTINF:2.000,${title}`,
      `https://cdn.ttvnw.net/${title}-${index}.mp4`,
    ]),
  ].join("\n");
}

function backupMediaUrl(playerType: string): string {
  return `https://euc11.playlist.ttvnw.net/v1/playlist/${playerType}-1080.m3u8`;
}

async function fakeTwitch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  if (url === "https://gql.twitch.tv/gql") {
    const { query } = JSON.parse(String(init?.body)) as { query: string };
    const playerType = /playerType: "(\w+)"/.exec(query)?.[1] ?? "";
    gqlCalls.push(playerType);
    const value = JSON.stringify({ expires: Date.now() / 1000 + 1200, player_type: playerType });
    return Response.json({
      data: { streamPlaybackAccessToken: { value, signature: playerType } },
    });
  }
  if (url.startsWith("https://usher.ttvnw.net/api/channel/hls/nix.m3u8")) {
    const playerType = new URL(url).searchParams.get("sig") ?? "";
    backupCodecs.push(new URL(url).searchParams.get("supported_codecs") ?? "");
    return new Response(master(backupMediaUrl(playerType), "VIDEO"));
  }
  const body =
    url === SITE_MASTER_URL ? master(SITE_MEDIA_URL, "STABLE-VARIANT-ID") : routes.get(url);
  return body === undefined ? new Response("", { status: 404 }) : new Response(body);
}

async function openLive(): Promise<() => Promise<string>> {
  const adFreeFetch = createAdFreeFetch(fakeTwitch, (message) => reports.push(message));
  await adFreeFetch(SITE_MASTER_URL);
  return async () => (await adFreeFetch(SITE_MEDIA_URL)).text();
}

describe("createAdFreeFetch", () => {
  beforeEach(() => {
    routes.clear();
    gqlCalls.length = 0;
    backupCodecs.length = 0;
    reports.length = 0;
    vi.restoreAllMocks();
  });

  it("leaves Twitch's own playlist alone while it has no ad", async () => {
    routes.set(SITE_MEDIA_URL, playlist("live", "live"));
    const nextPlaylist = await openLive();
    expect(await nextPlaylist()).toBe(playlist("live", "live"));
    expect(gqlCalls).toEqual([]);
    expect(reports).toEqual(["nix 1080p60 twitch"]);
  });

  it("serves the same quality from embed when Twitch's playlist has an ad", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("embed"), playlist("live", "live"));
    const nextPlaylist = await openLive();
    expect(await nextPlaylist()).toBe(playlist("live", "live"));
    expect(gqlCalls).toEqual(["embed"]);
    expect(backupCodecs).toEqual(["h264"]);
    expect(reports).toEqual(["nix 1080p60 embed"]);
  });

  it("reuses the backup token on the next reloads", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("embed"), playlist("live", "live"));
    const nextPlaylist = await openLive();
    await nextPlaylist();
    await nextPlaylist();
    expect(gqlCalls).toEqual(["embed"]);
  });

  it("stays on the backup once the ad is over, since Twitch renumbers its segments", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("embed"), playlist("live", "live"));
    const nextPlaylist = await openLive();
    await nextPlaylist();
    routes.set(SITE_MEDIA_URL, playlist("live"));
    expect(await nextPlaylist()).toBe(playlist("live", "live"));
    expect(reports).toEqual(["nix 1080p60 embed"]);
  });

  it("goes back to Twitch's playlist when the player reloads after the ad", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("embed"), playlist("live", "live"));
    const adFreeFetch = createAdFreeFetch(fakeTwitch, () => undefined);
    await adFreeFetch(SITE_MASTER_URL);
    await adFreeFetch(SITE_MEDIA_URL);
    routes.set(SITE_MEDIA_URL, playlist("live"));
    await adFreeFetch(SITE_MASTER_URL);
    expect(await (await adFreeFetch(SITE_MEDIA_URL)).text()).toBe(playlist("live"));
  });

  it("goes back to Twitch's playlist when every backup disappears after the ad", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("embed"), playlist("live", "live"));
    const nextPlaylist = await openLive();
    await nextPlaylist();
    routes.set(SITE_MEDIA_URL, playlist("live"));
    routes.delete(backupMediaUrl("embed"));
    expect(await nextPlaylist()).toBe(playlist("live"));
    expect(reports).toEqual(["nix 1080p60 embed", "nix 1080p60 twitch"]);
  });

  it("tries popout then frontpage when embed has the ad too", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("embed"), playlist("Amazon|1", "live"));
    routes.set(backupMediaUrl("popout"), playlist("live", "Amazon|1"));
    routes.set(backupMediaUrl("frontpage"), playlist("live", "live"));
    const nextPlaylist = await openLive();
    expect(await nextPlaylist()).toBe(playlist("live", "live"));
    expect(reports).toEqual(["nix 1080p60 frontpage"]);
  });

  it("cuts the ad out when every version has it", async () => {
    for (const url of [SITE_MEDIA_URL, ...["embed", "popout", "frontpage"].map(backupMediaUrl)]) {
      routes.set(url, playlist("Amazon|1", "live"));
    }
    const nextPlaylist = await openLive();
    const served = await nextPlaylist();
    expect(served).not.toContain("Amazon");
    expect(served).toContain("#EXT-X-MEDIA-SEQUENCE:101");
  });

  it("holds the last clean playlist while the ad is still running everywhere", async () => {
    routes.set(SITE_MEDIA_URL, playlist("live", "live"));
    const nextPlaylist = await openLive();
    const clean = await nextPlaylist();
    for (const url of [SITE_MEDIA_URL, ...["embed", "popout", "frontpage"].map(backupMediaUrl)]) {
      routes.set(url, playlist("live", "Amazon|1"));
    }
    expect(await nextPlaylist()).toBe(clean);
    expect(reports).toEqual(["nix 1080p60 twitch", "nix 1080p60 frozen"]);
  });

  it("still cuts the ad when the backup request breaks", async () => {
    routes.set(SITE_MEDIA_URL, playlist("Amazon|1", "live"));
    const failingTwitch: typeof fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === "https://gql.twitch.tv/gql") return new Response("{", { status: 200 });
      return fakeTwitch(input, init);
    };
    const adFreeFetch = createAdFreeFetch(failingTwitch, (message) => reports.push(message));
    await adFreeFetch(SITE_MASTER_URL);
    const served = await (await adFreeFetch(SITE_MEDIA_URL)).text();
    expect(served).not.toContain("Amazon");
  });

  it("hides the qualities no ad-free copy can replace", async () => {
    const quadHdMaster = [
      "#EXTM3U",
      '#EXT-X-STREAM-INF:BANDWIDTH=12000000,RESOLUTION=2560x1440,CODECS="hev1.1.2.L150,mp4a.40.2",STABLE-VARIANT-ID="1440p60"',
      "https://euc12.playlist.ttvnw.net/v1/playlist/site-1440.m3u8",
      '#EXT-X-STREAM-INF:BANDWIDTH=8000000,RESOLUTION=1920x1080,CODECS="hev1.1.2.L120,mp4a.40.2",STABLE-VARIANT-ID="1080p60-hevc"',
      "https://euc12.playlist.ttvnw.net/v1/playlist/site-1080-hevc.m3u8",
      '#EXT-X-STREAM-INF:BANDWIDTH=8000000,RESOLUTION=1920x1080,CODECS="avc1.4D401F,mp4a.40.2",STABLE-VARIANT-ID="1080p60"',
      SITE_MEDIA_URL,
    ].join("\n");
    const quadHdFetch: typeof fetch = async (input, init) =>
      String(input) === SITE_MASTER_URL ? new Response(quadHdMaster) : fakeTwitch(input, init);
    const adFreeFetch = createAdFreeFetch(quadHdFetch, (message) => reports.push(message));
    const served = await (await adFreeFetch(SITE_MASTER_URL)).text();
    expect(served.split("\n").filter((line) => line.startsWith("https://"))).toEqual([
      SITE_MEDIA_URL,
    ]);
    expect(reports).toEqual(["nix hides 1440p60 hev1, 1080p60-hevc hev1: no ad-free copy exists"]);
  });

  it("keeps the qualities when nothing could replace them anyway", async () => {
    const hevcOnly = [
      "#EXTM3U",
      '#EXT-X-STREAM-INF:BANDWIDTH=8000000,RESOLUTION=1920x1080,CODECS="hev1.1.2.L120,mp4a.40.2",STABLE-VARIANT-ID="1080p60"',
      SITE_MEDIA_URL,
    ].join("\n");
    const hevcFetch: typeof fetch = async (input, init) =>
      String(input) === SITE_MASTER_URL ? new Response(hevcOnly) : fakeTwitch(input, init);
    const adFreeFetch = createAdFreeFetch(hevcFetch, () => undefined);
    expect(await (await adFreeFetch(SITE_MASTER_URL)).text()).toBe(hevcOnly);
  });

  it("lets every other request through untouched", async () => {
    const adFreeFetch = createAdFreeFetch(fakeTwitch, () => undefined);
    routes.set("https://cdn.ttvnw.net/segment.mp4", "bytes");
    expect(await (await adFreeFetch("https://cdn.ttvnw.net/segment.mp4")).text()).toBe("bytes");
  });
});
