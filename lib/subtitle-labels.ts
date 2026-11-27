import type { SubtitleKind, SubtitleOption } from "./stream-catalog.ts";

const LANGUAGE_NAMES = new Intl.DisplayNames(["fr"], { type: "language", fallback: "code" });

const KIND_SUFFIXES: Readonly<Record<SubtitleKind, string>> = {
  manual: "",
  auto: " (générés automatiquement)",
  translated: " (traduction automatique)",
};

function languageName(languageCode: string): string {
  let name: string;
  try {
    name = LANGUAGE_NAMES.of(languageCode) ?? languageCode;
  } catch {
    name = languageCode;
  }
  return name.charAt(0).toLocaleUpperCase("fr") + name.slice(1);
}

export function subtitleLabel(subtitle: Pick<SubtitleOption, "languageCode" | "kind">): string {
  return `${languageName(subtitle.languageCode)}${KIND_SUFFIXES[subtitle.kind]}`;
}

export function sortSubtitlesForMenu(subtitles: readonly SubtitleOption[]): SubtitleOption[] {
  const kindOrder: SubtitleKind[] = ["manual", "auto", "translated"];
  return [...subtitles].sort(
    (first, second) =>
      kindOrder.indexOf(first.kind) - kindOrder.indexOf(second.kind) ||
      subtitleLabel(first).localeCompare(subtitleLabel(second), "fr"),
  );
}
