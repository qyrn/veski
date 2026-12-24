const MAX_RETRIES = 2;
const RETRY_WINDOW_MS = 60_000;

export interface MediaRetryBudget {
  tryToSpend(nowMs: number): boolean;
}

export function createMediaRetryBudget(): MediaRetryBudget {
  let retriesAtMs: number[] = [];
  return {
    tryToSpend(nowMs) {
      retriesAtMs = retriesAtMs.filter((retryAtMs) => nowMs - retryAtMs < RETRY_WINDOW_MS);
      if (retriesAtMs.length >= MAX_RETRIES) return false;
      retriesAtMs.push(nowMs);
      return true;
    },
  };
}
