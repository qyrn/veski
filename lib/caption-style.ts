import type { Direction } from "./player-shortcuts.ts";

export interface CaptionStyle {
  fontScale: number;
  textOpacity: number;
  backgroundOpacity: number;
}

export const CAPTION_FONT_SCALES = [0.5, 0.75, 1, 1.5, 2, 3, 4] as const;
export const CAPTION_TEXT_OPACITIES = [0.25, 0.5, 0.75, 1] as const;
export const CAPTION_BACKGROUND_OPACITIES = [0, 0.25, 0.5, 0.75, 1] as const;

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  fontScale: 1,
  textOpacity: 1,
  backgroundOpacity: 0.75,
};

function isOneOf(value: unknown, allowed: readonly number[]): value is number {
  return typeof value === "number" && allowed.includes(value);
}

export function parseCaptionStyle(raw: string | null): CaptionStyle {
  try {
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_CAPTION_STYLE;
    const fontScale = "fontScale" in parsed ? parsed.fontScale : undefined;
    const textOpacity = "textOpacity" in parsed ? parsed.textOpacity : undefined;
    const backgroundOpacity = "backgroundOpacity" in parsed ? parsed.backgroundOpacity : undefined;
    return {
      fontScale: isOneOf(fontScale, CAPTION_FONT_SCALES)
        ? fontScale
        : DEFAULT_CAPTION_STYLE.fontScale,
      textOpacity: isOneOf(textOpacity, CAPTION_TEXT_OPACITIES)
        ? textOpacity
        : DEFAULT_CAPTION_STYLE.textOpacity,
      backgroundOpacity: isOneOf(backgroundOpacity, CAPTION_BACKGROUND_OPACITIES)
        ? backgroundOpacity
        : DEFAULT_CAPTION_STYLE.backgroundOpacity,
    };
  } catch {
    return DEFAULT_CAPTION_STYLE;
  }
}

export function steppedFontScale(scale: number, direction: Direction): number {
  const scales: readonly number[] = CAPTION_FONT_SCALES;
  const nextIndex = Math.min(Math.max(scales.indexOf(scale) + direction, 0), scales.length - 1);
  return scales[nextIndex] ?? scale;
}

export function cycledValue(value: number, cycle: readonly number[]): number {
  const index = cycle.indexOf(value);
  return cycle[(index + 1) % cycle.length] ?? value;
}

export function captionStyleSheet(style: CaptionStyle): string {
  return `video::cue { font-size: ${style.fontScale * 100}%; color: rgba(255, 255, 255, ${style.textOpacity}); background: rgba(8, 8, 8, ${style.backgroundOpacity}); }`;
}
