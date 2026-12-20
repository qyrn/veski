import {
  BRIDGE_REPORT_EVENT,
  readBridgeReport,
  sendBridgeCommand,
} from "../lib/bridge-protocol.ts";
import { showFallbackToast } from "../lib/fallback-toast.ts";
import { isPlayerToPageMessage, type PageToPlayerMessage } from "../lib/overlay-messages.ts";
import { pinFrameOver } from "../lib/overlay-placement.ts";
import { interceptPlasmaMediaKeys } from "../lib/plasma-media-keys.ts";
import { isPageShortcut, shortcutForKey } from "../lib/player-shortcuts.ts";
import { listenToSpeedHoldKey } from "../lib/speed-hold-key.ts";
import { relaySponsorBlockSegments } from "../lib/sponsorblock-relay.ts";
import { startVideoPrefetcher } from "../lib/video-prefetcher.ts";
import {
  findWatchPagePlayer,
  focusSearchBox,
  goToNextVideo,
  goToNextVideoIfYoutubeWould,
  goToPreviousVideo,
  isEditableTarget,
  isYoutubeMainVideo,
  muteYoutubeMainVideo,
  toggleTheaterMode,
  waitForBody,
} from "../lib/youtube-page.ts";
import { coverYoutubePlayer, installYoutubePlayerCover } from "../lib/youtube-player-cover.ts";
import { hideStallToastsWhileActive } from "../lib/youtube-stall-toast.ts";
import { startSeconds, watchedVideoId } from "../lib/youtube-url.ts";

interface ActiveOverlay {
  videoId: string;
  playerStarted: boolean;
  frame: HTMLIFrameElement;
  mountAbort: AbortController;
}

const OVERLAY_STYLE = [
  "position:absolute",
  "margin:0",
  "border:0",
  "overflow:hidden",
  "z-index:2000",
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
    installYoutubePlayerCover();

    const postToPlayer = (message: PageToPlayerMessage): void => {
      activeOverlay?.frame.contentWindow?.postMessage(message, extensionOrigin);
    };

    const removeOverlay = (handOver: "release-paused" | "release-playing" | "next-video"): void => {
      if (activeOverlay !== null) {
        sendBridgeCommand(
          handOver === "next-video"
            ? { action: "reset" }
            : { action: "release", resumePlayback: handOver === "release-playing" },
        );
      }
      activeOverlay?.mountAbort.abort();
      activeOverlay?.frame.remove();
      activeOverlay = null;
      coverYoutubePlayer(false);
    };

    const mountOverlay = async (videoId: string, overlay: ActiveOverlay): Promise<void> => {
      const body = await waitForBody(overlay.mountAbort.signal);
      const frameUrl = new URL(playerUrl);
      frameUrl.searchParams.set("v", videoId);
      frameUrl.searchParams.set("t", String(startSeconds(new URL(location.href))));
      overlay.frame.src = frameUrl.href;
      pinFrameOver(overlay.frame, findWatchPagePlayer, overlay.mountAbort.signal);
      hideStallToastsWhileActive(overlay.mountAbort.signal);
      relaySponsorBlockSegments(
        videoId,
        (segments) => {
          if (!overlay.playerStarted) return false;
          postToPlayer({ type: "veski:sponsorblock-bar", segments });
          return true;
        },
        overlay.mountAbort.signal,
      );
      body.append(overlay.frame);
      muteYoutubeMainVideo();
    };

    const syncOverlayWithUrl = (): void => {
      const videoId = watchedVideoId(new URL(location.href));
      if (videoId === activeOverlay?.videoId) return;
      if (videoId === null) removeOverlay("release-paused");
      else if (videoIdsLeftToYoutube.has(videoId)) removeOverlay("release-playing");
      else removeOverlay("next-video");
      if (videoId === null || videoIdsLeftToYoutube.has(videoId)) return;
      const frame = document.createElement("iframe");
      frame.setAttribute("style", OVERLAY_STYLE);
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      const overlay: ActiveOverlay = {
        videoId,
        playerStarted: false,
        frame,
        mountAbort: new AbortController(),
      };
      activeOverlay = overlay;
      coverYoutubePlayer(true);
      mountOverlay(videoId, overlay).catch(() => undefined);
    };

    const leaveVideoToYoutube = (): void => {
      if (activeOverlay === null) return;
      videoIdsLeftToYoutube.add(activeOverlay.videoId);
      removeOverlay("release-playing");
    };

    document.addEventListener(
      "play",
      (event) => {
        if (activeOverlay !== null && isYoutubeMainVideo(event.target)) event.target.muted = true;
      },
      { capture: true },
    );

    window.addEventListener("message", (event) => {
      if (activeOverlay === null || event.source !== activeOverlay.frame.contentWindow) return;
      if (event.origin !== extensionOrigin || !isPlayerToPageMessage(event.data)) return;
      switch (event.data.type) {
        case "veski:failed":
          console.warn(`veski handed the video back to YouTube: ${event.data.detail}`);
          showFallbackToast(event.data.kind);
          leaveVideoToYoutube();
          return;
        case "veski:state":
          if (!event.data.paused) activeOverlay.playerStarted = true;
          if (!activeOverlay.playerStarted) return;
          sendBridgeCommand({
            action: "shadow",
            videoId: activeOverlay.videoId,
            time: event.data.time,
            paused: event.data.paused,
            rate: event.data.rate,
            followTime: !event.data.live,
          });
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
        case "veski:previous":
          goToPreviousVideo();
          return;
        case "veski:search":
          focusSearchBox();
          return;
      }
    });

    document.addEventListener(BRIDGE_REPORT_EVENT, (event) => {
      const report = readBridgeReport(event instanceof CustomEvent ? event.detail : null);
      if (report === null || activeOverlay === null) return;
      if (report.type === "skip") {
        postToPlayer({ type: "veski:skip", from: report.from, to: report.to });
        return;
      }
      if (new URL(location.href).searchParams.has("t")) return;
      postToPlayer({ type: "veski:resume", seconds: report.time });
    });

    window.addEventListener(
      "keydown",
      (event) => {
        if (activeOverlay === null || isEditableTarget(event.target)) return;
        const shortcut = shortcutForKey(event);
        if (shortcut === null || isPageShortcut(shortcut)) return;
        if (shortcut.action === "volume-step") return;
        if (shortcut.action === "toggle-fullscreen") {
          const { frame } = activeOverlay;
          if (document.fullscreenElement === frame)
            document.exitFullscreen().catch(() => undefined);
          else frame.requestFullscreen().catch(() => undefined);
        } else {
          postToPlayer({ type: "veski:shortcut", shortcut });
        }
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true },
    );

    interceptPlasmaMediaKeys((order) => {
      if (activeOverlay === null) return false;
      postToPlayer({ type: "veski:playback-order", order });
      return true;
    });

    listenToSpeedHoldKey(
      (event) => activeOverlay !== null && !isEditableTarget(event.target),
      (shortcut) => postToPlayer({ type: "veski:shortcut", shortcut }),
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

    document.addEventListener("yt-navigate-start", syncOverlayWithUrl);
    document.addEventListener("yt-navigate-finish", syncOverlayWithUrl);
    syncOverlayWithUrl();
    startVideoPrefetcher((message) => {
      browser.runtime.sendMessage(message).catch(() => undefined);
    });
  },
});
