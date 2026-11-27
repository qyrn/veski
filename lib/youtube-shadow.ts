import type { BridgeCommand, BridgeReport } from "./bridge-protocol.ts";

export interface YoutubePlayerApi {
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  setPlaybackQualityRange?(minimum: string, maximum: string): void;
}

const PLAYING = 1;
const BUFFERING = 3;
const MAX_SHADOW_DRIFT_SECONDS = 3;
const MIN_RESUME_SECONDS = 5;
const RESUME_CHECK_TIMEOUT_MS = 6000;
const SHADOW_QUALITY = "tiny";

export interface ShadowEnvironment {
  findPlayer(): YoutubePlayerApi | null;
  isAdShowing(): boolean;
  report(report: BridgeReport): void;
  now(): number;
}

export interface ShadowController {
  handle(command: BridgeCommand): void;
  restoreSound(): void;
}

export function createShadowController(environment: ShadowEnvironment): ShadowController {
  let mutedByVeski = false;
  let resumeCheckDeadline: number | null = null;
  let resumeChecked = false;
  let qualityLowered = false;

  const restoreSound = (): void => {
    if (!mutedByVeski) return;
    environment.findPlayer()?.unMute();
    mutedByVeski = false;
  };

  const silence = (player: YoutubePlayerApi): void => {
    if (!player.isMuted()) {
      player.mute();
      mutedByVeski = true;
    }
    if (!qualityLowered) {
      player.setPlaybackQualityRange?.(SHADOW_QUALITY, SHADOW_QUALITY);
      qualityLowered = true;
    }
  };

  const checkResumePoint = (player: YoutubePlayerApi): boolean => {
    resumeCheckDeadline ??= environment.now() + RESUME_CHECK_TIMEOUT_MS;
    if (player.getPlayerState() === PLAYING) {
      const time = player.getCurrentTime();
      if (time > MIN_RESUME_SECONDS) environment.report({ type: "resume-point", time });
      return true;
    }
    player.playVideo();
    return environment.now() > resumeCheckDeadline;
  };

  const shadow = (time: number, paused: boolean, rate: number, followTime: boolean): void => {
    const player = environment.findPlayer();
    if (player === null) return;
    silence(player);
    if (environment.isAdShowing()) {
      player.playVideo();
      return;
    }
    if (!resumeChecked) {
      resumeChecked = checkResumePoint(player);
      return;
    }
    if (player.getPlaybackRate() !== rate) player.setPlaybackRate(rate);
    const state = player.getPlayerState();
    if (paused && state === PLAYING) player.pauseVideo();
    if (!paused && state !== PLAYING && state !== BUFFERING) player.playVideo();
    if (followTime && Math.abs(player.getCurrentTime() - time) > MAX_SHADOW_DRIFT_SECONDS) {
      player.seekTo(time, true);
    }
  };

  const reset = (): void => {
    resumeChecked = false;
    qualityLowered = false;
    resumeCheckDeadline = null;
  };

  const release = (resumePlayback: boolean): void => {
    const player = environment.findPlayer();
    reset();
    if (player === null) return;
    restoreSound();
    player.setPlaybackQualityRange?.("auto", "auto");
    if (resumePlayback) player.playVideo();
    else player.pauseVideo();
  };

  return {
    handle(command) {
      switch (command.action) {
        case "shadow":
          shadow(command.time, command.paused, command.rate, command.followTime);
          return;
        case "release":
          release(command.resumePlayback);
          return;
        case "reset":
          reset();
          return;
      }
    },
    restoreSound,
  };
}
