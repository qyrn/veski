const MOVIE_PLAYER_ID = "movie_player";

export function findMoviePlayer(): HTMLElement | null {
  return document.getElementById(MOVIE_PLAYER_ID);
}

export function waitForMoviePlayer(signal: AbortSignal): Promise<HTMLElement> {
  return new Promise((resolve, reject) => {
    const existing = findMoviePlayer();
    if (existing !== null) {
      resolve(existing);
      return;
    }
    const observer = new MutationObserver(() => {
      const moviePlayer = findMoviePlayer();
      if (moviePlayer === null) return;
      observer.disconnect();
      resolve(moviePlayer);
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

export function pauseYoutubeMainVideo(): void {
  for (const video of findMoviePlayer()?.querySelectorAll("video") ?? []) video.pause();
}

export function resumeYoutubeMainVideo(): void {
  findMoviePlayer()
    ?.querySelector("video")
    ?.play()
    .catch(() => undefined);
}

export function goToNextVideo(): void {
  document.querySelector<HTMLElement>(".ytp-next-button")?.click();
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
