import type { PrefetchMessage } from "./prefetch-message.ts";
import { watchedVideoId } from "./youtube-url.ts";

const HOVER_DELAY_MS = 150;
const UP_NEXT_DELAY_MS = 2500;
const RECOMMENDATIONS_TO_PREFETCH = 2;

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

export function startVideoPrefetcher(send: SendPrefetch): void {
  const requested = new Set<string>();
  let hoverTimer: number | undefined;

  const prefetch = (videoId: string | null): void => {
    if (videoId === null || requested.has(videoId)) return;
    requested.add(videoId);
    send({ type: "veski:prefetch", videoId });
  };

  document.addEventListener("pointerover", (event) => {
    const videoId = videoIdOfLink(event.target);
    window.clearTimeout(hoverTimer);
    if (videoId !== null) hoverTimer = window.setTimeout(() => prefetch(videoId), HOVER_DELAY_MS);
  });
  document.addEventListener("pointerdown", (event) => prefetch(videoIdOfLink(event.target)), {
    capture: true,
  });
  document.addEventListener("yt-navigate-finish", () => {
    window.setTimeout(() => {
      for (const videoId of upNextVideoIds()) prefetch(videoId);
    }, UP_NEXT_DELAY_MS);
  });
}
