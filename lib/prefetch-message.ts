import { isYoutubeVideoId } from "./stream-catalog.ts";

export interface PrefetchMessage {
  type: "veski:prefetch";
  videoId: string;
}

export function isPrefetchMessage(data: unknown): data is PrefetchMessage {
  if (typeof data !== "object" || data === null) return false;
  const type = "type" in data ? data.type : undefined;
  const videoId = "videoId" in data ? data.videoId : undefined;
  return type === "veski:prefetch" && typeof videoId === "string" && isYoutubeVideoId(videoId);
}
