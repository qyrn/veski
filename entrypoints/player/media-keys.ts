import type { PlaybackOrder } from "../../lib/plasma-media-keys.ts";
import type { PlayerShortcut } from "../../lib/player-shortcuts.ts";
import type { SyncedPlayback } from "../../lib/synced-playback.ts";

const MEDIA_KEY_SEEK_SECONDS = 10;

export function bindMediaKeys(
  currentPlayback: () => SyncedPlayback,
  runShortcut: (shortcut: PlayerShortcut) => void,
): Record<PlaybackOrder, () => void> {
  const session = navigator.mediaSession;
  const tabIsHidden = (): boolean => document.visibilityState === "hidden";

  const seekBy = (seconds: number): void => {
    if (tabIsHidden()) currentPlayback().leadingElement().currentTime += seconds;
    else runShortcut({ action: "seek-by", seconds });
  };

  const play = (): void => {
    const playback = currentPlayback();
    if (!playback.leadingElement().paused) return;
    if (tabIsHidden()) playback.playInHiddenTab();
    else runShortcut({ action: "toggle-play" });
  };
  const pause = (): void => {
    const playback = currentPlayback();
    if (playback.leadingElement().paused) return;
    if (tabIsHidden()) playback.pauseInHiddenTab();
    else runShortcut({ action: "toggle-play" });
  };

  session.setActionHandler("play", play);
  session.setActionHandler("pause", pause);
  session.setActionHandler("nexttrack", () => runShortcut({ action: "next-video" }));
  session.setActionHandler("previoustrack", () => runShortcut({ action: "previous-video" }));
  session.setActionHandler("seekbackward", (details) =>
    seekBy(-(details.seekOffset ?? MEDIA_KEY_SEEK_SECONDS)),
  );
  session.setActionHandler("seekforward", (details) =>
    seekBy(details.seekOffset ?? MEDIA_KEY_SEEK_SECONDS),
  );
  session.setActionHandler("seekto", (details) => {
    if (details.seekTime !== undefined) {
      currentPlayback().leadingElement().currentTime = details.seekTime;
    }
  });

  return { play, pause };
}
