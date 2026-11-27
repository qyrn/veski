import { isResolvedOrPending, resolveVideo } from "./youtube-resolver.ts";

const MAX_PARALLEL_PREFETCHES = 2;
const MAX_QUEUED_PREFETCHES = 8;
const MAX_PREFETCHES_PER_MINUTE = 15;
const ONE_MINUTE_MS = 60_000;

const queuedVideoIds: string[] = [];
const recentStartTimes: number[] = [];
let runningPrefetches = 0;

function underRateLimit(nowMs: number): boolean {
  while (recentStartTimes.length > 0 && (recentStartTimes[0] ?? 0) <= nowMs - ONE_MINUTE_MS) {
    recentStartTimes.shift();
  }
  return recentStartTimes.length < MAX_PREFETCHES_PER_MINUTE;
}

function pump(): void {
  while (runningPrefetches < MAX_PARALLEL_PREFETCHES && queuedVideoIds.length > 0) {
    const nowMs = Date.now();
    if (!underRateLimit(nowMs)) return;
    const videoId = queuedVideoIds.pop();
    if (videoId === undefined || isResolvedOrPending(videoId)) continue;
    recentStartTimes.push(nowMs);
    runningPrefetches += 1;
    resolveVideo(videoId)
      .catch(() => undefined)
      .finally(() => {
        runningPrefetches -= 1;
        pump();
      });
  }
}

export function prefetchVideo(videoId: string): void {
  if (isResolvedOrPending(videoId)) return;
  const existingIndex = queuedVideoIds.indexOf(videoId);
  if (existingIndex !== -1) queuedVideoIds.splice(existingIndex, 1);
  queuedVideoIds.push(videoId);
  if (queuedVideoIds.length > MAX_QUEUED_PREFETCHES) queuedVideoIds.shift();
  pump();
}
