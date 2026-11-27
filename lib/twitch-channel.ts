const CHANNEL_NAME_PATTERN = /^[a-z0-9_]{2,25}$/;

export function twitchChannelName(candidate: string): string | null {
  const name = candidate.toLowerCase();
  return CHANNEL_NAME_PATTERN.test(name) ? name : null;
}
