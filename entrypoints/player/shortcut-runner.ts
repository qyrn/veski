import type { PlayerToPageMessage } from "../../lib/overlay-messages.ts";
import {
  chapterStepTarget,
  clampedSeekTarget,
  frameDuration,
  steppedSpeed,
  steppedVolume,
} from "../../lib/playback-steps.ts";
import type { PlayerShortcut } from "../../lib/player-shortcuts.ts";
import { mountCaptionStyling } from "./caption-styling.ts";
import type { ControlBar } from "./control-bar.ts";
import { mountNotice } from "./notice.ts";
import type { SubtitleControl } from "./subtitles.ts";

interface ShortcutTargets {
  video: HTMLVideoElement;
  controls: ControlBar;
  subtitles(): SubtitleControl | null;
  chapterStarts(): readonly number[];
  frameRate(): number | null;
  notifyPage(message: PlayerToPageMessage): void;
}

const HELD_SPEED = 2;

function speedText(speed: number): string {
  return `${String(speed).replace(".", ",")}x`;
}

interface SpeedBeforeHold {
  rate: number;
  paused: boolean;
}

export function createShortcutRunner(targets: ShortcutTargets): (shortcut: PlayerShortcut) => void {
  const { video, controls } = targets;
  const notice = mountNotice();
  const flashNotice = notice.flash;
  let speedBeforeHold: SpeedBeforeHold | null = null;
  const captionStyling = mountCaptionStyling();
  const seekTo = (seconds: number): void => {
    video.currentTime = clampedSeekTarget(seconds, 0, video.duration);
  };

  return (shortcut) => {
    switch (shortcut.action) {
      case "toggle-play":
        controls.togglePlayback();
        return;
      case "speed-hold-start":
        if (speedBeforeHold !== null) return;
        speedBeforeHold = { rate: video.playbackRate, paused: video.paused };
        video.playbackRate = HELD_SPEED;
        if (video.paused) video.play().catch(() => undefined);
        notice.pin(`${speedText(HELD_SPEED)} >>`);
        return;
      case "speed-hold-end":
        if (speedBeforeHold === null) return;
        video.playbackRate = speedBeforeHold.rate;
        if (speedBeforeHold.paused) video.pause();
        speedBeforeHold = null;
        notice.unpin();
        return;
      case "seek-by":
        seekTo(video.currentTime + shortcut.seconds);
        return;
      case "seek-to-fraction":
        if (Number.isFinite(video.duration)) seekTo(video.duration * shortcut.fraction);
        return;
      case "seek-to-end":
        if (Number.isFinite(video.duration)) seekTo(video.duration);
        return;
      case "frame-step":
        video.pause();
        seekTo(video.currentTime + shortcut.direction * frameDuration(targets.frameRate()));
        return;
      case "speed-step":
        video.playbackRate = steppedSpeed(video.playbackRate, shortcut.direction);
        flashNotice(speedText(video.playbackRate));
        return;
      case "volume-step":
        video.volume = steppedVolume(video.volume, shortcut.direction);
        video.muted = video.volume === 0;
        flashNotice(`${Math.round(video.volume * 100)} %`);
        return;
      case "toggle-mute":
        video.muted = !video.muted;
        return;
      case "chapter-step": {
        const target = chapterStepTarget(
          targets.chapterStarts(),
          video.currentTime,
          shortcut.direction,
        );
        if (target !== null) seekTo(target);
        return;
      }
      case "toggle-subtitles":
        targets.subtitles()?.toggle();
        return;
      case "caption-size-step":
        flashNotice(captionStyling.stepFontSize(shortcut.direction));
        return;
      case "cycle-caption-text-opacity":
        flashNotice(captionStyling.cycleTextOpacity());
        return;
      case "cycle-caption-background-opacity":
        flashNotice(captionStyling.cycleBackgroundOpacity());
        return;
      case "toggle-fullscreen":
        controls.toggleFullscreen();
        return;
      case "toggle-theater":
        targets.notifyPage({ type: "veski:theater" });
        return;
      case "next-video":
        targets.notifyPage({ type: "veski:next" });
        return;
      case "previous-video":
        targets.notifyPage({ type: "veski:previous" });
        return;
      case "focus-search":
        targets.notifyPage({ type: "veski:search" });
        return;
    }
  };
}
