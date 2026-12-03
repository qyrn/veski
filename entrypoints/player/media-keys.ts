import type { PlayerShortcut } from "../../lib/player-shortcuts.ts";

const MEDIA_KEY_SEEK_SECONDS = 10;

export function bindMediaKeys(
  video: HTMLVideoElement,
  runShortcut: (shortcut: PlayerShortcut) => void,
): void {
  const session = navigator.mediaSession;
  session.setActionHandler("play", () => {
    if (video.paused) runShortcut({ action: "toggle-play" });
  });
  session.setActionHandler("pause", () => {
    if (!video.paused) runShortcut({ action: "toggle-play" });
  });
  session.setActionHandler("nexttrack", () => runShortcut({ action: "next-video" }));
  session.setActionHandler("previoustrack", () => runShortcut({ action: "previous-video" }));
  session.setActionHandler("seekbackward", (details) =>
    runShortcut({ action: "seek-by", seconds: -(details.seekOffset ?? MEDIA_KEY_SEEK_SECONDS) }),
  );
  session.setActionHandler("seekforward", (details) =>
    runShortcut({ action: "seek-by", seconds: details.seekOffset ?? MEDIA_KEY_SEEK_SECONDS }),
  );
  session.setActionHandler("seekto", (details) => {
    if (details.seekTime !== undefined) video.currentTime = details.seekTime;
  });
}
