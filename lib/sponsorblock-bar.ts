import { findMoviePlayer } from "./youtube-page.ts";

export interface SponsorBlockSegment {
  start: number;
  end: number;
  color: string;
  opacity: number;
}

const CHECK_INTERVAL_MS = 1000;
const CSS_COLOR_PATTERN = /^rgba?\([\d.,\s%]+\)$/;

export function isSponsorBlockSegment(value: unknown): value is SponsorBlockSegment {
  if (typeof value !== "object" || value === null) return false;
  const { start, end, color, opacity } = value as Record<string, unknown>;
  const isFraction = (field: unknown): field is number =>
    typeof field === "number" && Number.isFinite(field) && field >= 0 && field <= 1;
  return (
    isFraction(start) &&
    isFraction(end) &&
    isFraction(opacity) &&
    end > start &&
    typeof color === "string" &&
    CSS_COLOR_PATTERN.test(color)
  );
}

export function percentToFraction(percent: string): number | null {
  const match = /^(-?[\d.]+)%$/.exec(percent.trim());
  if (match === null) return null;
  const fraction = Number(match[1]) / 100;
  return Number.isFinite(fraction) ? Math.min(Math.max(fraction, 0), 1) : null;
}

function readSegment(bar: HTMLElement): SponsorBlockSegment | null {
  const start = percentToFraction(bar.style.left);
  const right = percentToFraction(bar.style.right);
  if (start === null || right === null) return null;
  const computed = getComputedStyle(bar);
  const segment = {
    start,
    end: 1 - right,
    color: computed.backgroundColor,
    opacity: Number(computed.opacity),
  };
  return isSponsorBlockSegment(segment) ? segment : null;
}

function readSponsorBlockBar(): SponsorBlockSegment[] {
  const previewBar = findMoviePlayer()?.querySelector("#previewbar");
  if (previewBar === null || previewBar === undefined) return [];
  return [...previewBar.querySelectorAll<HTMLElement>("li.previewbar")]
    .map(readSegment)
    .filter((segment) => segment !== null);
}

export function relaySponsorBlockBar(
  deliver: (segments: SponsorBlockSegment[]) => boolean,
  signal: AbortSignal,
): void {
  let delivered: string | null = null;
  const check = (): void => {
    const segments = readSponsorBlockBar();
    const serialized = JSON.stringify(segments);
    if (serialized === delivered) return;
    if (deliver(segments)) delivered = serialized;
  };
  const timer = window.setInterval(check, CHECK_INTERVAL_MS);
  signal.addEventListener("abort", () => window.clearInterval(timer));
}
