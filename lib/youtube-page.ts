const MOVIE_PLAYER_ID = "movie_player";

export function findMoviePlayer(): HTMLElement | null {
  return document.getElementById(MOVIE_PLAYER_ID);
}

export function findWatchPagePlayer(): HTMLElement | null {
  return document.querySelector<HTMLElement>(`ytd-watch-flexy #${MOVIE_PLAYER_ID}`);
}

export function waitForBody(signal: AbortSignal): Promise<HTMLElement> {
  return new Promise((resolve, reject) => {
    if (document.body !== null) {
      resolve(document.body);
      return;
    }
    const observer = new MutationObserver(() => {
      if (document.body === null) return;
      observer.disconnect();
      resolve(document.body);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    signal.addEventListener("abort", () => {
      observer.disconnect();
      reject(signal.reason);
    });
  });
}

export function isYoutubeMainVideo(target: EventTarget | null): target is HTMLVideoElement {
  return target instanceof HTMLVideoElement && target.closest(`#${MOVIE_PLAYER_ID}`) !== null;
}

export function muteYoutubeMainVideo(): void {
  for (const video of findMoviePlayer()?.querySelectorAll("video") ?? []) video.muted = true;
}

export function goToNextVideo(): void {
  document.querySelector<HTMLElement>(".ytp-next-button")?.click();
}

export function goToPreviousVideo(): void {
  if (!new URL(location.href).searchParams.has("list")) return;
  document.querySelector<HTMLElement>(".ytp-prev-button")?.click();
}

export function focusSearchBox(): void {
  document.querySelector<HTMLInputElement>('input[name="search_query"]')?.focus();
}

export function goToNextVideoIfYoutubeWould(): void {
  const autoplayEnabled =
    document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]') !== null;
  const inPlaylist = new URL(location.href).searchParams.has("list");
  if (autoplayEnabled || inPlaylist) goToNextVideo();
}

export function toggleTheaterMode(): void {
  document.querySelector<HTMLElement>(".ytp-size-button")?.click();
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest("input, textarea, select") !== null;
}
