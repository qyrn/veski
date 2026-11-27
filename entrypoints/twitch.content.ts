import { isEditableTarget } from "../lib/editable-target.ts";
import { showFallbackToast } from "../lib/fallback-toast.ts";
import {
  type ForwardedPlayerKey,
  isPlayerToPageMessage,
  type PageToPlayerMessage,
} from "../lib/overlay-messages.ts";
import { pinFrameOver } from "../lib/overlay-placement.ts";
import { twitchLiveChannel } from "../lib/twitch-channel.ts";
import {
  findTwitchPlayer,
  findTwitchVideo,
  isTwitchMainVideo,
  toggleTwitchTheaterMode,
  waitForTwitchPlayer,
} from "../lib/twitch-page.ts";

interface ActiveOverlay {
  channel: string;
  frame: HTMLIFrameElement;
  mountAbort: AbortController;
  twitchWasMuted: boolean | null;
}

const LOCATION_CHECK_INTERVAL_MS = 500;
const FORWARDED_KEYS: readonly ForwardedPlayerKey[] = ["k", " ", "m"];

const OVERLAY_STYLE = [
  "position:absolute",
  "margin:0",
  "border:0",
  "overflow:hidden",
  "z-index:2000",
  "background:#000",
].join(";");

function isForwardedTwitchKey(key: string): key is ForwardedPlayerKey {
  return FORWARDED_KEYS.some((forwardedKey) => forwardedKey === key);
}

export default defineContentScript({
  matches: ["https://www.twitch.tv/*"],
  runAt: "document_start",
  main() {
    const playerUrl = browser.runtime.getURL("/player.html");
    const extensionOrigin = new URL(playerUrl).origin;
    const channelsLeftToTwitch = new Set<string>();
    let activeOverlay: ActiveOverlay | null = null;
    let checkedHref = "";

    const postToPlayer = (message: PageToPlayerMessage): void => {
      activeOverlay?.frame.contentWindow?.postMessage(message, extensionOrigin);
    };

    const silenceTwitchVideo = (video: HTMLVideoElement): void => {
      if (activeOverlay === null) return;
      activeOverlay.twitchWasMuted ??= video.muted;
      video.muted = true;
      video.pause();
    };

    const removeOverlay = (resumeTwitch: boolean): void => {
      if (activeOverlay === null) return;
      const { frame, mountAbort, twitchWasMuted } = activeOverlay;
      activeOverlay = null;
      mountAbort.abort();
      frame.remove();
      const twitchVideo = findTwitchVideo();
      if (twitchVideo === null) return;
      if (twitchWasMuted !== null) twitchVideo.muted = twitchWasMuted;
      if (resumeTwitch) twitchVideo.play().catch(() => undefined);
    };

    const mountOverlay = async (overlay: ActiveOverlay): Promise<void> => {
      await waitForTwitchPlayer(overlay.mountAbort.signal);
      const frameUrl = new URL(playerUrl);
      frameUrl.searchParams.set("host", "twitch");
      frameUrl.searchParams.set("channel", overlay.channel);
      overlay.frame.src = frameUrl.href;
      pinFrameOver(overlay.frame, findTwitchPlayer, overlay.mountAbort.signal);
      document.body.append(overlay.frame);
      const twitchVideo = findTwitchVideo();
      if (twitchVideo !== null) silenceTwitchVideo(twitchVideo);
    };

    const syncOverlayWithUrl = (): void => {
      if (location.href === checkedHref) return;
      checkedHref = location.href;
      const channel = twitchLiveChannel(new URL(location.href));
      if (channel === activeOverlay?.channel) return;
      removeOverlay(false);
      if (channel === null || channelsLeftToTwitch.has(channel)) return;
      const frame = document.createElement("iframe");
      frame.setAttribute("style", OVERLAY_STYLE);
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      const overlay: ActiveOverlay = {
        channel,
        frame,
        mountAbort: new AbortController(),
        twitchWasMuted: null,
      };
      activeOverlay = overlay;
      mountOverlay(overlay).catch(() => undefined);
    };

    document.addEventListener(
      "play",
      (event) => {
        if (activeOverlay !== null && isTwitchMainVideo(event.target)) {
          silenceTwitchVideo(event.target);
        }
      },
      { capture: true },
    );

    window.addEventListener("message", (event) => {
      if (activeOverlay === null || event.source !== activeOverlay.frame.contentWindow) return;
      if (event.origin !== extensionOrigin || !isPlayerToPageMessage(event.data)) return;
      if (event.data.type === "veski:theater") {
        toggleTwitchTheaterMode();
        return;
      }
      if (event.data.type !== "veski:failed") return;
      console.warn(`veski handed the live back to Twitch: ${event.data.detail}`);
      if (event.data.kind !== "unavailable") showFallbackToast(event.data.kind, "twitch");
      channelsLeftToTwitch.add(activeOverlay.channel);
      removeOverlay(true);
    });

    window.addEventListener(
      "keydown",
      (event) => {
        if (activeOverlay === null || event.ctrlKey || event.altKey || event.metaKey) return;
        if (isEditableTarget(event.target)) return;
        if (event.key === "f") {
          const { frame } = activeOverlay;
          if (document.fullscreenElement === frame) {
            document.exitFullscreen().catch(() => undefined);
          } else {
            frame.requestFullscreen().catch(() => undefined);
          }
        } else if (isForwardedTwitchKey(event.key)) {
          postToPlayer({ type: "veski:key", key: event.key });
        } else {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true },
    );

    syncOverlayWithUrl();
    window.setInterval(syncOverlayWithUrl, LOCATION_CHECK_INTERVAL_MS);
  },
});
