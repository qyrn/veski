import type { VideoStreamOption } from "./stream-catalog.ts";

export interface DecodingVerdict {
  supported: boolean;
  smooth: boolean;
  powerEfficient: boolean;
}

export type DecodingProbe = (option: VideoStreamOption) => Promise<DecodingVerdict>;

const CODEC_EFFICIENCY_RANK: readonly string[] = ["av01", "vp9", "vp09", "avc1"];

function codecRank(codec: string): number {
  const rank = CODEC_EFFICIENCY_RANK.findIndex((prefix) => codec.startsWith(prefix));
  return rank === -1 ? CODEC_EFFICIENCY_RANK.length : rank;
}

function byPixelsThenFrameRate(first: VideoStreamOption, second: VideoStreamOption): number {
  return (
    second.width * second.height - first.width * first.height || second.frameRate - first.frameRate
  );
}

export async function rankPlayableVideoOptions(
  options: readonly VideoStreamOption[],
  probe: DecodingProbe,
): Promise<VideoStreamOption[]> {
  const verdicts = await Promise.all(
    options.map(async (option) => ({ option, verdict: await probe(option) })),
  );
  const playable = verdicts.filter(
    ({ verdict }) => verdict.supported && (verdict.smooth || verdict.powerEfficient),
  );
  playable.sort(
    (first, second) =>
      byPixelsThenFrameRate(first.option, second.option) ||
      Number(second.verdict.powerEfficient) - Number(first.verdict.powerEfficient) ||
      codecRank(first.option.codec) - codecRank(second.option.codec),
  );
  return playable.map(({ option }) => option);
}

const UNAMBIGUOUS_CODEC_STRINGS: Readonly<Record<string, string>> = { vp9: "vp09.00.51.08" };

export function probeWithMediaCapabilities(option: VideoStreamOption): Promise<DecodingVerdict> {
  return navigator.mediaCapabilities.decodingInfo({
    type: "file",
    video: {
      contentType: `${option.mimeType}; codecs="${UNAMBIGUOUS_CODEC_STRINGS[option.codec] ?? option.codec}"`,
      width: option.width,
      height: option.height,
      bitrate: Math.max(option.bitrate, 1),
      framerate: option.frameRate,
    },
  });
}
