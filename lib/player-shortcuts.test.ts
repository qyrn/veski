import { describe, expect, it } from "vitest";
import {
  isPlayerShortcut,
  isSpeedHoldKey,
  type PressedKey,
  shortcutForKey,
} from "./player-shortcuts.ts";

function press(key: string, extra: Partial<PressedKey> = {}): PressedKey {
  return {
    key,
    code: "",
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...extra,
  };
}

describe("player shortcuts", () => {
  it("maps YouTube's letters, caps lock included", () => {
    expect(shortcutForKey(press("k"))).toEqual({ action: "toggle-play" });
    expect(shortcutForKey(press("K"))).toEqual({ action: "toggle-play" });
    expect(shortcutForKey(press("N", { shiftKey: true }))).toEqual({ action: "next-video" });
  });

  it("leaves space to press and hold, which plays on a tap and speeds up on a hold", () => {
    expect(shortcutForKey(press(" "))).toBeNull();
    expect(isSpeedHoldKey(press(" "))).toBe(true);
    expect(isSpeedHoldKey(press(" ", { ctrlKey: true }))).toBe(false);
    expect(isPlayerShortcut({ action: "speed-hold-start" })).toBe(true);
  });

  it("reads digits from the key position, so AZERTY works without shift", () => {
    expect(shortcutForKey(press("&", { code: "Digit1" }))).toEqual({
      action: "seek-to-fraction",
      fraction: 0.1,
    });
    expect(shortcutForKey(press("End", { code: "Numpad1" }))).toEqual({ action: "seek-to-end" });
  });

  it("uses ctrl only for chapters", () => {
    expect(shortcutForKey(press("ArrowRight", { ctrlKey: true }))).toEqual({
      action: "chapter-step",
      direction: 1,
    });
    expect(shortcutForKey(press("k", { ctrlKey: true }))).toBeNull();
    expect(shortcutForKey(press("k", { altKey: true }))).toBeNull();
  });

  it("validates shortcuts received by message", () => {
    expect(isPlayerShortcut({ action: "speed-step", direction: 1 })).toBe(true);
    expect(isPlayerShortcut({ action: "speed-step", direction: 3 })).toBe(false);
    expect(isPlayerShortcut({ action: "seek-to-fraction", fraction: 1.5 })).toBe(false);
    expect(isPlayerShortcut({ action: "eval" })).toBe(false);
  });
});
