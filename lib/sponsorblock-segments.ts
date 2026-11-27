export interface SponsorBlockSegment {
  start: number;
  end: number;
  color: string;
}

const API_ORIGIN = "https://sponsor.ajay.app";
const HASH_PREFIX_LENGTH = 4;
const BAR_CATEGORIES = [
  "sponsor",
  "selfpromo",
  "interaction",
  "intro",
  "outro",
  "preview",
  "hook",
  "filler",
  "music_offtopic",
] as const;
const BAR_ACTION_TYPES = ["skip", "mute"] as const;
const CSS_COLOR_PATTERN = /^(#[\da-f]{3,8}|rgba?\([\d.,\s%]+\))$/i;

export function isSponsorBlockSegment(value: unknown): value is SponsorBlockSegment {
  if (typeof value !== "object" || value === null) return false;
  const { start, end, color } = value as Record<string, unknown>;
  return (
    typeof start === "number" &&
    typeof end === "number" &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    end > start &&
    typeof color === "string" &&
    CSS_COLOR_PATTERN.test(color)
  );
}

export async function hashPrefix(videoId: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(videoId));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, HASH_PREFIX_LENGTH);
}

export function pickVideoSegments(
  response: unknown,
  videoId: string,
  colorOf: (category: string) => string | null,
): SponsorBlockSegment[] {
  if (!Array.isArray(response)) return [];
  const entry: unknown = response.find(
    (candidate: unknown) =>
      typeof candidate === "object" &&
      candidate !== null &&
      (candidate as Record<string, unknown>).videoID === videoId,
  );
  const segments = (entry as Record<string, unknown> | undefined)?.segments;
  if (!Array.isArray(segments)) return [];
  return segments.flatMap((segment: unknown) => {
    if (typeof segment !== "object" || segment === null) return [];
    const { category, segment: bounds } = segment as Record<string, unknown>;
    if (typeof category !== "string" || !Array.isArray(bounds)) return [];
    const candidate = { start: bounds[0], end: bounds[1], color: colorOf(category) };
    return isSponsorBlockSegment(candidate) ? [candidate] : [];
  });
}

export async function fetchSponsorBlockSegments(
  videoId: string,
  colorOf: (category: string) => string | null,
): Promise<SponsorBlockSegment[]> {
  const query = new URLSearchParams({
    categories: JSON.stringify(BAR_CATEGORIES),
    actionTypes: JSON.stringify(BAR_ACTION_TYPES),
  });
  const response = await fetch(
    `${API_ORIGIN}/api/skipSegments/${await hashPrefix(videoId)}?${query}`,
  );
  if (!response.ok) return [];
  return pickVideoSegments(await response.json(), videoId, colorOf);
}
