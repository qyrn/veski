import { describe, expect, it } from "vitest";
import type { SubtitleOption } from "./stream-catalog.ts";
import { sortSubtitlesForMenu, subtitleLabel } from "./subtitle-labels.ts";

const subtitle = (languageCode: string, kind: SubtitleOption["kind"]): SubtitleOption => ({
  subtitlePath: `/subtitle/${languageCode}`,
  languageCode,
  kind,
});

describe("subtitleLabel", () => {
  it("names languages in French and says how the track was made", () => {
    expect(subtitleLabel(subtitle("en", "manual"))).toBe("Anglais");
    expect(subtitleLabel(subtitle("en", "auto"))).toBe("Anglais (générés automatiquement)");
    expect(subtitleLabel(subtitle("fr", "translated"))).toBe("Français (traduction automatique)");
  });

  it("keeps the code when the language is unknown", () => {
    expect(subtitleLabel(subtitle("not a code", "manual"))).toBe("Not a code");
  });
});

describe("sortSubtitlesForMenu", () => {
  it("lists real subtitles alphabetically before automatic ones", () => {
    const sorted = sortSubtitlesForMenu([
      subtitle("fr", "translated"),
      subtitle("en", "auto"),
      subtitle("es", "manual"),
      subtitle("de", "manual"),
    ]);
    expect(sorted.map(subtitleLabel)).toEqual([
      "Allemand",
      "Espagnol",
      "Anglais (générés automatiquement)",
      "Français (traduction automatique)",
    ]);
  });
});
