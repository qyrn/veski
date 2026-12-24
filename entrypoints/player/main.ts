import { createMediaRetryBudget } from "../../lib/media-retry-budget.ts";
import {
  isPageToPlayerMessage,
  type PlayerToPageMessage,
  YOUTUBE_ORIGIN,
} from "../../lib/overlay-messages.ts";
import { type FailureKind, isFailureKind } from "../../lib/playback-failure.ts";
import { shortcutForKey } from "../../lib/player-shortcuts.ts";
import { keepPositionSaved, readSavedPosition } from "../../lib/position-memory.ts";
import { pickPreferredLevel, type QualityLevel, qualityLevels } from "../../lib/quality-levels.ts";
import { readPreferredQuality, savePreferredQuality } from "../../lib/quality-memory.ts";
import { decideRelayedSkip, type RelayedSkip } from "../../lib/relayed-skip.ts";
import { SERVER_ORIGIN } from "../../lib/server-address.ts";
import { listenToSpeedHoldKey } from "../../lib/speed-hold-key.ts";
import {
  isYoutubeVideoId,
  type LiveCatalog,
  type StreamCatalog,
  type VideoStreamOption,
} from "../../lib/stream-catalog.ts";
import {
  playbackWithoutSeparateAudio,
  type SyncedPlayback,
  syncAudioToVideo,
} from "../../lib/synced-playback.ts";
import {
  probeWithMediaCapabilities,
  rankPlayableVideoOptions,
} from "../../lib/video-format-choice.ts";
import { rememberVolume } from "../../lib/volume-memory.ts";
import { type ControlBar, mountControlBar } from "./control-bar.ts";
import { requireElement } from "./dom.ts";
import { swapSourceBehindFrozenFrame } from "./frozen-frame.ts";
import { type HlsBridge, startHlsBridge } from "./hls-bridge.ts";
import { bindMediaKeys } from "./media-keys.ts";
import { bindPointerSpeedHold } from "./pointer-speed-hold.ts";
import { mountSettingsMenu } from "./settings-menu.ts";
import { createShortcutRunner } from "./shortcut-runner.ts";
import { mountSubtitles, type SubtitleControl } from "./subtitles.ts";
import { bindWheelVolume } from "./wheel-volume.ts";

function notifyPage(message: PlayerToPageMessage): void {
  window.parent.postMessage(message, YOUTUBE_ORIGIN);
}

class PlaybackFailure extends Error {
  readonly kind: FailureKind;

