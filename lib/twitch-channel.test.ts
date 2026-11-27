import { describe, expect, it } from "vitest";
import { twitchChannelName, twitchLiveChannel } from "./twitch-channel.ts";

const channelOf = (href: string): string | null => twitchLiveChannel(new URL(href));

describe("twitchLiveChannel", () => {
  it("reads the channel of a channel page", () => {
    expect(channelOf("https://www.twitch.tv/MontanaBlack88")).toBe("montanablack88");
    expect(channelOf("https://www.twitch.tv/nix?referrer=raid")).toBe("nix");
  });

  it("ignores pages that are not a live channel", () => {
    expect(channelOf("https://www.twitch.tv/")).toBeNull();
    expect(channelOf("https://www.twitch.tv/directory")).toBeNull();
    expect(channelOf("https://www.twitch.tv/nix/videos")).toBeNull();
    expect(channelOf("https://www.twitch.tv/videos/2345678901")).toBeNull();
    expect(channelOf("https://www.twitch.tv/popout/nix/chat")).toBeNull();
    expect(channelOf("https://m.twitch.tv/nix")).toBeNull();
  });
});

describe("twitchChannelName", () => {
  it("refuses anything that could break out of a query", () => {
    expect(twitchChannelName('nix") { id } #')).toBeNull();
    expect(twitchChannelName("a".repeat(26))).toBeNull();
    expect(twitchChannelName("kato_junichi0817")).toBe("kato_junichi0817");
  });
});
