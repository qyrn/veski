const PLASMA_EVENT = "org.kde.pbi.event";
const PLASMA_MEDIA_ACTION = "mpris";

export type PlaybackOrder = "play" | "pause";

export const isPlaybackOrder = (value: unknown): value is PlaybackOrder =>
  value === "play" || value === "pause";

export function readPlasmaPlaybackOrder(detail: unknown): PlaybackOrder | null {
  if (typeof detail !== "object" || detail === null) return null;
  const { action, mprisCallbackName } = detail as Record<string, unknown>;
  return action === PLASMA_MEDIA_ACTION && isPlaybackOrder(mprisCallbackName)
    ? mprisCallbackName
    : null;
}

export function interceptPlasmaMediaKeys(takeOver: (order: PlaybackOrder) => boolean): void {
  window.addEventListener(
    PLASMA_EVENT,
    (event) => {
      const order = readPlasmaPlaybackOrder(event instanceof CustomEvent ? event.detail : null);
      if (order !== null && takeOver(order)) event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
