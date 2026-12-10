export const HOLD_DELAY_MS = 500;

export interface PressAndHoldHandlers {
  onTap(): void;
  onHoldStart(): void;
  onHoldEnd(): void;
}

export interface PressAndHold {
  press(): void;
  release(): void;
  cancel(): void;
}

export function createPressAndHold(handlers: PressAndHoldHandlers): PressAndHold {
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let pressed = false;

  const finish = (tapAllowed: boolean): void => {
    if (!pressed) return;
    pressed = false;
    if (holdTimer === null) {
      handlers.onHoldEnd();
      return;
    }
    clearTimeout(holdTimer);
    holdTimer = null;
    if (tapAllowed) handlers.onTap();
  };

  return {
    press() {
      if (pressed) return;
      pressed = true;
      holdTimer = setTimeout(() => {
        holdTimer = null;
        handlers.onHoldStart();
      }, HOLD_DELAY_MS);
    },
    release: () => finish(true),
    cancel: () => finish(false),
  };
}
