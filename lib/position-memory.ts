const STORAGE_KEY = "veski:positions";
const MAX_REMEMBERED_VIDEOS = 200;
const MIN_REMEMBERED_SECONDS = 5;
const FORGET_NEAR_END_SECONDS = 15;
const SAVE_INTERVAL_MS = 5000;

type PositionStorage = Pick<Storage, "getItem" | "setItem">;

interface SavedPosition {
  time: number;
  savedAt: number;
}

function isSavedPosition(value: unknown): value is SavedPosition {
  if (typeof value !== "object" || value === null) return false;
  const { time, savedAt } = value as Record<string, unknown>;
  return typeof time === "number" && Number.isFinite(time) && typeof savedAt === "number";
}

function readAll(storage: PositionStorage): Map<string, SavedPosition> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return new Map();
    return new Map(
      Object.entries(parsed).filter((entry): entry is [string, SavedPosition] =>
        isSavedPosition(entry[1]),
      ),
    );
  } catch {
    return new Map();
  }
}

function writeAll(storage: PositionStorage, positions: Map<string, SavedPosition>): void {
  const newestFirst = [...positions].sort((left, right) => right[1].savedAt - left[1].savedAt);
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify(Object.fromEntries(newestFirst.slice(0, MAX_REMEMBERED_VIDEOS))),
  );
}

export function readSavedPosition(storage: PositionStorage, videoId: string): number | null {
  return readAll(storage).get(videoId)?.time ?? null;
}

export function savePosition(
  storage: PositionStorage,
  videoId: string,
  time: number,
  duration: number,
  now: number,
): void {
  if (!Number.isFinite(duration) || duration <= 0) return;
  const positions = readAll(storage);
  const worthKeeping = time >= MIN_REMEMBERED_SECONDS && time < duration - FORGET_NEAR_END_SECONDS;
  if (worthKeeping) positions.set(videoId, { time, savedAt: now });
  else positions.delete(videoId);
  writeAll(storage, positions);
}

export function keepPositionSaved(
  videoId: string,
  video: HTMLVideoElement,
  clock: () => HTMLMediaElement,
): void {
  const save = (): void =>
    savePosition(localStorage, videoId, clock().currentTime, video.duration, Date.now());
  for (const eventName of ["pause", "seeked", "ended"]) video.addEventListener(eventName, save);
  window.addEventListener("pagehide", save);
  window.setInterval(() => {
    if (!clock().paused) save();
  }, SAVE_INTERVAL_MS);
}
