import type { ForwardedPlayerKey } from "./overlay-messages.ts";

const SHORT_SEEK_SECONDS = 5;
const LONG_SEEK_SECONDS = 10;

function seekBy(video: HTMLVideoElement, offsetSeconds: number): void {
  const duration = Number.isFinite(video.duration) ? video.duration : Number.POSITIVE_INFINITY;
  video.currentTime = Math.min(Math.max(video.currentTime + offsetSeconds, 0), duration);
}

export function applyPlayerKey(video: HTMLVideoElement, key: ForwardedPlayerKey): void {
  switch (key) {
    case "k":
    case " ":
      if (video.paused) video.play().catch(() => undefined);
      else video.pause();
      return;
    case "j":
      seekBy(video, -LONG_SEEK_SECONDS);
      return;
    case "l":
      seekBy(video, LONG_SEEK_SECONDS);
      return;
    case "ArrowLeft":
      seekBy(video, -SHORT_SEEK_SECONDS);
      return;
    case "ArrowRight":
      seekBy(video, SHORT_SEEK_SECONDS);
      return;
    case "m":
      video.muted = !video.muted;
      return;
  }
}
