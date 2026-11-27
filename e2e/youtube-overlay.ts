import { resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { SERVER_ORIGIN } from "../lib/server-address.ts";
import {
  expectThat,
  OVERLAY_SELECTOR,
  type OverlayState,
  openVideo,
  pickSetting,
  playerFrame,
  pressKey,
  readOverlayState,
  waitForPlayback,
  waitUntil,
} from "./player-harness.ts";

const EXTENSION_PATH = resolve(import.meta.dirname, "../dist/chrome-mv3");
const BIG_BUCK_BUNNY = "aqz-KE-bpKQ";
const VIDEO_WITH_FRENCH_SUBTITLES = "q6fgVVmdpgY";
const LIVE_STREAM = "rFZHOHl-L8A";
const PRIVATE_VIDEO = "wZZ7oFKsKzY";
const MAX_AUDIO_DRIFT_SECONDS = 0.15;

function expectHealthyPlayback(state: OverlayState, videoId: string): void {
  expectThat(state.videoId === videoId, `overlay plays ${videoId}`);
  expectThat(state.overlayCount === 1, "exactly one overlay on the page");
  expectThat(state.videoHeight >= 720, `stream is HD (${state.videoHeight}p)`);
  expectThat(!state.paused, "overlay video is playing");
  expectThat(state.youtubeMuted, "YouTube's own player stays muted underneath");
  expectThat(
    Math.abs(state.audioDrift) < MAX_AUDIO_DRIFT_SECONDS,
    `audio within ${MAX_AUDIO_DRIFT_SECONDS}s of video (${state.audioDrift.toFixed(3)}s)`,
  );
}

async function checkKeyboard(page: Page): Promise<void> {
  const start = await readOverlayState(page);
  await pressKey(page, "l");
  await pressKey(page, "l");
  const afterL = await readOverlayState(page);
  expectThat(afterL.currentTime - start.currentTime >= 19, "the l key seeks 10s forward");
  await pressKey(page, "j");
  const afterJ = await readOverlayState(page);
  expectThat(afterL.currentTime - afterJ.currentTime >= 8, "the j key seeks 10s back");
  await pressKey(page, "ArrowLeft");
  const afterLeft = await readOverlayState(page);
  expectThat(afterJ.currentTime - afterLeft.currentTime >= 3, "the left arrow seeks 5s back");
  await pressKey(page, "k");
  expectThat((await readOverlayState(page)).paused, "the k key pauses");
  await pressKey(page, "k");
  expectThat(!(await readOverlayState(page)).paused, "the k key resumes");
  await pressKey(page, "m", 200);
  const muted = await playerFrame(page).evaluate(() => document.querySelector("video")?.muted);
  expectThat(muted === true, "the m key mutes");
  await pressKey(page, "m", 200);
}

async function checkSponsorBlockSkip(page: Page): Promise<void> {
  const start = await readOverlayState(page);
  const skip = { from: start.currentTime + 1.5, to: start.currentTime + 40 };
  await page.evaluate(({ from, to }) => {
    const youtubeVideo = document.querySelector<HTMLVideoElement>("#movie_player video");
    if (youtubeVideo === null) throw new Error("YouTube video missing");
    let fakeTime = from;
    Object.defineProperty(youtubeVideo, "currentTime", {
      configurable: true,
      get: () => fakeTime,
    });
    youtubeVideo.dispatchEvent(new Event("timeupdate"));
    fakeTime = to;
    youtubeVideo.dispatchEvent(new Event("seeking"));
    Reflect.deleteProperty(youtubeVideo, "currentTime");
  }, skip);
  const beforeSkip = await readOverlayState(page);
  expectThat(beforeSkip.currentTime < skip.from, "Veski waits for the start of the skipped part");
  await waitUntil(
    page,
    async () => (await readOverlayState(page)).currentTime >= skip.to,
    "Veski to follow the SponsorBlock skip",
  );
  const afterSkip = await readOverlayState(page);
  expectThat(
    afterSkip.currentTime >= skip.to && !afterSkip.paused,
    "a SponsorBlock skip on YouTube's video is replayed in Veski",
  );
}

async function checkSponsorBlockBar(page: Page): Promise<void> {
  await page.evaluate(() => {
    const previewBar = document.createElement("ul");
    previewBar.id = "previewbar";
    const segment = document.createElement("li");
    segment.className = "previewbar";
    Object.assign(segment.style, {
      left: "20%",
      right: "70%",
      backgroundColor: "rgb(0, 212, 0)",
      opacity: "0.7",
    });
    previewBar.append(segment);
    document.querySelector("#movie_player")?.append(previewBar);
  });
  await waitUntil(
    page,
    async () => (await playerFrame(page).locator(".progress-sponsorblock-segment").count()) === 1,
    "the SponsorBlock segment to show on Veski's bar",
  );
  const shown = await playerFrame(page).evaluate(() => {
    const mark = document.querySelector<HTMLElement>(".progress-sponsorblock-segment");
    return mark === null ? null : { left: mark.style.left, width: mark.style.width };
  });
  expectThat(
    shown?.left === "20%" && shown.width.startsWith("10"),
    `SponsorBlock's bar is copied on Veski's bar (${JSON.stringify(shown)})`,
  );
  await page.evaluate(() => document.getElementById("previewbar")?.remove());
}

async function checkFarSeek(page: Page): Promise<void> {
  await playerFrame(page).evaluate(() => {
    const bar = document.getElementById("progress");
    if (bar === null) throw new Error("progress bar missing");
    const bounds = bar.getBoundingClientRect();
    const pointer = { clientX: bounds.left + bounds.width * 0.9, clientY: bounds.top + 8 };
    for (const type of ["pointerdown", "pointerup"]) {
      bar.dispatchEvent(new PointerEvent(type, { ...pointer, button: 0, pointerId: 1 }));
    }
  });
  const duration = await playerFrame(page).evaluate(
    () => document.querySelector("video")?.duration ?? 0,
  );
  await waitUntil(
    page,
    async () => {
      const state = await readOverlayState(page);
      return state.currentTime > duration * 0.88 && !state.paused;
    },
    "playback to resume after a seek to 90%",
  );
  await page.waitForTimeout(2000);
  const state = await readOverlayState(page);
  expectThat(state.currentTime > duration * 0.89, "the seek bar jumps to 90% and keeps playing");
  expectThat(
    Math.abs(state.audioDrift) < MAX_AUDIO_DRIFT_SECONDS,
    `audio still in sync after the far seek (${state.audioDrift.toFixed(3)}s)`,
  );
}

async function checkQualityAndSpeed(page: Page): Promise<void> {
  const before = await readOverlayState(page);
  await pickSetting(page, /^Qualité/, /^720p60/);
  await waitUntil(
    page,
    async () => (await readOverlayState(page)).videoHeight === 720,
    "the 720p stream",
  );
  const at720 = await readOverlayState(page);
  expectThat(at720.currentTime >= before.currentTime, "quality change keeps the position");
  await pickSetting(page, /^Qualité/, /^Auto/);
  await waitUntil(
    page,
    async () => (await readOverlayState(page)).videoHeight === before.videoHeight,
    "the automatic quality",
  );
  expectThat(true, `Auto goes back to ${before.videoHeight}p`);
  await pickSetting(page, /^Vitesse/, /^1,5$/);
  const rates = (await readOverlayState(page)).playbackRates;
  expectThat(rates[0] === 1.5 && rates[1] === 1.5, "speed 1.5 applies to image and sound");
  await pickSetting(page, /^Vitesse/, /^Normale$/);
}

async function checkTheaterMode(page: Page): Promise<void> {
  let playerLoads = 0;
  const countLoads = (frame: { url(): string }): void => {
    if (frame.url().includes("/player.html")) playerLoads += 1;
  };
  page.on("framenavigated", countLoads);
  await pressKey(page, "t", 1500);
  const geometry = await page.evaluate((selector) => {
    const frame = document.querySelector(selector)?.getBoundingClientRect();
    const player = document.getElementById("movie_player")?.getBoundingClientRect();
    return { frameWidth: frame?.width, playerWidth: player?.width };
  }, OVERLAY_SELECTOR);
  expectThat(playerLoads === 0, "theater mode keeps the player loaded");
  expectThat(
    geometry.frameWidth === geometry.playerWidth,
    `overlay follows the theater player (${geometry.frameWidth}px)`,
  );
  await pressKey(page, "t", 1500);
  page.off("framenavigated", countLoads);
}

async function checkNextVideo(page: Page): Promise<void> {
  const nextVideoLink = page.locator("#secondary a[href^='/watch?v=']").first();
  const href = (await nextVideoLink.getAttribute("href")) ?? "";
  const nextVideoId = new URL(href, "https://www.youtube.com").searchParams.get("v") ?? "";
  await nextVideoLink.click();
  expectHealthyPlayback(await waitForPlayback(page, nextVideoId), nextVideoId);
}

async function checkSubtitles(page: Page): Promise<void> {
  await openVideo(page, VIDEO_WITH_FRENCH_SUBTITLES);
  await waitForPlayback(page, VIDEO_WITH_FRENCH_SUBTITLES);
  const frame = playerFrame(page);
  expectThat(await frame.locator("#cc-button").isVisible(), "the CC button shows up");
  await pickSetting(page, /^Sous-titres/, /^Français$/);
  await waitUntil(
    page,
    () =>
      frame.evaluate(() =>
        Array.from(document.querySelector("video")?.textTracks ?? []).some(
          (track) => track.mode === "showing" && (track.cues?.length ?? 0) > 0,
        ),
      ),
    "French subtitles to load",
  );
  expectThat(true, "French subtitles load and show");
  await pressKey(page, "c", 300);
  const anyShowing = await frame.evaluate(() =>
    Array.from(document.querySelector("video")?.textTracks ?? []).some(
      (track) => track.mode === "showing",
    ),
  );
  expectThat(!anyShowing, "the c key turns subtitles off");
}

async function checkLiveStream(page: Page): Promise<void> {
  await openVideo(page, LIVE_STREAM);
  await waitUntil(
    page,
    async () => {
      const state = await readOverlayState(page);
      return state.live && state.videoHeight > 0 && !state.paused;
    },
    "the live stream to play",
  );
  const state = await readOverlayState(page);
  expectThat(state.live, `live stream plays (${state.videoHeight}p)`);
  const seekBarHidden = await playerFrame(page).evaluate(
    () => getComputedStyle(document.getElementById("progress") ?? document.body).display === "none",
  );
  expectThat(seekBarHidden, "the seek bar gives way to the live badge");
}

async function checkFallback(page: Page): Promise<void> {
  await page.goto(`https://www.youtube.com/watch?v=${PRIVATE_VIDEO}`);
  await waitUntil(
    page,
    async () => (await page.locator("[data-veski-toast]").count()) === 1,
    "the fallback toast",
  );
  expectThat(true, "a toast explains why YouTube takes over");
  await page.waitForTimeout(3000);
  expectThat(
    (await page.locator(OVERLAY_SELECTOR).count()) === 0,
    "an unplayable video is handed back to YouTube",
  );
}

const health = await fetch(`${SERVER_ORIGIN}/`).catch(() => null);
if (health === null) {
  console.error(`veski server unreachable at ${SERVER_ORIGIN}, start it with pnpm server`);
  process.exit(1);
}

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  viewport: { width: 1280, height: 800 },
  args: [
    `--disable-extensions-except=${EXTENSION_PATH}`,
    `--load-extension=${EXTENSION_PATH}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
try {
  await context.addCookies([{ name: "SOCS", value: "CAI", domain: ".youtube.com", path: "/" }]);
  const page = await context.newPage();
  await openVideo(page, BIG_BUCK_BUNNY);
  expectHealthyPlayback(await waitForPlayback(page, BIG_BUCK_BUNNY), BIG_BUCK_BUNNY);
  await checkKeyboard(page);
  await checkSponsorBlockSkip(page);
  await checkSponsorBlockBar(page);
  await checkQualityAndSpeed(page);
  await checkFarSeek(page);
  await checkTheaterMode(page);
  await checkNextVideo(page);
  await checkSubtitles(page);
  await checkLiveStream(page);
  await checkFallback(page);
} finally {
  await context.close();
}
