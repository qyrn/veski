const STORAGE_KEY = "veski:volume";

interface SavedVolume {
  volume: number;
  muted: boolean;
}

function readSavedVolume(): SavedVolume | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const volume = "volume" in parsed ? parsed.volume : undefined;
    const muted = "muted" in parsed ? parsed.muted : undefined;
    if (typeof volume !== "number" || volume < 0 || volume > 1) return null;
    return { volume, muted: muted === true };
  } catch {
    return null;
  }
}

export function rememberVolume(video: HTMLVideoElement): void {
  const saved = readSavedVolume();
  if (saved !== null) {
    video.volume = saved.volume;
    video.muted = saved.muted;
  }
  video.addEventListener("volumechange", () => {
    const current: SavedVolume = { volume: video.volume, muted: video.muted };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  });
}
