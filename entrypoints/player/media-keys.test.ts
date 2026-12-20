import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindMediaKeys } from "./media-keys.ts";

type Handler = (details: { seekOffset?: number; seekTime?: number }) => void;

describe("bindMediaKeys", () => {
  const handlers = new Map<string, Handler>();
  const leading = { paused: true, currentTime: 40 };
  const playback = {
    leadingElement: () => leading as HTMLMediaElement,
    playInHiddenTab: vi.fn(),
    pauseInHiddenTab: vi.fn(),
  };
  const runShortcut = vi.fn();

  function press(action: string, details: Parameters<Handler>[0] = {}): void {
    handlers.get(action)?.(details);
  }

  function bindInTab(visibilityState: DocumentVisibilityState, paused: boolean): void {
    vi.stubGlobal("document", { visibilityState });
    Object.assign(leading, { paused, currentTime: 40 });
    bindMediaKeys(() => playback, runShortcut);
  }

  beforeEach(() => {
    vi.stubGlobal("navigator", {
      mediaSession: {
        setActionHandler: (action: string, handler: Handler) => handlers.set(action, handler),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    handlers.clear();
  });

  it("uses the normal toggle on a visible tab", () => {
    bindInTab("visible", true);
    press("play");
    expect(runShortcut).toHaveBeenCalledWith({ action: "toggle-play" });
    expect(playback.playInHiddenTab).not.toHaveBeenCalled();
  });

  it("starts background playback on a hidden tab", () => {
    bindInTab("hidden", true);
    press("play");
    expect(playback.playInHiddenTab).toHaveBeenCalledOnce();
    expect(runShortcut).not.toHaveBeenCalled();
  });

  it("pauses background playback on a hidden tab", () => {
    bindInTab("hidden", false);
    press("pause");
    expect(playback.pauseInHiddenTab).toHaveBeenCalledOnce();
  });

  it("ignores a key that asks for the current state", () => {
    bindInTab("hidden", false);
    press("play");
    expect(playback.playInHiddenTab).not.toHaveBeenCalled();
  });

  it("seeks the element that leads on a hidden tab", () => {
    bindInTab("hidden", false);
    press("seekbackward");
    expect(leading.currentTime).toBe(30);
    press("seekto", { seekTime: 90 });
    expect(leading.currentTime).toBe(90);
    expect(runShortcut).not.toHaveBeenCalled();
  });
});
