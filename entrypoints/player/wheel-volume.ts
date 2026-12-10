import type { PlayerShortcut } from "../../lib/player-shortcuts.ts";

const PIXELS_PER_VOLUME_STEP = 50;
const PIXELS_PER_LINE = 16;

function wheelPixels(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * PIXELS_PER_LINE;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * window.innerHeight;
  return event.deltaY;
}

export function bindWheelVolume(
  player: HTMLElement,
  menu: HTMLElement,
  runShortcut: (shortcut: PlayerShortcut) => void,
): void {
  let pendingPixels = 0;
  player.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.deltaY === 0) return;
      if (event.target instanceof Node && menu.contains(event.target)) return;
      event.preventDefault();
      const pixels = wheelPixels(event);
      if (Math.sign(pixels) !== Math.sign(pendingPixels)) pendingPixels = 0;
      pendingPixels += pixels;
      while (Math.abs(pendingPixels) >= PIXELS_PER_VOLUME_STEP) {
        const louder = pendingPixels < 0;
        runShortcut({ action: "volume-step", direction: louder ? 1 : -1 });
        pendingPixels += louder ? PIXELS_PER_VOLUME_STEP : -PIXELS_PER_VOLUME_STEP;
      }
    },
    { passive: false },
  );
}
