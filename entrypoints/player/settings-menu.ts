import type { QualityLevel } from "../../lib/quality-levels.ts";
import { subtitleLabel } from "../../lib/subtitle-labels.ts";
import { requireElement } from "./dom.ts";
import type { SubtitleControl } from "./subtitles.ts";

export interface QualityControl {
  levels: readonly QualityLevel[];
  autoLevel: QualityLevel;
  selectedLevel(): QualityLevel | null;
  select(level: QualityLevel | null): void;
}

const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

function speedLabel(speed: number): string {
  return speed === 1 ? "Normale" : String(speed).replace(".", ",");
}

function icon(iconId: string, className?: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  if (className !== undefined) svg.classList.add(className);
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${iconId}`);
  svg.append(use);
  return svg;
}

function span(className: string, text: string): HTMLSpanElement {
  const element = document.createElement("span");
  element.className = className;
  element.textContent = text;
  return element;
}

function menuRow(onActivate: () => void, ...children: Node[]): HTMLButtonElement {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "menu-row";
  row.append(...children);
  row.addEventListener("click", (event) => {
    event.stopPropagation();
    onActivate();
  });
  return row;
}

function choiceRow(label: string, detail: string | null, checked: boolean, onPick: () => void) {
  const row = menuRow(onPick, icon("icon-check", "menu-check"), span("menu-row-label", label));
  if (detail !== null)
    row.querySelector(".menu-row-label")?.append(span("menu-row-detail", detail));
  row.setAttribute("role", "menuitemradio");
  row.setAttribute("aria-checked", String(checked));
  return row;
}

export function mountSettingsMenu(
  video: HTMLVideoElement,
  quality: QualityControl,
  subtitles: SubtitleControl,
): void {
  const menu = requireElement("settings-menu", HTMLElement);
  const button = requireElement("settings-button", HTMLButtonElement);

  const qualitySummary = (): string => {
    const selected = quality.selectedLevel();
    return selected === null ? `Auto (${quality.autoLevel.label})` : selected.label;
  };

  const showView = (rows: HTMLElement[]): void => {
    menu.replaceChildren(...rows);
    menu.querySelector<HTMLElement>(".menu-row")?.focus({ preventScroll: true });
  };

  const header = (title: string): HTMLButtonElement => {
    const row = menuRow(showMainView, icon("icon-back"), span("menu-row-label", title));
    row.classList.add("menu-header");
    return row;
  };

  const showSpeedView = (): void => {
    showView([
      header("Vitesse de lecture"),
      ...PLAYBACK_SPEEDS.map((speed) =>
        choiceRow(speedLabel(speed), null, video.playbackRate === speed, () => {
          video.playbackRate = speed;
          closeMenu();
        }),
      ),
    ]);
  };

  const showQualityView = (): void => {
    const selected = quality.selectedLevel();
    showView([
      header("Qualité"),
      ...quality.levels.map((level) =>
        choiceRow(level.label, level.codecName, selected === level, () => {
          quality.select(level);
          closeMenu();
        }),
      ),
      choiceRow(
        "Auto",
        `${quality.autoLevel.label} ${quality.autoLevel.codecName}`,
        selected === null,
        () => {
          quality.select(null);
          closeMenu();
        },
      ),
    ]);
  };

  const subtitleSummary = (): string => {
    const selected = subtitles.selected();
    return selected === null ? "Désactivés" : subtitleLabel(selected);
  };

  const showSubtitleView = (): void => {
    const selected = subtitles.selected();
    showView([
      header("Sous-titres"),
      choiceRow("Désactivés", null, selected === null, () => {
        subtitles.select(null);
        closeMenu();
      }),
      ...subtitles.tracks.map((track) =>
        choiceRow(subtitleLabel(track), null, selected === track, () => {
          subtitles.select(track);
          closeMenu();
        }),
      ),
    ]);
  };

  function showMainView(): void {
    const subtitleRow =
      subtitles.tracks.length === 0
        ? []
        : [
            menuRow(
              showSubtitleView,
              span("menu-row-label", "Sous-titres"),
              span("menu-row-value", subtitleSummary()),
              icon("icon-chevron"),
            ),
          ];
    showView([
      ...subtitleRow,
      menuRow(
        showSpeedView,
        span("menu-row-label", "Vitesse de lecture"),
        span("menu-row-value", speedLabel(video.playbackRate)),
        icon("icon-chevron"),
      ),
      menuRow(
        showQualityView,
        span("menu-row-label", "Qualité"),
        span("menu-row-value", qualitySummary()),
        icon("icon-chevron"),
      ),
    ]);
  }

  function closeMenu(): void {
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
  }

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!menu.hidden) {
      closeMenu();
      return;
    }
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    showMainView();
  });

  menu.addEventListener("click", (event) => event.stopPropagation());
  document.addEventListener("click", closeMenu);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      closeMenu();
      button.focus();
    }
  });
}

export function isSettingsMenuOpen(): boolean {
  return !requireElement("settings-menu", HTMLElement).hidden;
}
