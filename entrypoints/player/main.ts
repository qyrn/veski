import {
  type ForwardedPlayerKey,
  isForwardedPlayerKey,
  isPageToPlayerMessage,
  type PlayerToPageMessage,
  YOUTUBE_ORIGIN,
} from "../../lib/overlay-messages.ts";
import { applyPlayerKey } from "../../lib/player-keys.ts";
import { type QualityLevel, qualityLevels } from "../../lib/quality-levels.ts";
import { SERVER_ORIGIN } from "../../lib/server-address.ts";
import {
  isYoutubeVideoId,
  type StreamCatalog,
  type VideoStreamOption,
} from "../../lib/stream-catalog.ts";
import { syncAudioToVideo } from "../../lib/synced-playback.ts";
import {
  probeWithMediaCapabilities,
  rankPlayableVideoOptions,
} from "../../lib/video-format-choice.ts";
import { rememberVolume } from "../../lib/volume-memory.ts";
import { type ControlBar, mountControlBar } from "./control-bar.ts";
import { requireElement } from "./dom.ts";
import { mountSettingsMenu } from "./settings-menu.ts";

function notifyPage(message: PlayerToPageMessage): void {
  window.parent.postMessage(message, YOUTUBE_ORIGIN);
}

async function fetchCatalog(videoId: string): Promise<StreamCatalog> {
  const response = await fetch(`${SERVER_ORIGIN}/resolve?v=${videoId}`);
  if (!response.ok) throw new Error(`resolve answered ${response.status}`);
  return response.json();
}

function describeOption(option: VideoStreamOption): string {
  return `${option.codec} ${option.height}p${option.frameRate}`;
}

const video = requireElement("video", HTMLVideoElement);
const audio = requireElement("audio", HTMLAudioElement);
let currentVideoOption: VideoStreamOption | null = null;

const reportFailure = (reason: string): void => notifyPage({ type: "veski:failed", reason });

const controls: ControlBar = mountControlBar(video, {
  onNext: () => notifyPage({ type: "veski:next" }),
  onTheater: () => notifyPage({ type: "veski:theater" }),
});

function handlePlayerKey(key: ForwardedPlayerKey): void {
  if (key === "k" || key === " ") controls.togglePlayback();
  else applyPlayerKey(video, key);
}

function playVideoOption(option: VideoStreamOption): void {
  const resumeAt = video.currentTime;
  const wasPlaying = currentVideoOption !== null && !video.paused;
  currentVideoOption = option;
  audio.pause();
  video.src = `${SERVER_ORIGIN}${option.streamPath}`;
  video.currentTime = resumeAt;
  if (wasPlaying) video.play().catch(() => undefined);
}

function mountQualityMenu(levels: QualityLevel[]): void {
  const autoLevel = levels[0];
  if (autoLevel === undefined) return;
  let selectedLevel: QualityLevel | null = null;
  mountSettingsMenu(video, {
    levels,
    autoLevel,
    selectedLevel: () => selectedLevel,
    select(level) {
      selectedLevel = level;
      const option = (level ?? autoLevel).option;
      if (option !== currentVideoOption) playVideoOption(option);
    },
  });
}

async function startPlayback(): Promise<void> {
  const parameters = new URLSearchParams(location.search);
  const videoId = parameters.get("v") ?? "";
  if (!isYoutubeVideoId(videoId)) throw new Error("invalid video id");
  const catalog = await fetchCatalog(videoId);
  const rankedOptions = await rankPlayableVideoOptions(
    catalog.videoOptions,
    probeWithMediaCapabilities,
  );
  const bestOption = rankedOptions[0];
  if (bestOption === undefined) throw new Error("no playable video stream");

  if (catalog.thumbnailUrl !== null) video.poster = catalog.thumbnailUrl;
  document.title = catalog.title;
  syncAudioToVideo(video, audio);
  rememberVolume(video);
  mountQualityMenu(qualityLevels(rankedOptions));
  audio.src = `${SERVER_ORIGIN}${catalog.audio.streamPath}`;
  video.currentTime = Number(parameters.get("t") ?? "0") || 0;
  playVideoOption(bestOption);
  video.play().catch(() => undefined);
}

function listenToPageMessages(): void {
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== YOUTUBE_ORIGIN) return;
    if (!isPageToPlayerMessage(event.data)) return;
    if (event.data.type === "veski:key") handlePlayerKey(event.data.key);
    else video.currentTime = event.data.seconds;
  });
}

function listenToOwnKeys(): void {
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "f") {
        controls.toggleFullscreen();
      } else if (event.key === "t") {
        notifyPage({ type: "veski:theater" });
      } else if (isForwardedPlayerKey(event.key)) {
        handlePlayerKey(event.key);
      } else {
        return;
      }
      event.preventDefault();
    },
    { capture: true },
  );
}

function reportMediaFailure(event: Event): void {
  const failedElement = event.currentTarget;
  if (!(failedElement instanceof HTMLMediaElement)) return;
  const source =
    failedElement === video && currentVideoOption !== null
      ? `video ${describeOption(currentVideoOption)}`
      : "audio";
  reportFailure(`${source} error ${failedElement.error?.code}: ${failedElement.error?.message}`);
}

video.addEventListener("error", reportMediaFailure);
audio.addEventListener("error", reportMediaFailure);
video.addEventListener("ended", () => notifyPage({ type: "veski:ended" }));
listenToPageMessages();
listenToOwnKeys();
startPlayback().catch((error: unknown) => {
  reportFailure(error instanceof Error ? error.message : String(error));
});
