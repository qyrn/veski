import {
  isForwardedPlayerKey,
  isPageToPlayerMessage,
  type PlayerToPageMessage,
  YOUTUBE_ORIGIN,
} from "../../lib/overlay-messages.ts";
import { applyPlayerKey } from "../../lib/player-keys.ts";
import { SERVER_ORIGIN } from "../../lib/server-address.ts";
import { isYoutubeVideoId, type StreamCatalog } from "../../lib/stream-catalog.ts";
import { syncAudioToVideo } from "../../lib/synced-playback.ts";
import {
  chooseBestVideoOption,
  probeWithMediaCapabilities,
} from "../../lib/video-format-choice.ts";
import { rememberVolume } from "../../lib/volume-memory.ts";

function requireElement<ElementType extends HTMLElement>(
  id: string,
  type: new () => ElementType,
): ElementType {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`missing #${id}`);
  return element;
}

function notifyPage(message: PlayerToPageMessage): void {
  window.parent.postMessage(message, YOUTUBE_ORIGIN);
}

async function fetchCatalog(videoId: string): Promise<StreamCatalog> {
  const response = await fetch(`${SERVER_ORIGIN}/resolve?v=${videoId}`);
  if (!response.ok) throw new Error(`resolve answered ${response.status}`);
  return response.json();
}

function toggleFullscreen(video: HTMLVideoElement): void {
  if (document.fullscreenElement === null) video.requestFullscreen().catch(() => undefined);
  else document.exitFullscreen().catch(() => undefined);
}

function listenToPageMessages(video: HTMLVideoElement): void {
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== YOUTUBE_ORIGIN) return;
    if (!isPageToPlayerMessage(event.data)) return;
    if (event.data.type === "veski:key") applyPlayerKey(video, event.data.key);
    else video.currentTime = event.data.seconds;
  });
}

function listenToOwnKeys(video: HTMLVideoElement): void {
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "f") {
        toggleFullscreen(video);
        return;
      }
      if (!isForwardedPlayerKey(event.key)) return;
      event.preventDefault();
      applyPlayerKey(video, event.key);
    },
    { capture: true },
  );
}

async function startPlayback(video: HTMLVideoElement, audio: HTMLAudioElement): Promise<void> {
  const parameters = new URLSearchParams(location.search);
  const videoId = parameters.get("v") ?? "";
  if (!isYoutubeVideoId(videoId)) throw new Error("invalid video id");
  const catalog = await fetchCatalog(videoId);
  const videoOption = await chooseBestVideoOption(catalog.videoOptions, probeWithMediaCapabilities);
  if (videoOption === null) throw new Error("no playable video stream");

  if (catalog.thumbnailUrl !== null) video.poster = catalog.thumbnailUrl;
  document.title = catalog.title;
  syncAudioToVideo(video, audio);
  rememberVolume(video);
  video.src = `${SERVER_ORIGIN}${videoOption.streamPath}`;
  audio.src = `${SERVER_ORIGIN}${catalog.audio.streamPath}`;
  video.currentTime = Number(parameters.get("t") ?? "0") || 0;
  video.play().catch(() => undefined);
}

const video = requireElement("video", HTMLVideoElement);
const audio = requireElement("audio", HTMLAudioElement);
const reportFailure = (): void => notifyPage({ type: "veski:failed" });

const reportMediaFailure = (event: Event): void => {
  const failedElement = event.currentTarget;
  if (failedElement instanceof HTMLMediaElement) {
    console.error(`veski ${failedElement.tagName} failed:`, failedElement.error?.message);
  }
  reportFailure();
};

video.addEventListener("error", reportMediaFailure);
audio.addEventListener("error", reportMediaFailure);
video.addEventListener("ended", () => notifyPage({ type: "veski:ended" }));
listenToPageMessages(video);
listenToOwnKeys(video);
startPlayback(video, audio).catch((error: unknown) => {
  console.error("veski playback failed:", error);
  reportFailure();
});
