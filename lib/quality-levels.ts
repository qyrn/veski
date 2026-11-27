import type { VideoStreamOption } from "./stream-catalog.ts";

export interface QualityLevel {
  label: string;
  codecName: string;
  option: VideoStreamOption;
}

const CODEC_NAMES: ReadonlyArray<[prefix: string, name: string]> = [
  ["av01", "AV1"],
  ["vp09", "VP9"],
  ["vp9", "VP9"],
  ["avc1", "H.264"],
];

function codecName(codec: string): string {
  return CODEC_NAMES.find(([prefix]) => codec.startsWith(prefix))?.[1] ?? codec;
}

function qualityLabel(option: VideoStreamOption): string {
  const shortSide = Math.min(option.width, option.height);
  return option.frameRate > 30 ? `${shortSide}p${Math.round(option.frameRate)}` : `${shortSide}p`;
}

export function qualityLevels(rankedOptions: readonly VideoStreamOption[]): QualityLevel[] {
  const levelsByLabel = new Map<string, QualityLevel>();
  for (const option of rankedOptions) {
    const label = qualityLabel(option);
    if (!levelsByLabel.has(label)) {
      levelsByLabel.set(label, { label, codecName: codecName(option.codec), option });
    }
  }
  return [...levelsByLabel.values()];
}

function shortSideOf(label: string): number {
  return Number.parseInt(label, 10);
}

export function pickPreferredLevel(
  levels: readonly QualityLevel[],
  preferredLabel: string | null,
): QualityLevel | null {
  if (preferredLabel === null) return null;
  const exact = levels.find((level) => level.label === preferredLabel);
  if (exact !== undefined) return exact;
  const ceiling = shortSideOf(preferredLabel);
  return levels.find((level) => shortSideOf(level.label) <= ceiling) ?? levels.at(-1) ?? null;
}
