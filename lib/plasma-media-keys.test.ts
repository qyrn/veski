import { afterEach, describe, expect, it, vi } from "vitest";
import { interceptPlasmaMediaKeys, readPlasmaPlaybackOrder } from "./plasma-media-keys.ts";

function plasmaSends(detail: unknown): Event {
  const event = new CustomEvent("org.kde.pbi.event", { detail, cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe("readPlasmaPlaybackOrder", () => {
  it("reads play and pause", () => {
    expect(readPlasmaPlaybackOrder({ action: "mpris", mprisCallbackName: "play" })).toBe("play");
    expect(readPlasmaPlaybackOrder({ action: "mpris", mprisCallbackName: "pause" })).toBe("pause");
  });

  it("ignores everything else", () => {
    for (const detail of [
      null,
      "play",
      { action: "unload" },
      { action: "mediaSessionsRegister", mprisCallbackName: "play" },
      { action: "mpris", mprisCallbackName: "nexttrack" },
    ]) {
      expect(readPlasmaPlaybackOrder(detail)).toBeNull();
    }
  });
});

describe("interceptPlasmaMediaKeys", () => {
  afterEach(() => vi.unstubAllGlobals());

  function install(veskiPlays: boolean) {
    vi.stubGlobal("window", new EventTarget());
    const takeOver = vi.fn(() => veskiPlays);
    const youtube = vi.fn();
    interceptPlasmaMediaKeys(takeOver);
    window.addEventListener("org.kde.pbi.event", youtube);
    return { takeOver, youtube };
  }

  it("keeps the order away from YouTube while Veski plays", () => {
    const { takeOver, youtube } = install(true);
    plasmaSends({ action: "mpris", mprisCallbackName: "play" });
    expect(takeOver).toHaveBeenCalledWith("play");
    expect(youtube).not.toHaveBeenCalled();
  });

  it("leaves the order to YouTube without Veski", () => {
    const { youtube } = install(false);
    plasmaSends({ action: "mpris", mprisCallbackName: "pause" });
    expect(youtube).toHaveBeenCalledOnce();
  });

  it("lets the other Plasma events through", () => {
    const { takeOver, youtube } = install(true);
    plasmaSends({ action: "mediaSessionsRegister" });
    expect(takeOver).not.toHaveBeenCalled();
    expect(youtube).toHaveBeenCalledOnce();
  });
});
