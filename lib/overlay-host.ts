import { TWITCH_ORIGIN } from "./twitch-channel.ts";

export type OverlayHost = "youtube" | "twitch";

export const OVERLAY_HOST_ORIGINS: Readonly<Record<OverlayHost, string>> = {
  youtube: "https://www.youtube.com",
  twitch: TWITCH_ORIGIN,
};

export function overlayHostOf(value: string | null): OverlayHost {
  return value === "twitch" ? "twitch" : "youtube";
}
