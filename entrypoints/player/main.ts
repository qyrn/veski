import { OVERLAY_HOST_ORIGINS, overlayHostOf } from "../../lib/overlay-host.ts";
import {
  type ForwardedPlayerKey,
  isForwardedPlayerKey,
  isPageToPlayerMessage,
  type PlayerToPageMessage,
} from "../../lib/overlay-messages.ts";
import { type FailureKind, isFailureKind } from "../../lib/playback-failure.ts";
import { applyPlayerKey, changeVolume } from "../../lib/player-keys.ts";
import { pickPreferredLevel, type QualityLevel, qualityLevels } from "../../lib/quality-levels.ts";
import { readPreferredQuality, savePreferredQuality } from "../../lib/quality-memory.ts";
import { SERVER_ORIGIN } from "../../lib/server-address.ts";
import {
  isYoutubeVideoId,
  type LiveCatalog,
  type StreamCatalog,
  type VideoStreamOption,
} from "../../lib/stream-catalog.ts";
import { syncAudioToVideo } from "../../lib/synced-playback.ts";
import { twitchChannelName } from "../../lib/twitch-channel.ts";
import {
  probeWithMediaCapabilities,
  rankPlayableVideoOptions,
} from "../../lib/video-format-choice.ts";
import { rememberVolume } from "../../lib/volume-memory.ts";
import { type ControlBar, mountControlBar } from "./control-bar.ts";
import { requireElement } from "./dom.ts";
import { mountSettingsMenu } from "./settings-menu.ts";
import { mountSubtitles, type SubtitleControl } from "./subtitles.ts";

const parameters = new URLSearchParams(location.search);
const overlayHost = overlayHostOf(parameters.get("host"));
const pageOrigin = OVERLAY_HOST_ORIGINS[overlayHost];

function notifyPage(message: PlayerToPageMessage): void {
  window.parent.postMessage(message, pageOrigin);
}

class PlaybackFailure extends Error {
  readonly kind: FailureKind;

