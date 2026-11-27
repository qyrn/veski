import { isYoutubeVideoId } from "./stream-catalog.ts";

export type PrefetchPriority = "intent" | "visible";

export interface PrefetchMessage {
  type: "veski:prefetch";
  videoId: string;
  priority: PrefetchPriority;
}

export function isPrefetchPriority(value: unknown): value is PrefetchPriority {
  return value === "intent" || value === "visible";
}

export function isPrefetchMessage(data: unknown): data is PrefetchMessage {
  if (typeof data !== "object" || data === null) return false;
  const type = "type" in data ? data.type : undefined;
  const videoId = "videoId" in data ? data.videoId : undefined;
  const priority = "priority" in data ? data.priority : undefined;
  return (
    type === "veski:prefetch" &&
    typeof videoId === "string" &&
    isYoutubeVideoId(videoId) &&
    isPrefetchPriority(priority)
  );
}
