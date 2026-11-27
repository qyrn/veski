import {
  isJsonObject,
  type JsonObject,
  readNumber,
  readObject,
  readString,
} from "./json-reading.ts";

export const TWITCH_PLAYER_TYPES = ["embed", "popout", "frontpage"] as const;

export type TwitchPlayerType = (typeof TWITCH_PLAYER_TYPES)[number];

export interface TwitchChannelInfo {
  title: string;
  thumbnailUrl: string | null;
}

export interface TwitchMasterPlaylist {
  text: string;
  expiresAtMs: number;
}

export class TwitchChannelOffline extends Error {}

const GQL_URL = "https://gql.twitch.tv/gql";
const USHER_URL = "https://usher.ttvnw.net/api/channel/hls";
const PUBLIC_CLIENT_ID = "ue6666qo983tsx6so1t0vnawi233wa";
const TOKEN_SAFETY_MARGIN_MS = 60_000;
const DEFAULT_TOKEN_LIFETIME_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 8000;

export async function queryTwitchGql(query: string): Promise<JsonObject> {
  const response = await fetch(GQL_URL, {
    method: "POST",
    headers: { "Client-ID": PUBLIC_CLIENT_ID, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`twitch gql answered ${response.status}`);
  const body: unknown = await response.json();
  const data = isJsonObject(body) ? readObject(body, "data") : null;
  if (data === null) throw new Error("twitch gql answered without data");
  return data;
}

export async function fetchChannelInfo(login: string): Promise<TwitchChannelInfo> {
  const data = await queryTwitchGql(
    `{ user(login: "${login}") { displayName broadcastSettings { title } stream { previewImageURL(width: 1280, height: 720) } } }`,
  );
  const user = readObject(data, "user");
  const stream = readObject(user, "stream");
  if (user === null || stream === null) throw new TwitchChannelOffline(`${login} is not live`);
  const settings = readObject(user, "broadcastSettings");
  const title = settings === null ? null : readString(settings, "title");
  return {
    title: title ?? readString(user, "displayName") ?? login,
    thumbnailUrl: readString(stream, "previewImageURL"),
  };
}

async function fetchAccessToken(
  login: string,
  playerType: TwitchPlayerType,
): Promise<{ value: string; signature: string }> {
  const data = await queryTwitchGql(
    `{ streamPlaybackAccessToken(channelName: "${login}", params: {platform: "web", playerBackend: "mediaplayer", playerType: "${playerType}"}) { value signature } }`,
  );
  const token = readObject(data, "streamPlaybackAccessToken");
  const value = token === null ? null : readString(token, "value");
  const signature = token === null ? null : readString(token, "signature");
  if (value === null || signature === null) throw new Error(`no ${playerType} token for ${login}`);
  return { value, signature };
}

function tokenExpiry(tokenValue: string): number {
  const parsed: unknown = JSON.parse(tokenValue);
  const expiresAtSeconds = isJsonObject(parsed) ? readNumber(parsed, "expires") : null;
  return expiresAtSeconds === null
    ? Date.now() + DEFAULT_TOKEN_LIFETIME_MS
    : expiresAtSeconds * 1000 - TOKEN_SAFETY_MARGIN_MS;
}

export async function fetchMasterPlaylist(
  login: string,
  playerType: TwitchPlayerType,
): Promise<TwitchMasterPlaylist> {
  const token = await fetchAccessToken(login, playerType);
  const url = new URL(`${USHER_URL}/${login}.m3u8`);
  const query = {
    allow_source: "true",
    platform: "web",
    player: "twitchweb",
    supported_codecs: "av1,h265,h264",
    playlist_include_framerate: "true",
    p: String(Math.floor(Math.random() * 9_000_000) + 1_000_000),
    sig: token.signature,
    token: token.value,
  };
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (response.status === 404) throw new TwitchChannelOffline(`${login} has no live playlist`);
  if (!response.ok) throw new Error(`twitch usher answered ${response.status}`);
  return { text: await response.text(), expiresAtMs: tokenExpiry(token.value) };
}

export async function fetchMediaPlaylist(mediaUrl: string): Promise<string> {
  const response = await fetch(mediaUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`twitch media playlist answered ${response.status}`);
  return response.text();
}
