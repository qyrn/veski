export interface RelayedSkip {
  from: number;
  to: number;
}

export type RelayedSkipDecision = "jump" | "wait" | "drop";

const EARLY_JUMP_TOLERANCE_SECONDS = 0.25;
const MAX_WAIT_SECONDS = 10;

export function decideRelayedSkip(currentTime: number, skip: RelayedSkip): RelayedSkipDecision {
  if (currentTime >= skip.to) return "drop";
  if (currentTime >= skip.from - EARLY_JUMP_TOLERANCE_SECONDS) return "jump";
  if (currentTime >= skip.from - MAX_WAIT_SECONDS) return "wait";
  return "drop";
}
