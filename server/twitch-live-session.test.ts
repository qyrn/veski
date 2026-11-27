import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TwitchPlayerType } from "./twitch-api.ts";

const mediaByPlayerType = new Map<TwitchPlayerType, string>();

vi.mock("./twitch-api.ts", () => ({
  TWITCH_PLAYER_TYPES: ["embed", "popout", "frontpage"],
  TwitchChannelOffline: class extends Error {},
  fetchChannelInfo: async () => ({ title: "Live", thumbnailUrl: null }),
  fetchMasterPlaylist: async (_login: string, playerType: TwitchPlayerType) => ({
    text: [
      "#EXTM3U",
      '#EXT-X-STREAM-INF:BANDWIDTH=8042999,VIDEO="1080p60"',
      `https://playlist.ttvnw.net/${playerType}.m3u8`,
    ].join("\n"),
    expiresAtMs: Date.now() + 600_000,
  }),
  fetchMediaPlaylist: async (mediaUrl: string) => {
    const playerType = mediaUrl.match(/\/(\w+)\.m3u8$/)?.[1] as TwitchPlayerType;
    const playlist = mediaByPlayerType.get(playerType);
    if (playlist === undefined) throw new Error("gone");
    return playlist;
  },
}));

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

async function openSession(): Promise<{
  next: () => Promise<string | null>;
}> {
  const { openTwitchLive, twitchMediaPlaylist } = await import("./twitch-live-session.ts");
  const { sessionId } = await openTwitchLive("nix");
  return { next: () => twitchMediaPlaylist(sessionId, 0) };
}

describe("twitchMediaPlaylist", () => {
  beforeEach(() => {
    vi.resetModules();
    mediaByPlayerType.clear();
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("serves the embed playlist while it has no ad", async () => {
    mediaByPlayerType.set("embed", playlist("live", "live"));
    const session = await openSession();
    expect(await session.next()).toBe(playlist("live", "live"));
  });

  it("switches to a backup player type when embed gets an ad", async () => {
    mediaByPlayerType.set("embed", playlist("live", "Amazon|1"));
    mediaByPlayerType.set("popout", playlist("Amazon|2", "live"));
    mediaByPlayerType.set("frontpage", playlist("live", "live"));
    const session = await openSession();
    expect(await session.next()).toBe(playlist("live", "live"));
  });

  it("cuts the ad out when every player type has one", async () => {
    mediaByPlayerType.set("embed", playlist("Amazon|1", "live"));
    mediaByPlayerType.set("popout", playlist("Amazon|1", "live"));
    mediaByPlayerType.set("frontpage", playlist("Amazon|1", "live"));
    const session = await openSession();
    const served = (await session.next()) ?? "";
    expect(served).not.toContain("Amazon");
    expect(served).toContain("#EXT-X-MEDIA-SEQUENCE:101");
  });

  it("holds the last clean playlist while the ad runs everywhere", async () => {
    mediaByPlayerType.set("embed", playlist("live", "live"));
    const session = await openSession();
    const clean = await session.next();
    for (const playerType of ["embed", "popout", "frontpage"] as const) {
      mediaByPlayerType.set(playerType, playlist("live", "Amazon|1"));
    }
    expect(await session.next()).toBe(clean);
  });

  it("answers nothing for an unknown session or quality", async () => {
    const { twitchMediaPlaylist } = await import("./twitch-live-session.ts");
    expect(await twitchMediaPlaylist("0".repeat(32), 0)).toBeNull();
    mediaByPlayerType.set("embed", playlist("live"));
    const { openTwitchLive } = await import("./twitch-live-session.ts");
    const { sessionId } = await openTwitchLive("nix");
    expect(await twitchMediaPlaylist(sessionId, 7)).toBeNull();
  });
});
