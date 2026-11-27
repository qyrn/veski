export const TWITCH_ORIGIN = "https://www.twitch.tv";

const CHANNEL_NAME_PATTERN = /^[a-z0-9_]{2,25}$/;

const RESERVED_PATHS = new Set([
  "directory",
  "downloads",
  "drops",
  "friends",
  "inventory",
  "jobs",
  "login",
  "messages",
  "p",
  "payments",
  "prime",
  "search",
  "settings",
  "signup",
  "store",
  "subscriptions",
  "turbo",
  "videos",
  "wallet",
]);

export function twitchChannelName(candidate: string): string | null {
  const name = candidate.toLowerCase();
  return CHANNEL_NAME_PATTERN.test(name) ? name : null;
}

export function twitchLiveChannel(url: URL): string | null {
  if (url.origin !== TWITCH_ORIGIN) return null;
  const segments = url.pathname.split("/").filter((segment) => segment.length > 0);
  const [first] = segments;
  if (segments.length !== 1 || first === undefined || RESERVED_PATHS.has(first.toLowerCase())) {
    return null;
  }
  return twitchChannelName(first);
}
