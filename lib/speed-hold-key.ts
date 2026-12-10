import { isSpeedHoldKey, type PlayerShortcut } from "./player-shortcuts.ts";
import { createPressAndHold } from "./press-and-hold.ts";

export function listenToSpeedHoldKey(
  accepts: (event: KeyboardEvent) => boolean,
  run: (shortcut: PlayerShortcut) => void,
): void {
  const hold = createPressAndHold({
    onTap: () => run({ action: "toggle-play" }),
    onHoldStart: () => run({ action: "speed-hold-start" }),
    onHoldEnd: () => run({ action: "speed-hold-end" }),
  });
  const take = (event: KeyboardEvent, action: () => void): void => {
    if (!accepts(event)) return;
    action();
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener(
    "keydown",
    (event) => {
      if (isSpeedHoldKey(event)) take(event, hold.press);
    },
    { capture: true },
  );
  window.addEventListener(
    "keyup",
    (event) => {
      if (event.key === " ") take(event, hold.release);
    },
    { capture: true },
  );
  window.addEventListener("blur", hold.cancel);
}
