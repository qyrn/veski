import type { Direction } from "./player-shortcuts.ts";

export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

const VOLUME_STEP = 0.05;
const DEFAULT_FRAME_RATE = 30;
const CHAPTER_RESTART_GRACE_SECONDS = 1;

export function clampedSeekTarget(current: number, offset: number, duration: number): number {
  const end = Number.isFinite(duration) ? duration : Number.POSITIVE_INFINITY;
  return Math.min(Math.max(current + offset, 0), end);
}

export function steppedVolume(volume: number, direction: Direction): number {
  const next = Math.round((volume + direction * VOLUME_STEP) * 100) / 100;
  return Math.min(Math.max(next, 0), 1);
}

export function steppedSpeed(speed: number, direction: Direction): number {
  if (direction === 1) return PLAYBACK_SPEEDS.find((candidate) => candidate > speed) ?? speed;
  return PLAYBACK_SPEEDS.findLast((candidate) => candidate < speed) ?? speed;
}

export function frameDuration(frameRate: number | null): number {
  return 1 / (frameRate !== null && frameRate > 0 ? frameRate : DEFAULT_FRAME_RATE);
}

export function chapterStepTarget(
  chapterStarts: readonly number[],
  current: number,
  direction: Direction,
): number | null {
  if (direction === 1) return chapterStarts.find((start) => start > current) ?? null;
  return chapterStarts.findLast((start) => start < current - CHAPTER_RESTART_GRACE_SECONDS) ?? null;
}
