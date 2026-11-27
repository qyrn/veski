import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncAudioToVideo } from "./synced-playback.ts";

class FakeMediaElement extends EventTarget {
  paused = true;
  ended = false;
  playbackRate = 1;
  volume = 1;
  muted = false;
  private position = 0;

  get currentTime(): number {
    return this.position;
  }

  set currentTime(seconds: number) {
    this.position = seconds;
    this.dispatchEvent(new Event("seeking"));
  }

  advance(seconds: number): void {
    this.position += seconds;
  }

  play(): Promise<void> {
    if (this.paused) {
      this.paused = false;
      this.dispatchEvent(new Event("play"));
    }
    return Promise.resolve();
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
}

class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  setVisibility(state: DocumentVisibilityState): void {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

function playingPair() {
  const video = new FakeMediaElement();
  const audio = new FakeMediaElement();
  const leadingElement = syncAudioToVideo(
    video as unknown as HTMLVideoElement,
    audio as unknown as HTMLAudioElement,
  );
  video.play();
  return { video, audio, leadingElement };
}

describe("syncAudioToVideo", () => {
  let fakeDocument: FakeDocument;

  beforeEach(() => {
    fakeDocument = new FakeDocument();
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("window", { setInterval: () => 0 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("pauses the audio when the video is paused on a visible tab", () => {
    const { video, audio, leadingElement } = playingPair();
    video.pause();
    expect(audio.paused).toBe(true);
    expect(leadingElement()).toBe(video);
  });

  it("keeps the audio playing when Chrome pauses the video of a hidden tab", () => {
    const { video, audio, leadingElement } = playingPair();
    fakeDocument.visibilityState = "hidden";
    video.pause();
    expect(audio.paused).toBe(false);
    expect(leadingElement()).toBe(audio);
  });

  it("moves the video to the audio position when the tab is shown again", () => {
    const { video, audio, leadingElement } = playingPair();
    fakeDocument.visibilityState = "hidden";
    video.pause();
    audio.advance(42);
    fakeDocument.setVisibility("visible");
    expect(video.currentTime).toBe(42);
    expect(video.paused).toBe(false);
    expect(audio.paused).toBe(false);
    expect(leadingElement()).toBe(video);
  });

  it("stays paused on return when the audio was paused in the background", () => {
    const { video, audio } = playingPair();
    fakeDocument.visibilityState = "hidden";
    video.pause();
    audio.advance(10);
    audio.pause();
    fakeDocument.setVisibility("visible");
    expect(video.currentTime).toBe(10);
    expect(video.paused).toBe(true);
  });
});
