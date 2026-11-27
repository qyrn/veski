import { formatTime } from "../../lib/format-time.ts";
import { chapterAt, storyboardFrameAt } from "../../lib/seek-preview.ts";
import type { SponsorBlockSegment } from "../../lib/sponsorblock-segments.ts";
import type { Chapter, Storyboard } from "../../lib/stream-catalog.ts";
import { requireElement } from "./dom.ts";

export interface ProgressBar {
  refresh(): void;
  setSeekPreview(chapters: readonly Chapter[], storyboard: Storyboard | null): void;
  setSponsorBlockSegments(segments: readonly SponsorBlockSegment[]): void;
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
  const preview = requireElement("progress-preview", HTMLElement);
  const chapterLabel = requireElement("progress-chapter", HTMLElement);
  const timeLabel = requireElement("progress-time", HTMLElement);
  const chapterGaps = requireElement("progress-chapters", HTMLElement);
  const sponsorBlockLayer = requireElement("progress-sponsorblock", HTMLElement);
  let chapters: readonly Chapter[] = [];
  let sponsorBlockSegments: readonly SponsorBlockSegment[] = [];
  let storyboard: Storyboard | null = null;
  let scrubFraction: number | null = null;

  const fractionAt = (clientX: number): number => {
    const bounds = bar.getBoundingClientRect();
    return Math.min(Math.max((clientX - bounds.left) / bounds.width, 0), 1);
  };

  const showPlayed = (fraction: number): void => {
    played.style.width = toPercent(fraction);
    thumb.style.left = toPercent(fraction);
  };

  const showPreviewAt = (seconds: number): void => {
    const frame = storyboard === null ? null : storyboardFrameAt(storyboard, seconds);
    preview.hidden = frame === null || storyboard === null;
    if (frame === null || storyboard === null) return;
    Object.assign(preview.style, {
      width: `${storyboard.tileWidth}px`,
      height: `${storyboard.tileHeight}px`,
      backgroundImage: `url("${encodeURI(frame.sheetUrl)}")`,
      backgroundPosition: `-${frame.offsetX}px -${frame.offsetY}px`,
    });
  };

  const showTooltip = (fraction: number): void => {
    const seconds = fraction * playableDuration(video);
    const chapter = chapterAt(chapters, seconds);
    chapterLabel.hidden = chapter === null;
    chapterLabel.textContent = chapter?.title ?? "";
    timeLabel.textContent = formatTime(seconds);
    showPreviewAt(seconds);
    tooltip.hidden = false;
    const bounds = bar.getBoundingClientRect();
    const halfWidth = tooltip.offsetWidth / 2;
    const left = Math.min(Math.max(fraction * bounds.width, halfWidth), bounds.width - halfWidth);
    tooltip.style.left = `${left}px`;
    hover.style.width = toPercent(fraction);
  };

  const drawChapterGaps = (): void => {
    const duration = playableDuration(video);
    chapterGaps.replaceChildren(
      ...chapters
        .filter((chapter) => chapter.start > 0 && duration > 0)
        .map((chapter) => {
          const gap = document.createElement("div");
          gap.className = "progress-chapter-gap";
          gap.style.left = toPercent(chapter.start / duration);
          return gap;
        }),
    );
  };

  const drawSponsorBlockSegments = (): void => {
    const duration = playableDuration(video);
    if (duration <= 0) return;
    sponsorBlockLayer.replaceChildren(
      ...sponsorBlockSegments.map((segment) => {
        const mark = document.createElement("div");
        mark.className = "progress-sponsorblock-segment";
        mark.style.left = toPercent(segment.start / duration);
        mark.style.width = toPercent((segment.end - segment.start) / duration);
        mark.style.backgroundColor = segment.color;
        return mark;
      }),
    );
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

  video.addEventListener("durationchange", () => {
    drawChapterGaps();
    drawSponsorBlockSegments();
  });

  return {
    refresh,
    setSeekPreview(nextChapters, nextStoryboard) {
      chapters = nextChapters;
      storyboard = nextStoryboard;
      drawChapterGaps();
    },
    setSponsorBlockSegments(segments) {
      sponsorBlockSegments = segments;
      drawSponsorBlockSegments();
    },
  };
}
