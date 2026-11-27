import { isYoutubeVideoId } from "./stream-catalog.ts";

const TIMESTAMP_PATTERN = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/;

export function watchedVideoId(url: URL): string | null {
  if (url.pathname !== "/watch") return null;
  const videoId = url.searchParams.get("v");
  return videoId !== null && isYoutubeVideoId(videoId) ? videoId : null;
}

export function startSeconds(url: URL): number {
  const timestamp = url.searchParams.get("t");
  if (timestamp === null) return 0;
  const match = TIMESTAMP_PATTERN.exec(timestamp);
  if (match === null) return 0;
  const [, hours = "0", minutes = "0", seconds = "0"] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}
