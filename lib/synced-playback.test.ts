import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncAudioToVideo } from "./synced-playback.ts";

class FakeMediaElement extends EventTarget {
  paused = true;
  ended = false;
  playbackRate = 1;
  volume = 1;
  muted = false;
  seeking = false;
  readyState = 4;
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
  const playback = syncAudioToVideo(
    video as unknown as HTMLVideoElement,
    audio as unknown as HTMLAudioElement,
  );
  video.play();
  return { video, audio, playback, leadingElement: playback.leadingElement };
}

describe("syncAudioToVideo", () => {
  let fakeDocument: FakeDocument;

  beforeEach(() => {
    fakeDocument = new FakeDocument();
    vi.stubGlobal("document", fakeDocument);
    vi.useFakeTimers();
    vi.stubGlobal("window", { setInterval: () => 0, setTimeout, clearTimeout });
  });

  afterEach(() => {
    vi.useRealTimers();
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

  function returnAfterBackground(seconds: number) {
    const pair = playingPair();
    fakeDocument.visibilityState = "hidden";
    pair.video.pause();
    pair.audio.advance(seconds);
    pair.video.readyState = 1;
    fakeDocument.setVisibility("visible");
    return pair;
  }

  function becomeReady(video: FakeMediaElement): void {
    video.readyState = 4;
    video.dispatchEvent(new Event("canplay"));
  }

  it("keeps the audio playing while the video loads its new position", () => {
    const { video, audio, leadingElement } = returnAfterBackground(42);
    video.dispatchEvent(new Event("waiting"));
    expect(video.currentTime).toBe(42.5);
    expect(audio.currentTime).toBe(42);
    expect(audio.paused).toBe(false);
    expect(leadingElement()).toBe(audio);
  });

  it("hands the lead back once the video is ready next to the audio", () => {
    const { video, audio, leadingElement } = returnAfterBackground(42);
    audio.advance(0.5);
    becomeReady(video);
    expect(video.paused).toBe(false);
    expect(audio.currentTime).toBe(42.5);
    expect(leadingElement()).toBe(video);
  });

  it("holds a video that is ready early until the audio arrives", () => {
    const { video, audio, leadingElement } = returnAfterBackground(42);
    becomeReady(video);
    expect(video.paused).toBe(true);
    expect(audio.paused).toBe(false);
    vi.advanceTimersByTime(500);
    expect(video.paused).toBe(false);
    expect(leadingElement()).toBe(video);
  });

  it("aims further ahead when the audio moved on during the loading", () => {
    const { video, audio } = returnAfterBackground(42);
    audio.advance(2.5);
    becomeReady(video);
    expect(video.currentTime).toBe(47);
    expect(audio.currentTime).toBe(44.5);
    expect(audio.paused).toBe(false);
  });

  it("moves the audio back after too many late attempts", () => {
    const { video, audio, leadingElement } = returnAfterBackground(42);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      audio.advance(10);
      becomeReady(video);
    }
    expect(audio.currentTime).toBe(video.currentTime);
    expect(leadingElement()).toBe(video);
  });

  it("pauses the audio when the user pauses during the catch-up", () => {
    const { video, audio, leadingElement } = returnAfterBackground(42);
    video.pause();
    expect(audio.paused).toBe(true);
    expect(leadingElement()).toBe(video);
  });

  it("follows a user seek made during the catch-up", () => {
    const { video, audio, leadingElement } = returnAfterBackground(42);
    video.currentTime = 10;
    expect(audio.currentTime).toBe(10);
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

  function pausedInHiddenTab() {
    const pair = playingPair();
    pair.video.advance(20);
    pair.audio.advance(20);
    pair.video.pause();
    fakeDocument.setVisibility("hidden");
    return pair;
  }

  it("plays only the audio when playback starts from a hidden tab", () => {
    const { video, audio, playback } = pausedInHiddenTab();
    playback.playInHiddenTab();
    expect(audio.paused).toBe(false);
    expect(video.paused).toBe(true);
    expect(audio.currentTime).toBe(20);
    expect(playback.leadingElement()).toBe(audio);
  });

  it("pauses and resumes the audio from a hidden tab without losing its position", () => {
    const { audio, playback } = pausedInHiddenTab();
    playback.playInHiddenTab();
    audio.advance(5);
    playback.pauseInHiddenTab();
    expect(audio.paused).toBe(true);
    playback.playInHiddenTab();
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(25);
  });

  it("pauses the audio that kept playing after Chrome paused the video", () => {
    const { video, audio, playback } = playingPair();
    fakeDocument.visibilityState = "hidden";
    video.pause();
    playback.pauseInHiddenTab();
    expect(audio.paused).toBe(true);
  });

  it("brings the video back next to the audio started from a hidden tab", () => {
    const { video, audio, playback } = pausedInHiddenTab();
    playback.playInHiddenTab();
    audio.advance(30);
    fakeDocument.setVisibility("visible");
    expect(video.paused).toBe(false);
    expect(video.currentTime).toBe(50.5);
    expect(audio.paused).toBe(false);
  });
});
