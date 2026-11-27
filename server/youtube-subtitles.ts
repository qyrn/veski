import type { SubtitleKind } from "../lib/stream-catalog.ts";
import { isJsonObject, type JsonObject, readString } from "./json-reading.ts";

export interface UpstreamSubtitle {
  trackId: string;
  languageCode: string;
  kind: SubtitleKind;
  url: string;
}

const TRANSLATION_TARGET_LANGUAGE = "fr";
const ORIGINAL_CAPTION_SUFFIX = "-orig";
const IGNORED_TRACKS = new Set(["live_chat"]);

function vttUrl(rawFormats: unknown): string | null {
  if (!Array.isArray(rawFormats)) return null;
  for (const rawFormat of rawFormats) {
    if (isJsonObject(rawFormat) && readString(rawFormat, "ext") === "vtt") {
      return readString(rawFormat, "url");
    }
  }
  return null;
}

function track(languageCode: string, kind: SubtitleKind, url: string | null): UpstreamSubtitle[] {
  return url === null ? [] : [{ trackId: `${kind}:${languageCode}`, languageCode, kind, url }];
}

function readTrackMap(rawInfo: JsonObject, key: string): JsonObject {
  const value = rawInfo[key];
  return isJsonObject(value) ? value : {};
}

export function parseSubtitleTracks(rawInfo: JsonObject): UpstreamSubtitle[] {
  const manualTracks = readTrackMap(rawInfo, "subtitles");
  const automaticTracks = readTrackMap(rawInfo, "automatic_captions");

  const manual = Object.entries(manualTracks)
    .filter(([languageCode]) => !IGNORED_TRACKS.has(languageCode))
    .flatMap(([languageCode, formats]) => track(languageCode, "manual", vttUrl(formats)));

  const originalCaption = Object.entries(automaticTracks).find(([key]) =>
    key.endsWith(ORIGINAL_CAPTION_SUFFIX),
  );
  const originalLanguage = originalCaption?.[0].slice(0, -ORIGINAL_CAPTION_SUFFIX.length);
  const automatic =
    originalCaption === undefined || originalLanguage === undefined
      ? []
      : track(originalLanguage, "auto", vttUrl(originalCaption[1]));

  const needsTranslation =
    originalLanguage !== undefined &&
    originalLanguage !== TRANSLATION_TARGET_LANGUAGE &&
    !manual.some((subtitle) => subtitle.languageCode === TRANSLATION_TARGET_LANGUAGE);
  const translated = needsTranslation
    ? track(
        TRANSLATION_TARGET_LANGUAGE,
        "translated",
        vttUrl(automaticTracks[TRANSLATION_TARGET_LANGUAGE]),
      )
    : [];

  return [...manual, ...automatic, ...translated];
}
