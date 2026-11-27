import { type FailureKind, isFailureKind } from "./playback-failure.ts";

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
] as const;

export type ForwardedPlayerKey = (typeof FORWARDED_PLAYER_KEYS)[number];

export type PageToPlayerMessage =
  | { type: "veski:key"; key: ForwardedPlayerKey }
  | { type: "veski:seek"; seconds: number };

export type PlayerToPageMessage =
  | { type: "veski:ended" }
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

export function isPageToPlayerMessage(data: unknown): data is PageToPlayerMessage {
  const type = readField(data, "type");
  if (type === "veski:key") {
    const key = readField(data, "key");
    return typeof key === "string" && isForwardedPlayerKey(key);
  }
  if (type === "veski:seek") {
    const seconds = readField(data, "seconds");
    return typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0;
  }
  return false;
}

export function isPlayerToPageMessage(data: unknown): data is PlayerToPageMessage {
  const type = readField(data, "type");
  if (type === "veski:failed") {
    return isFailureKind(readField(data, "kind")) && typeof readField(data, "detail") === "string";
  }
  return type === "veski:ended" || type === "veski:next" || type === "veski:theater";
}
