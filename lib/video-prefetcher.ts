import type { PrefetchMessage, PrefetchPriority } from "./prefetch-message.ts";
import { watchedVideoId } from "./youtube-url.ts";

const HOVER_DELAY_MS = 150;
const UP_NEXT_DELAY_MS = 2500;
const RECOMMENDATIONS_TO_PREFETCH = 2;
const VISIBILITY_SCAN_MS = 1000;
const VISIBLE_FOR_MS = 1500;
const MIN_THUMBNAIL_WIDTH = 120;
const MIN_THUMBNAIL_HEIGHT = 60;

type SendPrefetch = (message: PrefetchMessage) => void;

function videoIdOfLink(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const link = target.closest<HTMLAnchorElement>('a[href*="/watch?v="]');
  return link === null ? null : watchedVideoId(new URL(link.href));
}

function upNextVideoIds(): string[] {
  const links = [
    document.querySelector<HTMLAnchorElement>("a.ytp-next-button[href]"),
    ...document.querySelectorAll<HTMLAnchorElement>('#secondary a[href*="/watch?v="]'),
  ];
  const videoIds = links
    .map((link) => (link === null ? null : watchedVideoId(new URL(link.href))))
    .filter((videoId): videoId is string => videoId !== null);
  return [...new Set(videoIds)].slice(0, RECOMMENDATIONS_TO_PREFETCH + 1);
}

function isVisibleThumbnail(link: HTMLAnchorElement): boolean {
  const bounds = link.getBoundingClientRect();
  if (bounds.width < MIN_THUMBNAIL_WIDTH || bounds.height < MIN_THUMBNAIL_HEIGHT) return false;
  return (
    bounds.bottom > 0 &&
    bounds.right > 0 &&
    bounds.top < window.innerHeight &&
    bounds.left < window.innerWidth
  );
}

function visibleThumbnailIds(): Set<string> {
  const videoIds = new Set<string>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href*="/watch?v="]')) {
    if (!isVisibleThumbnail(link)) continue;
    const videoId = watchedVideoId(new URL(link.href));
    if (videoId !== null) videoIds.add(videoId);
  }
  return videoIds;
}

export function startVideoPrefetcher(send: SendPrefetch): void {
  const sentPriority = new Map<string, PrefetchPriority>();
  const visibleSince = new Map<string, number>();
  let hoverTimer: number | undefined;

  const prefetch = (videoId: string | null, priority: PrefetchPriority): void => {
    if (videoId === null) return;
    const alreadySent = sentPriority.get(videoId);
    if (alreadySent === "intent" || alreadySent === priority) return;
    sentPriority.set(videoId, priority);
    send({ type: "veski:prefetch", videoId, priority });
  };

  const scanVisibleThumbnails = (): void => {
    if (document.visibilityState !== "visible") return;
    const nowMs = Date.now();
    const visibleIds = visibleThumbnailIds();
    for (const videoId of visibleSince.keys()) {
      if (!visibleIds.has(videoId)) visibleSince.delete(videoId);
    }
    for (const videoId of visibleIds) {
      const since = visibleSince.get(videoId) ?? nowMs;
      visibleSince.set(videoId, since);
      if (nowMs - since >= VISIBLE_FOR_MS) prefetch(videoId, "visible");
    }
  };

  document.addEventListener("pointerover", (event) => {
    const videoId = videoIdOfLink(event.target);
    window.clearTimeout(hoverTimer);
    if (videoId !== null) {
      hoverTimer = window.setTimeout(() => prefetch(videoId, "intent"), HOVER_DELAY_MS);
    }
  });
  document.addEventListener(
    "pointerdown",
    (event) => prefetch(videoIdOfLink(event.target), "intent"),
    { capture: true },
  );
  document.addEventListener("yt-navigate-finish", () => {
    window.setTimeout(() => {
      for (const videoId of upNextVideoIds()) prefetch(videoId, "intent");
    }, UP_NEXT_DELAY_MS);
  });
  window.setInterval(scanVisibleThumbnails, VISIBILITY_SCAN_MS);
}
