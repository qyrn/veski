import { describe, expect, it } from "vitest";
import { twitchChannelName } from "./twitch-channel.ts";

describe("twitchChannelName", () => {
  it("accepts real channel names, lowercased", () => {
    expect(twitchChannelName("MontanaBlack88")).toBe("montanablack88");
    expect(twitchChannelName("kato_junichi0817")).toBe("kato_junichi0817");
  });

  it("refuses anything that could break out of a query", () => {
    expect(twitchChannelName('nix") { id } #')).toBeNull();
    expect(twitchChannelName("a".repeat(26))).toBeNull();
  });
});
