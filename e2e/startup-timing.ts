import { resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { OVERLAY_SELECTOR } from "./player-harness.ts";

const EXTENSION_PATH = resolve(import.meta.dirname, "../dist/chrome-mv3");
const VIDEO_DIR = process.env.VESKI_TIMING_VIDEO_DIR;
const SAMPLE_MS = 20;
const TIMEOUT_MS = 30_000;
const PREFETCH_SETTLE_MS = 12_000;
const COLD_VIDEO = process.env.VESKI_TIMING_VIDEO ?? "aqz-KE-bpKQ";

interface Milestones {
  overlay?: number;
  firstFrame?: number;
  playing?: number;
  height?: number;
  delivery?: string;
}

async function sampleUntilPlaying(page: Page, startedAt: number, videoId: string) {
  const milestones: Milestones = {};
  const deadline = startedAt + TIMEOUT_MS;
  while (Date.now() < deadline && milestones.playing === undefined) {
    const elapsed = Date.now() - startedAt;
    if (milestones.overlay === undefined && (await page.locator(OVERLAY_SELECTOR).count()) > 0) {
      milestones.overlay = elapsed;
    }
    const frame = page
      .frames()
      .find((candidate) => candidate.url().includes(`/player.html?v=${videoId}`));
    const state = await frame
      ?.evaluate(() => {
        const video = document.querySelector("video");
        return video === null
          ? null
          : {
              ready: video.readyState,
              time: video.currentTime,
              height: video.videoHeight,
              delivery: document.querySelector("audio")?.currentSrc ? "dash" : "hls",
            };
      })
      .catch(() => null);
    if (state !== null && state !== undefined) {
      if (milestones.firstFrame === undefined && state.ready >= 2) milestones.firstFrame = elapsed;
      if (state.time > 0.2) {
        milestones.playing = elapsed;
        milestones.height = state.height;
        milestones.delivery = state.delivery;
      }
    }
    await page.waitForTimeout(SAMPLE_MS);
  }
  return milestones;
}

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  viewport: { width: 1280, height: 800 },
  ...(VIDEO_DIR === undefined ? {} : { recordVideo: { dir: VIDEO_DIR } }),
  args: [
    `--disable-extensions-except=${EXTENSION_PATH}`,
    `--load-extension=${EXTENSION_PATH}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
try {
  await context.addCookies([{ name: "SOCS", value: "CAI", domain: ".youtube.com", path: "/" }]);
  const page = await context.newPage();
  const coldStart = Date.now();
  await page.goto(`https://www.youtube.com/watch?v=${COLD_VIDEO}`, { waitUntil: "commit" });
  console.log("direct load", await sampleUntilPlaying(page, coldStart, COLD_VIDEO));

  await page.waitForTimeout(PREFETCH_SETTLE_MS);
  const recommendation = page.locator('#secondary a[href*="/watch?v="] >> visible=true').first();
  const href = (await recommendation.getAttribute("href")) ?? "";
  const nextVideoId = new URL(href, "https://www.youtube.com").searchParams.get("v") ?? "";
  const clickStart = Date.now();
  await recommendation.click();
  console.log("recommendation click", await sampleUntilPlaying(page, clickStart, nextVideoId));
} finally {
  await context.close();
}
