import { resolve } from "node:path";
import { type BrowserContext, chromium, type Page } from "playwright";
import { TWITCH_PUBLIC_CLIENT_ID } from "../lib/twitch-backup-stream.ts";
import { expectThat, waitUntil } from "./player-harness.ts";

const EXTENSION_PATH = resolve(import.meta.dirname, "../dist/chrome-mv3");
const SITE_MASTER_PATTERN = /usher\.ttvnw\.net\/api\/v2\/channel\/hls\//;
const MEDIA_PLAYLIST_PATTERN = /\.playlist\.ttvnw\.net\/v1\/playlist\//;

async function topLiveChannel(): Promise<string> {
  const response = await fetch("https://gql.twitch.tv/gql", {
    method: "POST",
    headers: { "Client-ID": TWITCH_PUBLIC_CLIENT_ID, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: "{ streams(first: 1) { edges { node { broadcaster { login } } } } }",
    }),
  });
  const login = (await response.text()).match(/"login":"([a-z0-9_]+)"/)?.[1];
  if (login === undefined) throw new Error("no live Twitch channel found");
  return login;
}

function collectVeskiReports(page: Page): string[] {
  const reports: string[] = [];
  page.on("console", (message) => {
    if (message.text().startsWith("[veski] ")) reports.push(message.text().slice(8));
  });
  return reports;
}

async function readTwitchVideo(
  page: Page,
): Promise<{ time: number; height: number; adLabel: boolean }> {
  return page.evaluate(() => {
    const video = document.querySelector<HTMLVideoElement>('[data-a-target="video-player"] video');
    return {
      time: video?.currentTime ?? 0,
      height: video?.videoHeight ?? 0,
      adLabel: document.querySelector('[data-a-target="video-ad-label"]') !== null,
    };
  });
}

async function waitForPlayback(page: Page, description: string): Promise<void> {
  let firstTime: number | null = null;
  await waitUntil(
    page,
    async () => {
      const { time, height } = await readTwitchVideo(page);
      if (height === 0) return false;
      firstTime ??= time;
      return time > firstTime + 3;
    },
    description,
  );
}

async function checkCleanLive(context: BrowserContext, channel: string): Promise<void> {
  const page = await context.newPage();
  const reports = collectVeskiReports(page);
  await page.goto(`https://www.twitch.tv/${channel}`);
  await waitForPlayback(page, `${channel} to play in Twitch's player`);
  expectThat(
    reports.some((report) => report.startsWith(`${channel} `)),
    `Veski watches the ${channel} playlists (${reports.join(", ")})`,
  );
  expectThat(!(await readTwitchVideo(page)).adLabel, "no ad label in Twitch's player");
  await page.close();
}

async function checkInjectedAd(context: BrowserContext, channel: string): Promise<void> {
  const page = await context.newPage();
  const reports = collectVeskiReports(page);
  const siteMediaUrls = new Set<string>();
  await page.route(SITE_MASTER_PATTERN, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    for (const line of body.split("\n"))
      if (line.startsWith("https://")) siteMediaUrls.add(line.trim());
    await route.fulfill({ response, body });
  });
  await page.route(MEDIA_PLAYLIST_PATTERN, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const withAd = siteMediaUrls.has(route.request().url())
      ? body.replaceAll(/^(#EXTINF:[\d.]+,)live$/gm, "$1Amazon|veski-test")
      : body;
    await route.fulfill({ response, body: withAd });
  });
  await page.goto(`https://www.twitch.tv/${channel}`);
  await waitForPlayback(page, `${channel} to play despite the injected ad`);
  expectThat(
    reports.some((report) => /^\S+ \S+ (embed|popout|frontpage)$/.test(report)),
    `Veski swapped the ad playlist for a backup (${reports.join(", ")})`,
  );
  await page.waitForTimeout(8000);
  const later = await readTwitchVideo(page);
  await waitForPlayback(page, "the live to keep playing on the backup");
  expectThat(!later.adLabel, "Twitch's player never shows its ad label");
  await page.close();
}

const channel = await topLiveChannel();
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
  await checkCleanLive(context, channel);
  await checkInjectedAd(context, channel);
} finally {
  await context.close();
}
