import type { PrefetchPriority } from "../lib/prefetch-message.ts";
import { botCheckIsRecent } from "./bot-check-window.ts";
import { isResolvedOrPending, resolveVideo } from "./youtube-resolver.ts";

const MAX_PARALLEL_PREFETCHES = 2;
const MAX_PARALLEL_VISIBLE_PREFETCHES = 2;
const MAX_QUEUED_PER_PRIORITY = 8;
const MAX_PREFETCHES_PER_MINUTE = 10;
const ONE_MINUTE_MS = 60_000;

const queues: Record<PrefetchPriority, string[]> = { intent: [], visible: [] };
const running: Record<PrefetchPriority, number> = { intent: 0, visible: 0 };
const recentStartTimes: number[] = [];
let retryTimer: ReturnType<typeof setTimeout> | undefined;

function forgetOldStarts(nowMs: number): void {
  while (recentStartTimes.length > 0 && (recentStartTimes[0] ?? 0) <= nowMs - ONE_MINUTE_MS) {
    recentStartTimes.shift();
  }
}

function retryWhenRateLimitClears(): void {
  if (retryTimer !== undefined) return;
  const oldestStart = recentStartTimes[0] ?? Date.now();
  retryTimer = setTimeout(
    () => {
      retryTimer = undefined;
      pump();
    },
    Math.max(oldestStart + ONE_MINUTE_MS - Date.now(), 0),
  );
}

function nextPriority(): PrefetchPriority | null {
  const totalRunning = running.intent + running.visible;
  if (totalRunning >= MAX_PARALLEL_PREFETCHES) return null;
  if (queues.intent.length > 0) return "intent";
  const visibleAllowed =
    queues.intent.length === 0 && running.visible < MAX_PARALLEL_VISIBLE_PREFETCHES;
  return visibleAllowed && queues.visible.length > 0 ? "visible" : null;
}

function dropQueuedPrefetches(): void {
  queues.intent.length = 0;
  queues.visible.length = 0;
}

function pump(): void {
  if (botCheckIsRecent()) {
    dropQueuedPrefetches();
    return;
  }
  for (let priority = nextPriority(); priority !== null; priority = nextPriority()) {
    const nowMs = Date.now();
    forgetOldStarts(nowMs);
    if (recentStartTimes.length >= MAX_PREFETCHES_PER_MINUTE) {
      retryWhenRateLimitClears();
      return;
    }
    const videoId = priority === "intent" ? queues.intent.pop() : queues.visible.shift();
    if (videoId === undefined || isResolvedOrPending(videoId)) continue;
    const startedPriority = priority;
    recentStartTimes.push(nowMs);
    running[startedPriority] += 1;
    console.log(`prefetch ${startedPriority} ${videoId}`);
    resolveVideo(videoId)
      .catch(() => undefined)
      .finally(() => {
        running[startedPriority] -= 1;
        pump();
      });
  }
}

export function prefetchVideo(videoId: string, priority: PrefetchPriority): void {
  if (isResolvedOrPending(videoId)) return;
  if (priority === "visible" && queues.intent.includes(videoId)) return;
  for (const queue of Object.values(queues)) {
    const existingIndex = queue.indexOf(videoId);
    if (existingIndex !== -1) queue.splice(existingIndex, 1);
  }
  const queue = queues[priority];
  queue.push(videoId);
  if (queue.length > MAX_QUEUED_PER_PRIORITY) {
    if (priority === "intent") queue.shift();
    else queue.pop();
  }
  pump();
}
