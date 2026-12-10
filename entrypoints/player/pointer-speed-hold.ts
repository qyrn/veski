import type { PlayerShortcut } from "../../lib/player-shortcuts.ts";
import { createPressAndHold } from "../../lib/press-and-hold.ts";

export function bindPointerSpeedHold(
  video: HTMLVideoElement,
  runShortcut: (shortcut: PlayerShortcut) => void,
): void {
  let swallowNextClick = false;
  const hold = createPressAndHold({
    onTap: () => undefined,
    onHoldStart: () => runShortcut({ action: "speed-hold-start" }),
    onHoldEnd: () => {
      swallowNextClick = true;
      runShortcut({ action: "speed-hold-end" });
    },
  });
  video.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    swallowNextClick = false;
    video.setPointerCapture(event.pointerId);
    hold.press();
  });
  video.addEventListener("pointerup", hold.release);
  video.addEventListener("pointercancel", hold.cancel);
  video.addEventListener(
    "click",
    (event) => {
      if (!swallowNextClick) return;
      swallowNextClick = false;
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
