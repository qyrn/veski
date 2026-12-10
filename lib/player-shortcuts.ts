export type Direction = 1 | -1;

export type PlayerShortcut =
  | { action: "toggle-play" }
  | { action: "speed-hold-start" }
  | { action: "speed-hold-end" }
  | { action: "seek-by"; seconds: number }
  | { action: "seek-to-fraction"; fraction: number }
  | { action: "seek-to-end" }
  | { action: "frame-step"; direction: Direction }
  | { action: "speed-step"; direction: Direction }
  | { action: "volume-step"; direction: Direction }
  | { action: "toggle-mute" }
  | { action: "chapter-step"; direction: Direction }
  | { action: "toggle-subtitles" }
  | { action: "caption-size-step"; direction: Direction }
  | { action: "cycle-caption-text-opacity" }
  | { action: "cycle-caption-background-opacity" }
  | { action: "toggle-fullscreen" }
  | { action: "toggle-theater" }
  | { action: "next-video" }
  | { action: "previous-video" }
  | { action: "focus-search" };

export type PlayerShortcutAction = PlayerShortcut["action"];

export interface PressedKey {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

const SHORT_SEEK_SECONDS = 5;
const LONG_SEEK_SECONDS = 10;
const DIGIT_CODE = /^(?:Digit|Numpad)([0-9])$/;

const PAGE_ACTIONS: ReadonlySet<PlayerShortcutAction> = new Set([
  "toggle-theater",
  "next-video",
  "previous-video",
  "focus-search",
]);

const DIRECTED_ACTIONS: ReadonlySet<PlayerShortcutAction> = new Set([
  "frame-step",
  "speed-step",
  "volume-step",
  "chapter-step",
  "caption-size-step",
]);

const PLAYER_SHORTCUT_ACTIONS: readonly PlayerShortcutAction[] = [
  "toggle-play",
  "speed-hold-start",
  "speed-hold-end",
  "seek-by",
  "seek-to-fraction",
  "seek-to-end",
  "frame-step",
  "speed-step",
  "volume-step",
  "toggle-mute",
  "chapter-step",
  "toggle-subtitles",
  "caption-size-step",
  "cycle-caption-text-opacity",
  "cycle-caption-background-opacity",
  "toggle-fullscreen",
  "toggle-theater",
  "next-video",
  "previous-video",
  "focus-search",
];

function chapterShortcut(key: string): PlayerShortcut | null {
  if (key === "ArrowLeft") return { action: "chapter-step", direction: -1 };
  if (key === "ArrowRight") return { action: "chapter-step", direction: 1 };
  return null;
}

function characterShortcut(key: string): PlayerShortcut | null {
  switch (key) {
    case "N":
      return { action: "next-video" };
    case "P":
      return { action: "previous-video" };
    case "<":
      return { action: "speed-step", direction: -1 };
    case ">":
      return { action: "speed-step", direction: 1 };
    case ",":
      return { action: "frame-step", direction: -1 };
    case ".":
      return { action: "frame-step", direction: 1 };
    case "+":
      return { action: "caption-size-step", direction: 1 };
    case "-":
      return { action: "caption-size-step", direction: -1 };
    case "/":
      return { action: "focus-search" };
  }
  switch (key.toLowerCase()) {
    case "k":
      return { action: "toggle-play" };
    case "j":
      return { action: "seek-by", seconds: -LONG_SEEK_SECONDS };
    case "l":
      return { action: "seek-by", seconds: LONG_SEEK_SECONDS };
    case "m":
      return { action: "toggle-mute" };
    case "c":
      return { action: "toggle-subtitles" };
    case "o":
      return { action: "cycle-caption-text-opacity" };
    case "w":
      return { action: "cycle-caption-background-opacity" };
    case "f":
      return { action: "toggle-fullscreen" };
    case "t":
      return { action: "toggle-theater" };
  }
  return null;
}

function namedKeyShortcut(key: string): PlayerShortcut | null {
  switch (key) {
    case "ArrowLeft":
      return { action: "seek-by", seconds: -SHORT_SEEK_SECONDS };
    case "ArrowRight":
      return { action: "seek-by", seconds: SHORT_SEEK_SECONDS };
    case "ArrowUp":
      return { action: "volume-step", direction: 1 };
    case "ArrowDown":
      return { action: "volume-step", direction: -1 };
    case "Home":
      return { action: "seek-to-fraction", fraction: 0 };
    case "End":
      return { action: "seek-to-end" };
  }
  return null;
}

export function isSpeedHoldKey(pressed: PressedKey): boolean {
  return (
    pressed.key === " " &&
    !pressed.shiftKey &&
    !pressed.ctrlKey &&
    !pressed.altKey &&
    !pressed.metaKey
  );
}

export function shortcutForKey(pressed: PressedKey): PlayerShortcut | null {
  if (pressed.altKey || pressed.metaKey) return null;
  if (pressed.ctrlKey) return chapterShortcut(pressed.key);
  const digit = DIGIT_CODE.exec(pressed.code)?.[1];
  if (digit !== undefined && pressed.key.length === 1 && !/^[a-z]$/i.test(pressed.key)) {
    return { action: "seek-to-fraction", fraction: Number(digit) / 10 };
  }
  return namedKeyShortcut(pressed.key) ?? characterShortcut(pressed.key);
}

export function isPageShortcut(shortcut: PlayerShortcut): boolean {
  return PAGE_ACTIONS.has(shortcut.action);
}

export function isPlayerShortcut(data: unknown): data is PlayerShortcut {
  if (typeof data !== "object" || data === null || !("action" in data)) return false;
  const action = data.action;
  const knownAction = PLAYER_SHORTCUT_ACTIONS.find((known) => known === action);
  if (knownAction === undefined) return false;
  if (action === "seek-by") return "seconds" in data && Number.isFinite(data.seconds);
  if (action === "seek-to-fraction") {
    const fraction = "fraction" in data ? data.fraction : undefined;
    return typeof fraction === "number" && fraction >= 0 && fraction < 1;
  }
  if (DIRECTED_ACTIONS.has(knownAction)) {
    const direction = "direction" in data ? data.direction : undefined;
    return direction === 1 || direction === -1;
  }
  return true;
}
