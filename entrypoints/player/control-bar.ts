import { formatTime } from "../../lib/format-time.ts";
import { requireElement, setIcon } from "./dom.ts";
import { mountProgressBar, type ProgressBar } from "./progress-bar.ts";
import { isSettingsMenuOpen } from "./settings-menu.ts";

export interface ControlBar {
  setSeekPreview: ProgressBar["setSeekPreview"];
  setSponsorBlockSegments: ProgressBar["setSponsorBlockSegments"];
  togglePlayback(): void;
  toggleFullscreen(): void;
  flashBezel(): void;
}

interface ControlBarActions {
  onNext(): void;
  onTheater(): void;
  onControlsVisibilityChange(visible: boolean): void;
}

const IDLE_DELAY_MS = 2500;
const SPINNER_DELAY_MS = 300;

export function mountControlBar(video: HTMLVideoElement, actions: ControlBarActions): ControlBar {
  const player = requireElement("player", HTMLElement);
  const chrome = requireElement("chrome", HTMLElement);
  const playButton = requireElement("play-button", HTMLButtonElement);
  const muteButton = requireElement("mute-button", HTMLButtonElement);
  const volumeSlider = requireElement("volume-slider", HTMLInputElement);
  const fullscreenButton = requireElement("fullscreen-button", HTMLButtonElement);
  const currentTime = requireElement("current-time", HTMLElement);
  const duration = requireElement("duration", HTMLElement);
  const spinner = requireElement("spinner", HTMLElement);
  const bezel = requireElement("bezel", HTMLElement);
  const progress = mountProgressBar(video);

  const flashBezel = (): void => {
    setIcon(bezel, video.paused ? "icon-pause" : "icon-play");
    bezel.classList.remove("is-flashing");
    void bezel.offsetWidth;
    bezel.classList.add("is-flashing");
  };

  const togglePlayback = (): void => {
    if (video.paused || video.ended) video.play().catch(() => undefined);
    else video.pause();
    flashBezel();
  };

  const toggleFullscreen = (): void => {
    if (document.fullscreenElement === null) player.requestFullscreen().catch(() => undefined);
    else document.exitFullscreen().catch(() => undefined);
  };

  const showPlaybackState = (): void => {
    const paused = video.paused;
    player.classList.toggle("is-paused", paused);
    setIcon(playButton, paused ? "icon-play" : "icon-pause");
    playButton.setAttribute("aria-label", paused ? "Lecture (k)" : "Pause (k)");
  };

  const showVolume = (): void => {
    const silent = video.muted || video.volume === 0;
    setIcon(muteButton, silent ? "icon-muted" : "icon-volume");
    muteButton.setAttribute("aria-label", silent ? "Réactiver le son (m)" : "Couper le son (m)");
    volumeSlider.value = String(video.muted ? 0 : video.volume);
  };

  const showTimes = (): void => {
    if (video.readyState === HTMLMediaElement.HAVE_NOTHING) return;
    currentTime.textContent = formatTime(video.currentTime);
    duration.textContent = formatTime(video.duration);
    progress.refresh();
  };

  let spinnerTimer: number | undefined;
  const showSpinnerSoon = (): void => {
    window.clearTimeout(spinnerTimer);
    spinnerTimer = window.setTimeout(() => {
      spinner.hidden = false;
    }, SPINNER_DELAY_MS);
  };
  const hideSpinner = (): void => {
    window.clearTimeout(spinnerTimer);
    spinner.hidden = true;
  };

  let idleTimer: number | undefined;
  let refreshLoopRunning = false;
  const setIdle = (idle: boolean): void => {
    if (player.classList.contains("is-idle") !== idle) actions.onControlsVisibilityChange(!idle);
    player.classList.toggle("is-idle", idle);
    if (idle || refreshLoopRunning) return;
    refreshLoopRunning = true;
    requestAnimationFrame(refreshWhileVisible);
  };
  const wakeControls = (): void => {
    setIdle(false);
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      const pointerOnControls = chrome.matches(":hover");
      if (!video.paused && !isSettingsMenuOpen() && !pointerOnControls) setIdle(true);
      else wakeControls();
    }, IDLE_DELAY_MS);
  };

  function refreshWhileVisible(): void {
    showTimes();
    refreshLoopRunning = !player.classList.contains("is-idle");
    if (refreshLoopRunning) requestAnimationFrame(refreshWhileVisible);
  }

  playButton.addEventListener("click", togglePlayback);
  requireElement("next-button", HTMLButtonElement).addEventListener("click", actions.onNext);
  requireElement("theater-button", HTMLButtonElement).addEventListener("click", actions.onTheater);
  fullscreenButton.addEventListener("click", toggleFullscreen);
  muteButton.addEventListener("click", () => {
    if (video.volume === 0) video.volume = 1;
    video.muted = !video.muted;
  });
  volumeSlider.addEventListener("input", () => {
    video.volume = Number(volumeSlider.value);
    video.muted = video.volume === 0;
  });

  video.addEventListener("click", togglePlayback);
  video.addEventListener("dblclick", toggleFullscreen);
  video.addEventListener("play", showPlaybackState);
  video.addEventListener("pause", () => {
    showPlaybackState();
    wakeControls();
  });
  video.addEventListener("volumechange", showVolume);
  video.addEventListener("durationchange", showTimes);
  video.addEventListener("timeupdate", showTimes);
  video.addEventListener("waiting", showSpinnerSoon);
  video.addEventListener("seeking", showSpinnerSoon);
  for (const eventName of ["playing", "seeked", "canplay", "pause"]) {
    video.addEventListener(eventName, hideSpinner);
  }

  document.addEventListener("fullscreenchange", () => {
    const fullscreen = document.fullscreenElement !== null;
    setIcon(fullscreenButton, fullscreen ? "icon-fullscreen-exit" : "icon-fullscreen");
    fullscreenButton.setAttribute(
      "aria-label",
      fullscreen ? "Quitter le plein écran (f)" : "Plein écran (f)",
    );
  });
  player.addEventListener("pointermove", wakeControls);
  player.addEventListener("pointerdown", wakeControls);
  player.addEventListener("pointerleave", () => {
    if (!video.paused && !isSettingsMenuOpen()) setIdle(true);
  });
  document.addEventListener("keydown", wakeControls);

  showPlaybackState();
  showVolume();
  showTimes();
  wakeControls();

  return {
    togglePlayback,
    toggleFullscreen,
    flashBezel,
    setSeekPreview: progress.setSeekPreview,
    setSponsorBlockSegments: progress.setSponsorBlockSegments,
  };
}
