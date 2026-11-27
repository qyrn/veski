import { waitForElement } from "./wait-for-element.ts";

const PLAYER_SELECTOR = '[data-a-target="video-player"]';
const THEATER_BUTTON_SELECTOR = 'button[aria-label*="alt+T" i]';

export function findTwitchPlayer(): HTMLElement | null {
  return document.querySelector<HTMLElement>(PLAYER_SELECTOR);
}

export function waitForTwitchPlayer(signal: AbortSignal): Promise<HTMLElement> {
  return waitForElement(findTwitchPlayer, signal);
}

export function findTwitchVideo(): HTMLVideoElement | null {
  return findTwitchPlayer()?.querySelector("video") ?? null;
}

export function isTwitchMainVideo(target: EventTarget | null): target is HTMLVideoElement {
  return target instanceof HTMLVideoElement && target.closest(PLAYER_SELECTOR) !== null;
}

export function toggleTwitchTheaterMode(): void {
  findTwitchPlayer()?.querySelector<HTMLElement>(THEATER_BUTTON_SELECTOR)?.click();
}
