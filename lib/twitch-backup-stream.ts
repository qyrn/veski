import { parseTwitchMaster, type TwitchVariant } from "./twitch-playlist.ts";

export const BACKUP_PLAYER_TYPES = ["embed", "popout", "frontpage"] as const;

export type BackupPlayerType = (typeof BACKUP_PLAYER_TYPES)[number];

export interface BackupStream {
  variants: TwitchVariant[];
  expiresAtMs: number;
}

type FetchFunction = typeof fetch;

const GQL_URL = "https://gql.twitch.tv/gql";
const USHER_URL = "https://usher.ttvnw.net/api/channel/hls";
export const TWITCH_PUBLIC_CLIENT_ID = "ue6666qo983tsx6so1t0vnawi233wa";
const TOKEN_SAFETY_MARGIN_MS = 60_000;
const DEFAULT_TOKEN_LIFETIME_MS = 10 * 60_000;

function field(source: unknown, key: string): unknown {
  return typeof source === "object" && source !== null && key in source
    ? (source as Record<string, unknown>)[key]
    : undefined;
}

async function fetchAccessToken(
  fetchFunction: FetchFunction,
  login: string,
  playerType: BackupPlayerType,
): Promise<{ value: string; signature: string }> {
  const query = `{ streamPlaybackAccessToken(channelName: "${login}", params: {platform: "web", playerBackend: "mediaplayer", playerType: "${playerType}"}) { value signature } }`;
  const response = await fetchFunction(GQL_URL, {
    method: "POST",
    headers: { "Client-ID": TWITCH_PUBLIC_CLIENT_ID, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(`twitch gql answered ${response.status}`);
  const token = field(field(await response.json(), "data"), "streamPlaybackAccessToken");
  const value = field(token, "value");
  const signature = field(token, "signature");
  if (typeof value !== "string" || typeof signature !== "string") {
    throw new Error(`no ${playerType} token for ${login}`);
  }
  return { value, signature };
}

function tokenExpiry(tokenValue: string, nowMs: number): number {
  const expiresAtSeconds = field(JSON.parse(tokenValue), "expires");
  return typeof expiresAtSeconds === "number"
    ? expiresAtSeconds * 1000 - TOKEN_SAFETY_MARGIN_MS
    : nowMs + DEFAULT_TOKEN_LIFETIME_MS;
}

export async function fetchBackupStream(
  fetchFunction: FetchFunction,
  login: string,
  playerType: BackupPlayerType,
  supportedCodecs: string,
): Promise<BackupStream> {
  const token = await fetchAccessToken(fetchFunction, login, playerType);
  const url = new URL(`${USHER_URL}/${login}.m3u8`);
  const query = {
    allow_source: "true",
    platform: "web",
    player: "twitchweb",
    supported_codecs: supportedCodecs,
    playlist_include_framerate: "true",
    p: String(Math.floor(Math.random() * 9_000_000) + 1_000_000),
    sig: token.signature,
    token: token.value,
  };
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  const response = await fetchFunction(url.href);
  if (!response.ok) throw new Error(`twitch usher answered ${response.status}`);
  return {
    variants: parseTwitchMaster(await response.text()),
    expiresAtMs: tokenExpiry(token.value, Date.now()),
  };
}
