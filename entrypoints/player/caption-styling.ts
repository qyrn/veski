import {
  CAPTION_BACKGROUND_OPACITIES,
  CAPTION_TEXT_OPACITIES,
  type CaptionStyle,
  captionStyleSheet,
  cycledValue,
  parseCaptionStyle,
  steppedFontScale,
} from "../../lib/caption-style.ts";
import type { Direction } from "../../lib/player-shortcuts.ts";

export interface CaptionStyling {
  stepFontSize(direction: Direction): string;
  cycleTextOpacity(): string;
  cycleBackgroundOpacity(): string;
}

const STORAGE_KEY = "veski:caption-style";

const percent = (value: number): string => `${Math.round(value * 100)} %`;

export function mountCaptionStyling(): CaptionStyling {
  const sheet = document.createElement("style");
  document.head.append(sheet);
  let style = parseCaptionStyle(localStorage.getItem(STORAGE_KEY));
  sheet.textContent = captionStyleSheet(style);

  const apply = (next: CaptionStyle): void => {
    style = next;
    sheet.textContent = captionStyleSheet(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  return {
    stepFontSize(direction) {
      apply({ ...style, fontScale: steppedFontScale(style.fontScale, direction) });
      return `Taille du texte ${percent(style.fontScale)}`;
    },
    cycleTextOpacity() {
      apply({ ...style, textOpacity: cycledValue(style.textOpacity, CAPTION_TEXT_OPACITIES) });
      return `Opacité du texte ${percent(style.textOpacity)}`;
    },
    cycleBackgroundOpacity() {
      apply({
        ...style,
        backgroundOpacity: cycledValue(style.backgroundOpacity, CAPTION_BACKGROUND_OPACITIES),
      });
      return `Opacité du fond ${percent(style.backgroundOpacity)}`;
    },
  };
}
