import { type FailureKind, isFailureKind } from "./playback-failure.ts";
import { isSponsorBlockSegment, type SponsorBlockSegment } from "./sponsorblock-segments.ts";

export const YOUTUBE_ORIGIN = "https://www.youtube.com";

export const FORWARDED_PLAYER_KEYS = [
  "k",
  " ",
  "j",
  "l",
  "ArrowLeft",
  "ArrowRight",
  "m",
  "c",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
] as const;

export type ForwardedPlayerKey = (typeof FORWARDED_PLAYER_KEYS)[number];

export type PageToPlayerMessage =
  | { type: "veski:key"; key: ForwardedPlayerKey }
  | { type: "veski:seek"; seconds: number }
  | { type: "veski:resume"; seconds: number }
  | { type: "veski:skip"; from: number; to: number }
  | { type: "veski:sponsorblock-bar"; segments: SponsorBlockSegment[] };

export type PlayerToPageMessage =
  | { type: "veski:ended" }
  | { type: "veski:state"; time: number; paused: boolean; rate: number; live: boolean }
  | { type: "veski:next" }
  | { type: "veski:theater" }
  | { type: "veski:failed"; kind: FailureKind; detail: string };

export function isForwardedPlayerKey(key: string): key is ForwardedPlayerKey {
  return FORWARDED_PLAYER_KEYS.some((forwardedKey) => forwardedKey === key);
}

function readField(data: unknown, field: string): unknown {
  return typeof data === "object" && data !== null && field in data
    ? (data as Record<string, unknown>)[field]
    : undefined;
}

const isPlaybackPosition = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function isPageToPlayerMessage(data: unknown): data is PageToPlayerMessage {
  const type = readField(data, "type");
  if (type === "veski:key") {
    const key = readField(data, "key");
    return typeof key === "string" && isForwardedPlayerKey(key);
  }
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
  return type === "veski:ended" || type === "veski:next" || type === "veski:theater";
}
