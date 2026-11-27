import { describe, expect, it } from "vitest";
import { decideRelayedSkip } from "./relayed-skip.ts";

describe("decideRelayedSkip", () => {
  const sponsor = { from: 60, to: 95 };

  it("waits for Veski to reach a skip YouTube made ahead of it", () => {
    expect(decideRelayedSkip(57.5, sponsor)).toBe("wait");
  });

  it("jumps once Veski reaches the start of the skipped part", () => {
    expect(decideRelayedSkip(59.9, sponsor)).toBe("jump");
    expect(decideRelayedSkip(62, sponsor)).toBe("jump");
  });

  it("drops a skip Veski is already past or far from", () => {
    expect(decideRelayedSkip(95, sponsor)).toBe("drop");
    expect(decideRelayedSkip(30, sponsor)).toBe("drop");
  });
});
