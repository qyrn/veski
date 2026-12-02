import type { Frame, Page } from "playwright";

export const OVERLAY_SELECTOR = 'iframe[src*="/player.html"]';

const WAIT_TIMEOUT_MS = 30_000;
const POLL_MS = 500;

export interface OverlayState {
  videoId: string | null;
  videoHeight: number;
  currentTime: number;
  audioDrift: number;
  delivery: "hls" | "dash";
  paused: boolean;
  playbackRates: [number, number];
  live: boolean;
  youtubeMuted: boolean;
  overlayCount: number;
}

export function expectThat(condition: boolean, description: string): void {
  if (!condition) throw new Error(`check failed: ${description}`);
  console.log(`ok - ${description}`);
}

export function playerFrame(page: Page): Frame {
  const frame = page.frames().find((candidate) => candidate.url().includes("/player.html"));
  if (frame === undefined) throw new Error("player frame missing");
  return frame;
}

export async function readOverlayState(page: Page): Promise<OverlayState> {
  const player = await playerFrame(page).evaluate(() => {
    const video = document.querySelector("video");
    const audio = document.querySelector("audio");
    if (video === null || audio === null) throw new Error("player elements missing");
    return {
      videoId: new URLSearchParams(location.search).get("v"),
      videoHeight: video.videoHeight,
      currentTime: video.currentTime,
      audioDrift: audio.currentSrc === "" ? 0 : audio.currentTime - video.currentTime,
      delivery: audio.currentSrc === "" ? ("hls" as const) : ("dash" as const),
      paused: video.paused,
      playbackRates: [video.playbackRate, audio.playbackRate] as [number, number],
      live: document.getElementById("player")?.classList.contains("is-live") ?? false,
    };
  });
  const youtube = await page.evaluate((selector) => {
    const youtubeVideo = document.querySelector<HTMLVideoElement>("#movie_player video");
    return {
      youtubeMuted: youtubeVideo?.muted ?? true,
      overlayCount: document.querySelectorAll(selector).length,
    };
  }, OVERLAY_SELECTOR);
  return { ...player, ...youtube };
}

export async function waitUntil(
  page: Page,
  condition: () => Promise<boolean>,
  description: string,
  timeoutMs = WAIT_TIMEOUT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await condition().catch(() => false)) return;
    await page.waitForTimeout(POLL_MS);
  }
  throw new Error(`timed out waiting for ${description}`);
}

export async function waitForPlayback(page: Page, videoId: string): Promise<OverlayState> {
  await waitUntil(
    page,
    async () => {
      const state = await readOverlayState(page);
      return state.videoId === videoId && state.videoHeight > 0 && state.currentTime > 2;
    },
    `${videoId} to play in the overlay`,
  );
  return readOverlayState(page);
}

export async function openVideo(page: Page, videoId: string): Promise<void> {
  await page.goto(`https://www.youtube.com/watch?v=${videoId}`);
  await page.waitForSelector(OVERLAY_SELECTOR, { state: "attached" });
}

export async function pickSetting(page: Page, rowLabel: RegExp, choice: RegExp): Promise<void> {
  const frame = playerFrame(page);
  await frame.locator("#settings-button").dispatchEvent("click");
  await frame.locator(".menu-row", { hasText: rowLabel }).first().dispatchEvent("click");
  await frame.locator(".menu-row", { hasText: choice }).first().dispatchEvent("click");
}

export async function pressKey(page: Page, key: string, settleMs = 600): Promise<void> {
  await page.locator("body").press(key);
  await page.waitForTimeout(settleMs);
}
