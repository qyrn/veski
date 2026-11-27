import { resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { SERVER_ORIGIN } from "../lib/server-address.ts";
import { isJsonObject } from "../server/json-reading.ts";
import { queryTwitchGql } from "../server/twitch-api.ts";
import {
  expectThat,
  OVERLAY_SELECTOR,
  playerFrame,
  pressKey,
  waitUntil,
} from "./player-harness.ts";

const EXTENSION_PATH = resolve(import.meta.dirname, "../dist/chrome-mv3");
const OFFLINE_CHANNEL = "twitch";

interface TwitchOverlayState {
  channel: string | null;
  videoHeight: number;
  currentTime: number;
  paused: boolean;
  twitchPaused: boolean;
  twitchMuted: boolean;
  overlayCount: number;
  playerWidth: number;
}

async function topLiveChannels(count: number): Promise<string[]> {
  const data = await queryTwitchGql(
    `{ streams(first: ${count}) { edges { node { broadcaster { login } } } } }`,
  );
  const streams = isJsonObject(data.streams) ? data.streams : {};
  const edges = Array.isArray(streams.edges) ? streams.edges : [];
  return edges
    .map((edge: unknown) => JSON.stringify(edge).match(/"login":"([a-z0-9_]+)"/)?.[1])
    .filter((login): login is string => login !== undefined);
}

async function readState(page: Page): Promise<TwitchOverlayState> {
  const player = await playerFrame(page).evaluate(() => {
    const video = document.querySelector("video");
    if (video === null) throw new Error("player video missing");
    return {
      channel: new URLSearchParams(location.search).get("channel"),
      videoHeight: video.videoHeight,
      currentTime: video.currentTime,
      paused: video.paused,
    };
  });
  const twitch = await page.evaluate((selector) => {
    const twitchVideo = document.querySelector<HTMLVideoElement>(
      '[data-a-target="video-player"] video',
    );
    const playerBox = document.querySelector('[data-a-target="video-player"]');
    return {
      twitchPaused: twitchVideo?.paused ?? true,
      twitchMuted: twitchVideo?.muted ?? true,
      overlayCount: document.querySelectorAll(selector).length,
      playerWidth: Math.round(playerBox?.getBoundingClientRect().width ?? 0),
    };
  }, OVERLAY_SELECTOR);
  return { ...player, ...twitch };
}

async function waitForLive(page: Page, channel: string): Promise<TwitchOverlayState> {
  let firstTime: number | null = null;
  await waitUntil(
    page,
    async () => {
      const state = await readState(page);
      if (state.channel !== channel || state.videoHeight === 0) return false;
      firstTime ??= state.currentTime;
      return state.currentTime > firstTime + 2;
    },
    `${channel} to play live in the overlay`,
  );
  return readState(page);
}

async function checkLivePlayback(page: Page, channel: string): Promise<void> {
  await page.goto(`https://www.twitch.tv/${channel}`);
  await page.waitForSelector(OVERLAY_SELECTOR, { state: "attached", timeout: 30_000 });
  const state = await waitForLive(page, channel);
  expectThat(state.overlayCount === 1, `one overlay on ${channel}`);
  expectThat(await overlayIsOnTop(page), "the overlay is visible above Twitch's player");
  expectThat(state.videoHeight >= 720, `live plays in HD (${state.videoHeight}p)`);
  expectThat(state.twitchPaused && state.twitchMuted, "Twitch's own player is paused and muted");
  const twitchClass = await playerFrame(page).evaluate(
    () => document.getElementById("player")?.classList.contains("is-twitch") ?? false,
  );
  expectThat(twitchClass, "the player knows it runs on Twitch");
}

async function checkKeys(page: Page): Promise<void> {
  await pressKey(page, "k");
  expectThat((await readState(page)).paused, "k pauses the live");
  await pressKey(page, "k");
  expectThat(!(await readState(page)).paused, "k resumes the live");
}

async function overlayIsOnTop(page: Page): Promise<boolean> {
  return page.evaluate((selector) => {
    const frame = document.querySelector(selector);
    if (frame === null) return false;
    const bounds = frame.getBoundingClientRect();
    return (
      document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2) ===
      frame
    );
  }, OVERLAY_SELECTOR);
}

async function checkTheaterMode(page: Page): Promise<void> {
  const before = (await readState(page)).playerWidth;
  await playerFrame(page).locator("#theater-button").dispatchEvent("click");
  await waitUntil(
    page,
    async () => (await readState(page)).playerWidth > before,
    "the Twitch player to widen in theater mode",
  );
  const state = await readState(page);
  expectThat(state.overlayCount === 1 && !state.paused, "theater mode keeps the live playing");
  expectThat(await overlayIsOnTop(page), "the overlay stays on top in theater mode");
  await playerFrame(page).locator("#theater-button").dispatchEvent("click");
}

async function checkChannelSwitch(page: Page): Promise<void> {
  const sideLink = page.locator('#side-nav a[href^="/"]:not([href*="/videos"])').first();
  const href = (await sideLink.getAttribute("href")) ?? "";
  const nextChannel = href.slice(1).toLowerCase();
  await page.evaluate(() => {
    document.documentElement.dataset.veskiSameDocument = "yes";
  });
  await sideLink.click();
  await waitForLive(page, nextChannel);
  const sameDocument = await page.evaluate(
    () => document.documentElement.dataset.veskiSameDocument === "yes",
  );
  expectThat(sameDocument, `Twitch switched to ${nextChannel} without reloading the page`);
  expectThat((await readState(page)).overlayCount === 1, `one overlay after switching channel`);
}

async function checkOfflineChannel(page: Page): Promise<void> {
  await page.goto(`https://www.twitch.tv/${OFFLINE_CHANNEL}`);
  await page.waitForTimeout(8000);
  const leftovers = await page.evaluate(
    (selector) => ({
      overlays: document.querySelectorAll(selector).length,
      toasts: document.querySelectorAll("[data-veski-toast]").length,
    }),
    OVERLAY_SELECTOR,
  );
  expectThat(
    leftovers.overlays === 0 && leftovers.toasts === 0,
    "an offline channel is left to Twitch quietly",
  );
}

const health = await fetch(`${SERVER_ORIGIN}/`).catch(() => null);
if (health === null) {
  console.error(`veski server unreachable at ${SERVER_ORIGIN}, start it with pnpm server`);
  process.exit(1);
}

const [firstChannel] = await topLiveChannels(1);
if (firstChannel === undefined) {
  console.error("could not find a live Twitch channel");
  process.exit(1);
}

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  viewport: { width: 1400, height: 900 },
  args: [
    `--disable-extensions-except=${EXTENSION_PATH}`,
    `--load-extension=${EXTENSION_PATH}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
try {
  const page = await context.newPage();
  await checkLivePlayback(page, firstChannel);
  await checkKeys(page);
  await checkTheaterMode(page);
  await checkChannelSwitch(page);
  await checkOfflineChannel(page);
} finally {
  await context.close();
}
