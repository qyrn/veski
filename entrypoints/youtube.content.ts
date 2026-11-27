import {
  isForwardedPlayerKey,
  isPlayerToPageMessage,
  type PageToPlayerMessage,
} from "../lib/overlay-messages.ts";
import {
  findMoviePlayer,
  goToNextVideo,
  goToNextVideoIfYoutubeWould,
  isEditableTarget,
  isYoutubeMainVideo,
  pauseYoutubeMainVideo,
  resumeYoutubeMainVideo,
  toggleTheaterMode,
  waitForMoviePlayer,
} from "../lib/youtube-page.ts";
import { startSeconds, watchedVideoId } from "../lib/youtube-url.ts";

interface ActiveOverlay {
  videoId: string;
  frame: HTMLIFrameElement;
  mountAbort: AbortController;
}

const FRAME_WATCHDOG_INTERVAL_MS = 500;
const MAX_FRAME_REATTACHMENTS = 5;

const OVERLAY_STYLE = [
  "position:absolute",
  "inset:0",
  "width:100%",
  "height:100%",
  "border:0",
  "z-index:2147483647",
  "background:#000",
].join(";");

export default defineContentScript({
  matches: ["https://www.youtube.com/*"],
  runAt: "document_start",
  main() {
    const playerUrl = browser.runtime.getURL("/player.html");
    const extensionOrigin = new URL(playerUrl).origin;
    const videoIdsLeftToYoutube = new Set<string>();
    let activeOverlay: ActiveOverlay | null = null;

    const postToPlayer = (message: PageToPlayerMessage): void => {
      activeOverlay?.frame.contentWindow?.postMessage(message, extensionOrigin);
    };

    const removeOverlay = (): void => {
      activeOverlay?.mountAbort.abort();
      activeOverlay?.frame.remove();
      activeOverlay = null;
    };

    const mountOverlay = async (videoId: string, overlay: ActiveOverlay): Promise<void> => {
      const moviePlayer = await waitForMoviePlayer(overlay.mountAbort.signal);
      const frameUrl = new URL(playerUrl);
      frameUrl.searchParams.set("v", videoId);
      frameUrl.searchParams.set("t", String(startSeconds(new URL(location.href))));
      overlay.frame.src = frameUrl.href;
      moviePlayer.append(overlay.frame);
      pauseYoutubeMainVideo();
      keepFrameAttached(overlay);
    };

    const keepFrameAttached = (overlay: ActiveOverlay): void => {
      let reattachmentsLeft = MAX_FRAME_REATTACHMENTS;
      const watchdog = window.setInterval(() => {
        if (overlay.frame.isConnected) return;
        const moviePlayer = findMoviePlayer();
        if (moviePlayer === null || reattachmentsLeft === 0) return;
        reattachmentsLeft -= 1;
        moviePlayer.append(overlay.frame);
      }, FRAME_WATCHDOG_INTERVAL_MS);
      overlay.mountAbort.signal.addEventListener("abort", () => window.clearInterval(watchdog));
    };

    const syncOverlayWithUrl = (): void => {
      const videoId = watchedVideoId(new URL(location.href));
      if (videoId === activeOverlay?.videoId) return;
      removeOverlay();
      if (videoId === null || videoIdsLeftToYoutube.has(videoId)) return;
      const frame = document.createElement("iframe");
      frame.setAttribute("style", OVERLAY_STYLE);
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      const overlay: ActiveOverlay = { videoId, frame, mountAbort: new AbortController() };
      activeOverlay = overlay;
      mountOverlay(videoId, overlay).catch(() => undefined);
    };

    const leaveVideoToYoutube = (): void => {
      if (activeOverlay === null) return;
      videoIdsLeftToYoutube.add(activeOverlay.videoId);
      removeOverlay();
      resumeYoutubeMainVideo();
    };

    document.addEventListener(
      "play",
      (event) => {
        if (activeOverlay !== null && isYoutubeMainVideo(event.target)) event.target.pause();
      },
      { capture: true },
    );

    window.addEventListener("message", (event) => {
      if (activeOverlay === null || event.source !== activeOverlay.frame.contentWindow) return;
      if (event.origin !== extensionOrigin || !isPlayerToPageMessage(event.data)) return;
      switch (event.data.type) {
        case "veski:failed":
          console.warn(`veski handed the video back to YouTube: ${event.data.reason}`);
          leaveVideoToYoutube();
          return;
        case "veski:ended":
          goToNextVideoIfYoutubeWould();
          return;
        case "veski:next":
          goToNextVideo();
          return;
        case "veski:theater":
          toggleTheaterMode();
          return;
      }
    });

    window.addEventListener(
      "keydown",
      (event) => {
        if (activeOverlay === null || event.ctrlKey || event.altKey || event.metaKey) return;
        if (isEditableTarget(event.target)) return;
        if (event.key === "f") {
          const { frame } = activeOverlay;
          if (document.fullscreenElement === frame)
            document.exitFullscreen().catch(() => undefined);
          else frame.requestFullscreen().catch(() => undefined);
        } else if (isForwardedPlayerKey(event.key)) {
          postToPlayer({ type: "veski:key", key: event.key });
        } else {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true },
    );

    document.addEventListener(
      "click",
      (event) => {
        if (activeOverlay === null || !(event.target instanceof Element)) return;
        const link = event.target.closest<HTMLAnchorElement>("a[href]");
        if (link === null) return;
        const linkUrl = new URL(link.href);
        if (watchedVideoId(linkUrl) !== activeOverlay.videoId || !linkUrl.searchParams.has("t")) {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        postToPlayer({ type: "veski:seek", seconds: startSeconds(linkUrl) });
      },
      { capture: true },
    );

    document.addEventListener("yt-navigate-finish", syncOverlayWithUrl);
  },
});
