import { matchesTarget, type PictureSize, pickBridgeLevel } from "../../lib/hls-bridge-level.ts";
import { pickOriginalAudioTrack } from "../../lib/original-audio-track.ts";

export interface HlsBridge {
  matchesDash: boolean;
  stop(): void;
}

export async function startHlsBridge(
  video: HTMLVideoElement,
  manifestUrl: string,
  startAt: number,
  dashTarget: PictureSize,
  onFatalError: (detail: string) => void,
): Promise<HlsBridge | null> {
  const { default: Hls } = await import("hls.js");
  if (!Hls.isSupported()) return null;
  const hls = new Hls({ autoStartLoad: false });
  let reportFatalError = (_detail: string): void => undefined;
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (data.fatal) reportFatalError(`hls ${data.type}: ${data.details}`);
  });
  hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_event, data) => {
    const originalTrack = pickOriginalAudioTrack(
      data.audioTracks.map((track) => ({
        name: track.name,
        youtubeTags: track.attrs["YT-EXT-XTAGS"],
      })),
    );
    if (originalTrack !== -1 && originalTrack !== hls.audioTrack) hls.audioTrack = originalTrack;
  });
  const chosenLevel = await new Promise<PictureSize | null>((resolve) => {
    reportFatalError = () => resolve(null);
    hls.once(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      const levels = data.levels.map((level) => ({
        width: level.width,
        height: level.height,
        frameRate: level.frameRate,
      }));
      const index = pickBridgeLevel(levels, dashTarget);
      if (index === -1) {
        resolve(null);
        return;
      }
      hls.startLevel = index;
      hls.loadLevel = index;
      hls.startLoad(startAt);
      resolve(levels[index] ?? null);
    });
    hls.loadSource(manifestUrl);
    hls.attachMedia(video);
  });
  if (chosenLevel === null) {
    hls.destroy();
    return null;
  }
  reportFatalError = onFatalError;
  return {
    matchesDash: matchesTarget(chosenLevel, dashTarget),
    stop: () => hls.destroy(),
  };
}
