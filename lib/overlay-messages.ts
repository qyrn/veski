import { isPlaybackOrder, type PlaybackOrder } from "./plasma-media-keys.ts";
import { type FailureKind, isFailureKind } from "./playback-failure.ts";
import { isPlayerShortcut, type PlayerShortcut } from "./player-shortcuts.ts";
import { isSponsorBlockSegment, type SponsorBlockSegment } from "./sponsorblock-segments.ts";

export const YOUTUBE_ORIGIN = "https://www.youtube.com";

export type PageToPlayerMessage =
  | { type: "veski:shortcut"; shortcut: PlayerShortcut }
  | { type: "veski:playback-order"; order: PlaybackOrder }
  | { type: "veski:seek"; seconds: number }
  | { type: "veski:resume"; seconds: number }
  | { type: "veski:skip"; from: number; to: number }
  | { type: "veski:sponsorblock-bar"; segments: SponsorBlockSegment[] };

export type PlayerToPageMessage =
  | { type: "veski:ended" }
  | { type: "veski:state"; time: number; paused: boolean; rate: number; live: boolean }
  | { type: "veski:next" }
  | { type: "veski:theater" }
  | { type: "veski:previous" }
  | { type: "veski:search" }
  | { type: "veski:failed"; kind: FailureKind; detail: string };

function readField(data: unknown, field: string): unknown {
  return typeof data === "object" && data !== null && field in data
    ? (data as Record<string, unknown>)[field]
    : undefined;
}

const isPlaybackPosition = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function isPageToPlayerMessage(data: unknown): data is PageToPlayerMessage {
  const type = readField(data, "type");
  if (type === "veski:shortcut") return isPlayerShortcut(readField(data, "shortcut"));
  if (type === "veski:playback-order") return isPlaybackOrder(readField(data, "order"));
  if (type === "veski:seek" || type === "veski:resume") {
    return isPlaybackPosition(readField(data, "seconds"));
  }
  if (type === "veski:skip") {
    const from = readField(data, "from");
    const to = readField(data, "to");
    return isPlaybackPosition(from) && isPlaybackPosition(to) && to > from;
  }
  if (type === "veski:sponsorblock-bar") {
    const segments = readField(data, "segments");
    return Array.isArray(segments) && segments.every(isSponsorBlockSegment);
  }
  return false;
}

export function isPlayerToPageMessage(data: unknown): data is PlayerToPageMessage {
  const type = readField(data, "type");
  if (type === "veski:state") {
    const numbers = [readField(data, "time"), readField(data, "rate")];
    const flags = [readField(data, "paused"), readField(data, "live")];
    return (
      numbers.every((value) => typeof value === "number" && Number.isFinite(value)) &&
      flags.every((value) => typeof value === "boolean")
    );
  }
  if (type === "veski:failed") {
    return isFailureKind(readField(data, "kind")) && typeof readField(data, "detail") === "string";
  }
  return ["veski:ended", "veski:next", "veski:theater", "veski:previous", "veski:search"].includes(
    String(type),
  );
}
