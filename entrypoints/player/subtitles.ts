import { SERVER_ORIGIN } from "../../lib/server-address.ts";
import type { SubtitleKind, SubtitleOption } from "../../lib/stream-catalog.ts";
import { sortSubtitlesForMenu, subtitleLabel } from "../../lib/subtitle-labels.ts";
import { requireElement } from "./dom.ts";

export interface SubtitleControl {
  tracks: readonly SubtitleOption[];
  selected(): SubtitleOption | null;
  select(subtitle: SubtitleOption | null): void;
  toggle(): void;
  setControlsVisible(visible: boolean): void;
}

interface SubtitlePreference {
  languageCode: string;
  kind: SubtitleKind;
}

const PREFERENCE_KEY = "veski:subtitles";
const PREFERRED_LANGUAGE = "fr";
const CUE_LINE_ABOVE_CONTROLS = -4;

function readPreference(): SubtitlePreference | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFERENCE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const languageCode = "languageCode" in parsed ? parsed.languageCode : undefined;
    const kind = "kind" in parsed ? parsed.kind : undefined;
    if (typeof languageCode !== "string") return null;
    if (kind !== "manual" && kind !== "auto" && kind !== "translated") return null;
    return { languageCode, kind };
  } catch {
    return null;
  }
}

function savePreference(subtitle: SubtitleOption | null): void {
  const preference: SubtitlePreference | null =
    subtitle === null ? null : { languageCode: subtitle.languageCode, kind: subtitle.kind };
  localStorage.setItem(PREFERENCE_KEY, JSON.stringify(preference));
}

function matchPreference(
  tracks: readonly SubtitleOption[],
  preference: SubtitlePreference,
): SubtitleOption | undefined {
  const sameLanguage = tracks.filter((track) => track.languageCode === preference.languageCode);
  return sameLanguage.find((track) => track.kind === preference.kind) ?? sameLanguage[0];
}

function centerCues(track: TextTrack, line: LineAndPositionSetting): void {
  for (const cue of Array.from(track.cues ?? [])) {
    if (!(cue instanceof VTTCue)) continue;
    cue.align = "center";
    cue.position = "auto";
    cue.line = line;
  }
}

export function mountSubtitles(
  video: HTMLVideoElement,
  subtitles: readonly SubtitleOption[],
): SubtitleControl {
  const ccButton = requireElement("cc-button", HTMLButtonElement);
  const tracks = sortSubtitlesForMenu(subtitles);
  const trackElements = new Map<SubtitleOption, Promise<HTMLTrackElement>>();
  let selectedSubtitle: SubtitleOption | null = null;
  let lastSelected: SubtitleOption | null = null;
  let cueLine: LineAndPositionSetting = "auto";

  const loadTrackElement = async (subtitle: SubtitleOption): Promise<HTMLTrackElement> => {
    const response = await fetch(`${SERVER_ORIGIN}${subtitle.subtitlePath}`);
    if (!response.ok) throw new Error(`subtitle answered ${response.status}`);
    const element = document.createElement("track");
    element.kind = "subtitles";
    element.srclang = subtitle.languageCode;
    element.label = subtitleLabel(subtitle);
    element.src = URL.createObjectURL(await response.blob());
    video.append(element);
    element.track.mode = "hidden";
    await new Promise((resolve) => element.addEventListener("load", resolve, { once: true }));
    return element;
  };

  const trackElementFor = (subtitle: SubtitleOption): Promise<HTMLTrackElement> => {
    const existing = trackElements.get(subtitle);
    if (existing !== undefined) return existing;
    const loading = loadTrackElement(subtitle);
    trackElements.set(subtitle, loading);
    loading.catch(() => trackElements.delete(subtitle));
    return loading;
  };

  const showSelection = (): void => {
    const active = selectedSubtitle !== null;
    ccButton.setAttribute("aria-pressed", String(active));
    ccButton.setAttribute(
      "aria-label",
      active ? "Désactiver les sous-titres (c)" : "Activer les sous-titres (c)",
    );
  };

  const select = (subtitle: SubtitleOption | null): void => {
    selectedSubtitle = subtitle;
    if (subtitle !== null) lastSelected = subtitle;
    savePreference(subtitle);
    showSelection();
    for (const textTrack of Array.from(video.textTracks)) textTrack.mode = "disabled";
    if (subtitle === null) return;
    trackElementFor(subtitle)
      .then((element) => {
        if (selectedSubtitle !== subtitle) return;
        centerCues(element.track, cueLine);
        element.track.mode = "showing";
      })
      .catch(() => {
        if (selectedSubtitle === subtitle) select(null);
      });
  };

  const defaultSubtitle = (): SubtitleOption | undefined => {
    const preference = readPreference();
    return (
      lastSelected ??
      (preference === null ? undefined : matchPreference(tracks, preference)) ??
      matchPreference(tracks, { languageCode: PREFERRED_LANGUAGE, kind: "manual" }) ??
      tracks[0]
    );
  };

  const toggle = (): void => {
    if (selectedSubtitle !== null) select(null);
    else select(defaultSubtitle() ?? null);
  };

  const setControlsVisible = (visible: boolean): void => {
    cueLine = visible ? CUE_LINE_ABOVE_CONTROLS : "auto";
    const showing = Array.from(video.textTracks).find((track) => track.mode === "showing");
    if (showing !== undefined) centerCues(showing, cueLine);
  };

  ccButton.hidden = tracks.length === 0;
  ccButton.addEventListener("click", toggle);
  showSelection();
  const preference = readPreference();
  const remembered = preference === null ? undefined : matchPreference(tracks, preference);
  if (remembered !== undefined) select(remembered);

  return {
    tracks,
    selected: () => selectedSubtitle,
    select,
    toggle,
    setControlsVisible,
  };
}
