const BOT_CHECK_WINDOW_MS = 30 * 60 * 1000;

let windowEndsAtMs = 0;

export function noteBotCheck(): void {
  windowEndsAtMs = Date.now() + BOT_CHECK_WINDOW_MS;
}

export function botCheckIsRecent(): boolean {
  return Date.now() < windowEndsAtMs;
}
