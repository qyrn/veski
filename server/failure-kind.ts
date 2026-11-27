import type { FailureKind } from "../lib/playback-failure.ts";

const UNAVAILABLE_PATTERN =
  /private video|video unavailable|has been removed|confirm your age|members-only|not available in your country|recording is not available|premieres in/i;
const BOT_CHECK_PATTERN = /confirm you.re not a bot/i;

function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const stderr = "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
  return `${error.message}\n${stderr}`;
}

export function isBotCheck(error: unknown): boolean {
  return BOT_CHECK_PATTERN.test(errorText(error));
}

export function classifyResolveFailure(error: unknown): FailureKind {
  const text = errorText(error);
  if (UNAVAILABLE_PATTERN.test(text)) return "unavailable";
  if (BOT_CHECK_PATTERN.test(text)) return "blocked";
  return "extractor";
}
