import type { ForwardedPlayerKey } from "./overlay-messages.ts";

const SHORT_SEEK_SECONDS = 5;
const LONG_SEEK_SECONDS = 10;
const VOLUME_STEP = 0.05;

function seekBy(video: HTMLVideoElement, offsetSeconds: number): void {
  const duration = Number.isFinite(video.duration) ? video.duration : Number.POSITIVE_INFINITY;
  video.currentTime = Math.min(Math.max(video.currentTime + offsetSeconds, 0), duration);
}

export type SeekOrVolumeKey = Exclude<ForwardedPlayerKey, "k" | " " | "c">;

export function changeVolume(video: HTMLVideoElement, direction: 1 | -1): void {
  const nextVolume = Math.round((video.volume + direction * VOLUME_STEP) * 100) / 100;
  video.volume = Math.min(Math.max(nextVolume, 0), 1);
  video.muted = video.volume === 0;
}

export function applyPlayerKey(video: HTMLVideoElement, key: SeekOrVolumeKey): void {
  if (/^[0-9]$/.test(key)) {
    if (Number.isFinite(video.duration)) video.currentTime = (video.duration * Number(key)) / 10;
    return;
  }
  switch (key) {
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