  constructor(kind: FailureKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

async function fetchCatalog(videoId: string): Promise<StreamCatalog | LiveCatalog> {
  const response = await fetch(`${SERVER_ORIGIN}/resolve?v=${videoId}`).catch(() => {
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
const frozenFrame = requireElement("frozen-frame", HTMLCanvasElement);
let currentVideoOption: VideoStreamOption | null = null;
let dashOptionAfterHls: VideoStreamOption | null = null;
let playingBeforeError = false;
const mediaRetryBudget = createMediaRetryBudget();
const LIVE_STARTING_BANDWIDTH = 8_000_000;
const STATE_REPORT_INTERVAL_MS = 1000;
const RESUME_ONLY_BEFORE_SECONDS = 5;
const HLS_BRIDGE_MIN_WAIT_MS = 500;
const UNKNOWN_DASH_WAIT_MS = 30_000;

const reportFailure = (kind: FailureKind, detail: string): void =>
  notifyPage({ type: "veski:failed", kind, detail });

function logOnServer(detail: string): void {
  const videoId = new URLSearchParams(location.search).get("v") ?? "";
  const query = new URLSearchParams({ v: videoId, detail });
  fetch(`${SERVER_ORIGIN}/playback-error?${query}`, { keepalive: true }).catch(() => undefined);
}

let subtitles: SubtitleControl | null = null;
let playback: SyncedPlayback = playbackWithoutSeparateAudio(video);
let pendingSkip: RelayedSkip | null = null;
let acceptsYoutubeResume = false;
let hlsBridge: HlsBridge | null = null;
let dashAudioPath: string | null = null;
let chapterStarts: readonly number[] = [];

const controls: ControlBar = mountControlBar(video, {
  onNext: () => notifyPage({ type: "veski:next" }),
  onTheater: () => notifyPage({ type: "veski:theater" }),
  onControlsVisibilityChange: (visible) => subtitles?.setControlsVisible(visible),
});

const runShortcut = createShortcutRunner({
  video,
  controls,
  subtitles: () => subtitles,
  chapterStarts: () => chapterStarts,
  frameRate: () => currentVideoOption?.frameRate ?? null,
  notifyPage,
});

function attachDashAudio(): void {
  if (dashAudioPath === null) return;
  playback = syncAudioToVideo(video, audio);
  audio.src = `${SERVER_ORIGIN}${dashAudioPath}`;
  dashAudioPath = null;
}

function playVideoOption(option: VideoStreamOption): void {
  attachDashAudio();
  const resumeAt = video.currentTime;
  const wasPlaying = !video.paused;
  currentVideoOption = option;
  audio.pause();
  swapSourceBehindFrozenFrame(video, frozenFrame, () => {
    hlsBridge?.stop();
    hlsBridge = null;
    video.src = `${SERVER_ORIGIN}${option.streamPath}`;
    video.currentTime = resumeAt;
  });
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
    if (!data.fatal) return;
    const detail = `live ${data.type}: ${data.details}`;
    logOnServer(detail);
    reportFailure("playback", detail);
  });
  hls.loadSource(catalog.manifestUrl);
  hls.attachMedia(video);
  video.play().catch(() => undefined);
}

async function startPlayback(): Promise<void> {
  const parameters = new URLSearchParams(location.search);
  const videoId = parameters.get("v") ?? "";
  if (!isYoutubeVideoId(videoId)) throw new Error("invalid video id");
  video.poster = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const catalog = await fetchCatalog(videoId);
  if (catalog.thumbnailUrl !== null) video.poster = catalog.thumbnailUrl;
  document.title = catalog.title;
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

  rememberVolume(video);
  subtitles = mountSubtitles(video, catalog.subtitles);
  controls.setSeekPreview(catalog.chapters, catalog.storyboard);
  chapterStarts = catalog.chapters.map((chapter) => chapter.start);
  const levels = qualityLevels(rankedOptions);
  const preferredLevel = pickPreferredLevel(levels, readPreferredQuality());
  const startOption = preferredLevel?.option ?? bestOption;
  dashOptionAfterHls = startOption;
  mountSettings(levels, preferredLevel, subtitles);
  dashAudioPath = catalog.audio.streamPath;
  const requestedStart = Number(parameters.get("t") ?? "0") || 0;
  const savedPosition = readSavedPosition(localStorage, videoId);
  acceptsYoutubeResume = requestedStart === 0 && savedPosition === null;
  const startAt = savedPosition ?? requestedStart;
  keepPositionSaved(videoId, video, () => playback.leadingElement());
  const dashWaitMs =
    catalog.dashAvailableAtMs === null
      ? UNKNOWN_DASH_WAIT_MS
      : catalog.dashAvailableAtMs - Date.now();
  if (catalog.hlsManifestUrl !== null && dashWaitMs > HLS_BRIDGE_MIN_WAIT_MS) {
    hlsBridge = await startHlsBridge(
      video,
      catalog.hlsManifestUrl,
      startAt,
      startOption,
      (detail) => {
        logOnServer(`leaves HLS for DASH: ${detail}`);
        playVideoOption(startOption);
      },
    );
  }
  if (hlsBridge === null) {
    video.currentTime = startAt;
    playVideoOption(startOption);
  } else if (!hlsBridge.matchesDash) {
    window.setTimeout(() => {
      if (hlsBridge !== null) playVideoOption(startOption);
    }, dashWaitMs);
  }
  video.play().catch(() => undefined);
}

function applyPendingSkip(): void {
  if (pendingSkip === null) return;
  const clock = playback.leadingElement();
  const decision = decideRelayedSkip(clock.currentTime, pendingSkip);
  if (decision === "wait") return;
  if (decision === "jump") clock.currentTime = pendingSkip.to;
  pendingSkip = null;
}

const mediaKeys = bindMediaKeys(() => playback, runShortcut);

function listenToPageMessages(): void {
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== YOUTUBE_ORIGIN) return;
    if (!isPageToPlayerMessage(event.data)) return;
    switch (event.data.type) {
      case "veski:shortcut":
        runShortcut(event.data.shortcut);
        return;
      case "veski:playback-order":
        mediaKeys[event.data.order]();
        return;
      case "veski:seek":
        video.currentTime = event.data.seconds;
        return;
      case "veski:resume":
        if (acceptsYoutubeResume && video.currentTime < RESUME_ONLY_BEFORE_SECONDS) {
          video.currentTime = event.data.seconds;
        }
        acceptsYoutubeResume = false;
        return;
      case "veski:skip":
        pendingSkip = { from: event.data.from, to: event.data.to };
        applyPendingSkip();
        return;
      case "veski:sponsorblock-bar":
        controls.setSponsorBlockSegments(event.data.segments);
        return;
    }
  });
}

