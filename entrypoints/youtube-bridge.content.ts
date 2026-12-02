import {
  BRIDGE_COMMAND_EVENT,
  BRIDGE_REPORT_EVENT,
  readBridgeCommand,
} from "../lib/bridge-protocol.ts";
import { isYoutubeMainVideo } from "../lib/youtube-page.ts";
import { createShadowController, type YoutubePlayerApi } from "../lib/youtube-shadow.ts";

const QUALITY_PREFERENCE_KEY = "yt-player-quality";

const REQUIRED_METHODS = [
  "mute",
  "unMute",
  "isMuted",
  "playVideo",
  "pauseVideo",
  "seekTo",
  "getCurrentTime",
  "getPlayerState",
  "getVideoData",
  "getPlaybackRate",
  "setPlaybackRate",
] as const;

function isYoutubePlayerApi(element: unknown): element is YoutubePlayerApi {
  if (typeof element !== "object" || element === null) return false;
  const candidate = element as Partial<Record<(typeof REQUIRED_METHODS)[number], unknown>>;
  return REQUIRED_METHODS.every((method) => typeof candidate[method] === "function");
}

export default defineContentScript({
  matches: ["https://www.youtube.com/*"],
  world: "MAIN",
  runAt: "document_start",
  main() {
    const findMoviePlayer = (): HTMLElement | null => document.getElementById("movie_player");
    const shadow = createShadowController({
      findPlayer: () => {
        const element = findMoviePlayer();
        return isYoutubePlayerApi(element) ? element : null;
      },
      withoutSavingQuality: (change) => {
        const savedPreference = localStorage.getItem(QUALITY_PREFERENCE_KEY);
        change();
        if (savedPreference === null) localStorage.removeItem(QUALITY_PREFERENCE_KEY);
        else localStorage.setItem(QUALITY_PREFERENCE_KEY, savedPreference);
      },
      isAdShowing: () => findMoviePlayer()?.classList.contains("ad-showing") ?? false,
      report: (report) => {
        document.dispatchEvent(
          new CustomEvent(BRIDGE_REPORT_EVENT, { detail: JSON.stringify(report) }),
        );
      },
      now: () => Date.now(),
    });

    document.addEventListener(BRIDGE_COMMAND_EVENT, (event) => {
      const command = readBridgeCommand(event instanceof CustomEvent ? event.detail : null);
      if (command !== null) shadow.handle(command);
    });
    let lastPlaybackTime: number | null = null;
    document.addEventListener(
      "timeupdate",
      (event) => {
        if (!isYoutubeMainVideo(event.target) || event.target.seeking) return;
        lastPlaybackTime = event.target.currentTime;
      },
      { capture: true },
    );
    document.addEventListener(
      "seeking",
      (event) => {
        if (!isYoutubeMainVideo(event.target)) return;
        const to = event.target.currentTime;
        if (lastPlaybackTime !== null) shadow.noticeSeek(lastPlaybackTime, to);
        lastPlaybackTime = to;
      },
      { capture: true },
    );
    window.addEventListener("pagehide", shadow.restoreSound);
  },
});
