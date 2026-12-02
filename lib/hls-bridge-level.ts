export interface PictureSize {
  width: number;
  height: number;
  frameRate: number;
}

const FRAME_RATE_TOLERANCE = 1;

const pixelsOf = (size: PictureSize): number => size.width * size.height;

function fitsWithin(candidate: PictureSize, ceiling: PictureSize): boolean {
  return (
    pixelsOf(candidate) <= pixelsOf(ceiling) &&
    candidate.frameRate <= ceiling.frameRate + FRAME_RATE_TOLERANCE
  );
}

export function pickBridgeLevel(levels: readonly PictureSize[], ceiling: PictureSize): number {
  let bestIndex = -1;
  levels.forEach((level, index) => {
    if (!fitsWithin(level, ceiling)) return;
    const best = levels[bestIndex];
    if (
      best === undefined ||
      pixelsOf(level) > pixelsOf(best) ||
      (pixelsOf(level) === pixelsOf(best) && level.frameRate > best.frameRate)
    ) {
      bestIndex = index;
    }
  });
  return bestIndex;
}

export function matchesTarget(level: PictureSize, target: PictureSize): boolean {
  return (
    pixelsOf(level) >= pixelsOf(target) &&
    level.frameRate >= target.frameRate - FRAME_RATE_TOLERANCE
  );
}