function reportPlaybackState(): void {
  const clock = playback.leadingElement();
  notifyPage({
    type: "veski:state",
    time: clock.currentTime,
    paused: clock.paused,
    rate: video.playbackRate,
    live: requireElement("player", HTMLElement).classList.contains("is-live"),
  });
}

function shareStateWithYoutube(): void {
  for (const eventName of ["play", "pause", "seeked", "ratechange"]) {
    video.addEventListener(eventName, reportPlaybackState);
  }
  for (const eventName of ["play", "pause"]) {
    audio.addEventListener(eventName, reportPlaybackState);
  }
  window.setInterval(reportPlaybackState, STATE_REPORT_INTERVAL_MS);
}

function listenToOwnKeys(): void {
  document.addEventListener(
    "keydown",
    (event) => {
      const shortcut = shortcutForKey(event);
      if (shortcut === null) return;
      runShortcut(shortcut);
      event.preventDefault();
    },
    { capture: true },
  );
  listenToSpeedHoldKey(() => true, runShortcut);
}

function restartAudio(): void {
  audio.load();
  audio.currentTime = video.currentTime;
  if (!video.paused) audio.play().catch(() => video.pause());
}

function retryAfterMediaError(failedElement: HTMLMediaElement): boolean {
  const option = currentVideoOption ?? dashOptionAfterHls;
  if (option === null || !mediaRetryBudget.tryToSpend(Date.now())) return false;
  if (failedElement === audio) {
    restartAudio();
    return true;
  }
  const shouldResume = playingBeforeError;
  playVideoOption(option);
  if (shouldResume) video.play().catch(() => undefined);
  return true;
}

function handleMediaError(event: Event): void {
  const failedElement = event.currentTarget;
  if (!(failedElement instanceof HTMLMediaElement) || failedElement.error === null) return;
  const videoDescription = currentVideoOption === null ? "hls" : describeOption(currentVideoOption);
  const source = failedElement === video ? `video ${videoDescription}` : "audio";
  const { code, message } = failedElement.error;
  const detail = `${source} error ${code} at ${Math.round(video.currentTime)}s: ${message}`;
  const retried = retryAfterMediaError(failedElement);
  logOnServer(`${detail} (${retried ? "retried" : "gave up"})`);
  if (!retried) reportFailure("playback", detail);
}

video.addEventListener("play", () => {
  playingBeforeError = true;
});
video.addEventListener("pause", () => {
  playingBeforeError = false;
});
video.addEventListener("error", handleMediaError);
audio.addEventListener("error", handleMediaError);
video.addEventListener("ended", () => notifyPage({ type: "veski:ended" }));
video.addEventListener("timeupdate", applyPendingSkip);
audio.addEventListener("timeupdate", applyPendingSkip);
shareStateWithYoutube();
listenToPageMessages();
listenToOwnKeys();
bindPointerSpeedHold(video, runShortcut);
bindWheelVolume(requireElement("volume", HTMLElement), runShortcut);
startPlayback().catch((error: unknown) => {
  const kind = error instanceof PlaybackFailure ? error.kind : "playback";
  const detail = error instanceof Error ? error.message : String(error);
  if (kind === "playback") logOnServer(detail);
  reportFailure(kind, detail);
});
