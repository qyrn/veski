import { formatTime } from "../../lib/format-time.ts";
import { requireElement } from "./dom.ts";

export interface ProgressBar {
  refresh(): void;
}

function playableDuration(video: HTMLVideoElement): number {
  return Number.isFinite(video.duration) ? video.duration : 0;
}

function bufferedEnd(video: HTMLVideoElement): number {
  const { buffered, currentTime } = video;
  for (let index = 0; index < buffered.length; index += 1) {
    if (buffered.start(index) <= currentTime + 0.5 && currentTime <= buffered.end(index)) {
      return buffered.end(index);
    }
  }
  return currentTime;
}

function toPercent(fraction: number): string {
  return `${Math.min(Math.max(fraction, 0), 1) * 100}%`;
}

export function mountProgressBar(video: HTMLVideoElement): ProgressBar {
  const bar = requireElement("progress", HTMLElement);
  const played = requireElement("progress-played", HTMLElement);
  const buffered = requireElement("progress-buffered", HTMLElement);
  const hover = requireElement("progress-hover", HTMLElement);
  const thumb = requireElement("progress-thumb", HTMLElement);
  const tooltip = requireElement("progress-tooltip", HTMLElement);
  let scrubFraction: number | null = null;

  const fractionAt = (clientX: number): number => {
    const bounds = bar.getBoundingClientRect();
    return Math.min(Math.max((clientX - bounds.left) / bounds.width, 0), 1);
  };

  const showPlayed = (fraction: number): void => {
    played.style.width = toPercent(fraction);
    thumb.style.left = toPercent(fraction);
  };

  const showTooltip = (fraction: number): void => {
    const bounds = bar.getBoundingClientRect();
    const halfWidth = tooltip.offsetWidth / 2;
    const left = Math.min(Math.max(fraction * bounds.width, halfWidth), bounds.width - halfWidth);
    tooltip.textContent = formatTime(fraction * playableDuration(video));
    tooltip.style.left = `${left}px`;
    tooltip.hidden = false;
    hover.style.width = toPercent(fraction);
  };

  const refresh = (): void => {
    const duration = playableDuration(video);
    if (scrubFraction === null) {
      showPlayed(duration > 0 ? video.currentTime / duration : 0);
    }
    buffered.style.width = toPercent(duration > 0 ? bufferedEnd(video) / duration : 0);
    bar.setAttribute("aria-valuemax", String(Math.round(duration)));
    bar.setAttribute("aria-valuenow", String(Math.round(video.currentTime)));
    bar.setAttribute(
      "aria-valuetext",
      `${formatTime(video.currentTime)} sur ${formatTime(duration)}`,
    );
  };

  bar.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    bar.setPointerCapture(event.pointerId);
    bar.classList.add("is-scrubbing");
    scrubFraction = fractionAt(event.clientX);
    showPlayed(scrubFraction);
    showTooltip(scrubFraction);
  });

  bar.addEventListener("pointermove", (event) => {
    const fraction = fractionAt(event.clientX);
    showTooltip(fraction);
    if (scrubFraction === null) return;
    scrubFraction = fraction;
    showPlayed(fraction);
  });

  const finishScrub = (): void => {
    if (scrubFraction === null) return;
    video.currentTime = scrubFraction * playableDuration(video);
    scrubFraction = null;
    bar.classList.remove("is-scrubbing");
    refresh();
  };

  bar.addEventListener("pointerup", finishScrub);
  bar.addEventListener("pointercancel", finishScrub);
  bar.addEventListener("pointerleave", () => {
    if (scrubFraction === null) tooltip.hidden = true;
  });

  return { refresh };
}
