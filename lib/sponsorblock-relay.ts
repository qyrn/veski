import { fetchSponsorBlockSegments, type SponsorBlockSegment } from "./sponsorblock-segments.ts";

const CHECK_INTERVAL_MS = 1000;

function sponsorBlockColor(category: string): string | null {
  const color = getComputedStyle(document.documentElement)
    .getPropertyValue(`--sb-category-${category}`)
    .trim();
  return color === "" ? null : color;
}

export function relaySponsorBlockSegments(
  videoId: string,
  deliver: (segments: SponsorBlockSegment[]) => boolean,
  signal: AbortSignal,
): void {
  let segments: Promise<SponsorBlockSegment[]> | null = null;
  const timer = window.setInterval(() => {
    if (sponsorBlockColor("sponsor") === null) return;
    segments ??= fetchSponsorBlockSegments(videoId, sponsorBlockColor).catch(() => []);
    segments.then((found) => {
      if (!signal.aborted && deliver(found)) window.clearInterval(timer);
    });
  }, CHECK_INTERVAL_MS);
  signal.addEventListener("abort", () => window.clearInterval(timer));
}
