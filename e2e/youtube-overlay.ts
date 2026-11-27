import { resolve } from "node:path";
import { type BrowserContext, chromium, type Page } from "playwright";
import { SERVER_ORIGIN } from "../lib/server-address.ts";

const EXTENSION_PATH = resolve(import.meta.dirname, "../dist/chrome-mv3");
const FIRST_VIDEO_URL = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
const SETTLE_MS = 7000;
const MAX_AUDIO_DRIFT_SECONDS = 0.15;

interface OverlayState {
  videoId: string | null;
  videoHeight: number;
  currentTime: number;
  audioDrift: number;
  paused: boolean;
  youtubePaused: boolean;
  overlayCount: number;
}

async function readOverlayState(page: Page): Promise<OverlayState> {
  const playerFrame = page.frames().find((frame) => frame.url().includes("/player.html"));
  if (playerFrame === undefined) throw new Error("player frame missing");
  const player = await playerFrame.evaluate(() => {
    const video = document.querySelector("video");
    const audio = document.querySelector("audio");
    if (video === null || audio === null) throw new Error("player elements missing");
    return {
      videoId: new URLSearchParams(location.search).get("v"),
      videoHeight: video.videoHeight,
      currentTime: video.currentTime,
      audioDrift: audio.currentTime - video.currentTime,
      paused: video.paused,
    };
  });
  const youtubeState = await page.evaluate(() => ({
    youtubePaused: document.querySelector<HTMLVideoElement>("#movie_player video")?.paused ?? true,
    overlayCount: document.querySelectorAll("#movie_player iframe").length,
  }));
  return { ...player, ...youtubeState };
}

function expectThat(condition: boolean, description: string): void {
  if (!condition) throw new Error(`check failed: ${description}`);
  console.log(`ok - ${description}`);
}

async function expectPlayingOverlay(page: Page, videoId: string): Promise<OverlayState> {
  const state = await readOverlayState(page);
  expectThat(state.videoId === videoId, `overlay plays ${videoId}`);
  expectThat(state.overlayCount === 1, "exactly one overlay in the YouTube player");
  expectThat(state.videoHeight >= 720, `stream is HD (${state.videoHeight}p)`);
  expectThat(!state.paused && state.currentTime > 1, "overlay video is playing");
  expectThat(state.youtubePaused, "YouTube's own video stays paused underneath");
  expectThat(
    Math.abs(state.audioDrift) < MAX_AUDIO_DRIFT_SECONDS,
    `audio within ${MAX_AUDIO_DRIFT_SECONDS}s of video (${state.audioDrift.toFixed(3)}s)`,
  );
  return state;
}

async function runChecks(context: BrowserContext): Promise<void> {
  await context.addCookies([{ name: "SOCS", value: "CAI", domain: ".youtube.com", path: "/" }]);
  const page = await context.newPage();
  await page.goto(FIRST_VIDEO_URL);
  await page.waitForSelector("#movie_player iframe", { state: "attached" });
  await page.waitForTimeout(SETTLE_MS);
  const beforeSeek = await expectPlayingOverlay(page, "aqz-KE-bpKQ");

  await page.locator("body").press("l");
  await page.waitForTimeout(500);
  const afterSeek = await readOverlayState(page);
  expectThat(afterSeek.currentTime - beforeSeek.currentTime >= 9, "the l key seeks forward");

  await page.locator("body").press("k");
  await page.waitForTimeout(500);
  expectThat((await readOverlayState(page)).paused, "the k key pauses");
  await page.locator("body").press("k");

  const nextVideoLink = page.locator("#secondary a[href^='/watch?v=']").first();
  const nextVideoId = new URL(
    (await nextVideoLink.getAttribute("href")) ?? "",
    FIRST_VIDEO_URL,
  ).searchParams.get("v");
  await nextVideoLink.click();
  await page.waitForTimeout(SETTLE_MS);
  await expectPlayingOverlay(page, nextVideoId ?? "");
}

const health = await fetch(`${SERVER_ORIGIN}/`).catch(() => null);
if (health === null) {
  console.error(`veski server unreachable at ${SERVER_ORIGIN}, start it with pnpm server`);
  process.exit(1);
}

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  args: [
    `--disable-extensions-except=${EXTENSION_PATH}`,
    `--load-extension=${EXTENSION_PATH}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
try {
  await runChecks(context);
} finally {
  await context.close();
}
