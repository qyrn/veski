export const FAILURE_KINDS = [
  "unavailable",
  "blocked",
  "extractor",
  "server-down",
  "playback",
] as const;

export type FailureKind = (typeof FAILURE_KINDS)[number];

export function isFailureKind(value: unknown): value is FailureKind {
  return FAILURE_KINDS.some((kind) => kind === value);
}