  constructor(kind: FailureKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

async function fetchCatalog(path: string): Promise<StreamCatalog | LiveCatalog> {
  const response = await fetch(`${SERVER_ORIGIN}${path}`).catch(() => {
    throw new PlaybackFailure("server-down", "local server unreachable");
  });
  if (response.ok) return response.json();
  const body: unknown = await response.json().catch(() => null);
  const kind = typeof body === "object" && body !== null && "kind" in body ? body.kind : null;
  throw new PlaybackFailure(
    isFailureKind(kind) ? kind : "extractor",
    `resolve answered ${response.status}`,
  );
}

function describeOption(option: VideoStreamOption): string {
  return `${option.codec} ${option.height}p${option.frameRate}`;
}

const video = requireElement("video", HTMLVideoElement);
const audio = requireElement("audio", HTMLAudioElement);
let currentVideoOption: VideoStreamOption | null = null;
const LIVE_STARTING_BANDWIDTH = 8_000_000;
const STATE_REPORT_INTERVAL_MS = 1000;
const RESUME_ONLY_BEFORE_SECONDS = 5;

const reportFailure = (kind: FailureKind, detail: string): void =>
  notifyPage({ type: "veski:failed", kind, detail });

let subtitles: SubtitleControl | null = null;

const controls: ControlBar = mountControlBar(video, {
  onNext: () => notifyPage({ type: "veski:next" }),
  onTheater: () => notifyPage({ type: "veski:theater" }),
  onControlsVisibilityChange: (visible) => subtitles?.setControlsVisible(visible),
});

function handlePlayerKey(key: ForwardedPlayerKey): void {
  if (key === "k" || key === " ") controls.togglePlayback();
  else if (key === "c") subtitles?.toggle();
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

function mountSettings(
  levels: QualityLevel[],
  initialLevel: QualityLevel | null,
  subtitleControl: SubtitleControl,
): void {
  const autoLevel = levels[0];
  if (autoLevel === undefined) return;
  let selectedLevel = initialLevel;
  mountSettingsMenu(
    video,
    {
      levels,
      autoLevel,
      selectedLevel: () => selectedLevel,
      select(level) {
        selectedLevel = level;
        savePreferredQuality(level?.label ?? null);
        const option = (level ?? autoLevel).option;
        if (option !== currentVideoOption) playVideoOption(option);
      },
    },
    subtitleControl,
  );
}

async function playLiveStream(catalog: LiveCatalog): Promise<void> {
  const { default: Hls } = await import("hls.js");
  if (!Hls.isSupported()) throw new Error("hls.js is not supported here");
  requireElement("player", HTMLElement).classList.add("is-live");
  rememberVolume(video);
  const hls = new Hls({ abrEwmaDefaultEstimate: LIVE_STARTING_BANDWIDTH });
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (data.fatal) reportFailure("playback", `live ${data.type}: ${data.details}`);
  });
  hls.loadSource(catalog.manifestUrl);
  hls.attachMedia(video);
  video.play().catch(() => undefined);
}

function showCatalogHeader(catalog: StreamCatalog | LiveCatalog): void {
  if (catalog.thumbnailUrl !== null) video.poster = catalog.thumbnailUrl;
  document.title = catalog.title;
}

async function startTwitchLive(): Promise<void> {
  const channel = twitchChannelName(parameters.get("channel") ?? "");
  if (channel === null) throw new Error("invalid twitch channel");
  requireElement("player", HTMLElement).classList.add("is-twitch");
  const catalog = await fetchCatalog(`/twitch/live?channel=${channel}`);
  if (catalog.kind !== "live") throw new Error("twitch answered a video catalog");
  showCatalogHeader(catalog);
  await playLiveStream(catalog);
}

async function startPlayback(): Promise<void> {
  if (overlayHost === "twitch") {
    await startTwitchLive();
    return;
  }
  const videoId = parameters.get("v") ?? "";
  if (!isYoutubeVideoId(videoId)) throw new Error("invalid video id");
  video.poster = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const catalog = await fetchCatalog(`/resolve?v=${videoId}`);
  showCatalogHeader(catalog);
  if (catalog.kind === "live") {
    await playLiveStream(catalog);
    return;
  }
  const rankedOptions = await rankPlayableVideoOptions(
    catalog.videoOptions,
    probeWithMediaCapabilities,
  );
  const bestOption = rankedOptions[0];
  if (bestOption === undefined) throw new Error("no playable video stream");

  syncAudioToVideo(video, audio);
  rememberVolume(video);
  subtitles = mountSubtitles(video, catalog.subtitles);
  controls.setSeekPreview(catalog.chapters, catalog.storyboard);
  const levels = qualityLevels(rankedOptions);
  const preferredLevel = pickPreferredLevel(levels, readPreferredQuality());
  mountSettings(levels, preferredLevel, subtitles);
  audio.src = `${SERVER_ORIGIN}${catalog.audio.streamPath}`;
  video.currentTime = Number(parameters.get("t") ?? "0") || 0;
  playVideoOption(preferredLevel?.option ?? bestOption);
  video.play().catch(() => undefined);
}

function listenToPageMessages(): void {
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== pageOrigin) return;
    if (!isPageToPlayerMessage(event.data)) return;
    switch (event.data.type) {
      case "veski:key":
        handlePlayerKey(event.data.key);
        return;
      case "veski:seek":
        video.currentTime = event.data.seconds;
        return;
      case "veski:resume":
        if (video.currentTime < RESUME_ONLY_BEFORE_SECONDS) video.currentTime = event.data.seconds;
        return;
    }
  });
}

function reportPlaybackState(): void {
  notifyPage({
    type: "veski:state",
    time: video.currentTime,
    paused: video.paused,
    rate: video.playbackRate,
    live: requireElement("player", HTMLElement).classList.contains("is-live"),
  });
}

function shareStateWithYoutube(): void {
  for (const eventName of ["play", "pause", "seeked", "ratechange"]) {
    video.addEventListener(eventName, reportPlaybackState);
  }
  window.setInterval(reportPlaybackState, STATE_REPORT_INTERVAL_MS);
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
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        changeVolume(video, event.key === "ArrowUp" ? 1 : -1);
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
  const videoDescription =
    currentVideoOption === null ? "live" : describeOption(currentVideoOption);
  const source = failedElement === video ? `video ${videoDescription}` : "audio";
  reportFailure(
    "playback",
    `${source} error ${failedElement.error?.code}: ${failedElement.error?.message}`,
  );
}

video.addEventListener("error", reportMediaFailure);
audio.addEventListener("error", reportMediaFailure);
video.addEventListener("ended", () => notifyPage({ type: "veski:ended" }));
shareStateWithYoutube();
listenToPageMessages();
listenToOwnKeys();
startPlayback().catch((error: unknown) => {
  const kind = error instanceof PlaybackFailure ? error.kind : "playback";
  reportFailure(kind, error instanceof Error ? error.message : String(error));
});
