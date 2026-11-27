import { randomBytes } from "node:crypto";
import {
  fetchChannelInfo,
  fetchMasterPlaylist,
  fetchMediaPlaylist,
  TWITCH_PLAYER_TYPES,
  type TwitchChannelInfo,
  type TwitchPlayerType,
} from "./twitch-api.ts";
import {
  hasAdSegments,
  liveSegmentsAfterLastAd,
  parseTwitchMaster,
  rewriteTwitchMaster,
  type TwitchVariant,
} from "./twitch-playlist.ts";

interface PlaylistSource {
  masterText: string;
  variants: TwitchVariant[];
  expiresAtMs: number;
}

interface LiveSession {
  login: string;
  primary: PlaylistSource;
  sources: Map<TwitchPlayerType, Promise<PlaylistSource>>;
  lastPlayablePlaylist: Map<number, string>;
  lastOutcome: Map<number, string>;
  lastUsedMs: number;
}

export type MediaPlaylistOutcome = TwitchPlayerType | "ad-cut" | "frozen" | "none";

const SESSION_IDLE_MS = 2 * 60_000;
const sessions = new Map<string, LiveSession>();

async function loadSource(login: string, playerType: TwitchPlayerType): Promise<PlaylistSource> {
  const master = await fetchMasterPlaylist(login, playerType);
  return {
    masterText: master.text,
    variants: parseTwitchMaster(master.text),
    expiresAtMs: master.expiresAtMs,
  };
}

async function sourceFor(
  session: LiveSession,
  playerType: TwitchPlayerType,
  forceRefresh: boolean,
): Promise<PlaylistSource> {
  const cached = session.sources.get(playerType);
  if (cached !== undefined && !forceRefresh) {
    const source = await cached.catch(() => null);
    if (source !== null && source.expiresAtMs > Date.now()) return source;
  }
  const loading = loadSource(session.login, playerType);
  session.sources.set(playerType, loading);
  return loading;
}

async function variantPlaylist(
  session: LiveSession,
  playerType: TwitchPlayerType,
  variantName: string,
): Promise<string | null> {
  for (const forceRefresh of [false, true]) {
    try {
      const source = await sourceFor(session, playerType, forceRefresh);
      const variant = source.variants.find((candidate) => candidate.name === variantName);
      if (variant === undefined) return null;
      return await fetchMediaPlaylist(variant.mediaUrl);
    } catch {}
  }
  return null;
}

function forgetIdleSessions(): void {
  const idleBefore = Date.now() - SESSION_IDLE_MS;
  for (const [sessionId, session] of sessions) {
    if (session.lastUsedMs < idleBefore) sessions.delete(sessionId);
  }
}

function report(session: LiveSession, variantIndex: number, outcome: MediaPlaylistOutcome): void {
  if (session.lastOutcome.get(variantIndex) === outcome) return;
  session.lastOutcome.set(variantIndex, outcome);
  const variantName = session.primary.variants[variantIndex]?.name ?? String(variantIndex);
  console.log(`twitch ${session.login} ${variantName} ${outcome}`);
}

export async function openTwitchLive(
  login: string,
): Promise<{ sessionId: string; info: TwitchChannelInfo }> {
  forgetIdleSessions();
  const [info, primary] = await Promise.all([fetchChannelInfo(login), loadSource(login, "embed")]);
  const sessionId = randomBytes(16).toString("hex");
  sessions.set(sessionId, {
    login,
    primary,
    sources: new Map([["embed", Promise.resolve(primary)]]),
    lastPlayablePlaylist: new Map(),
    lastOutcome: new Map(),
    lastUsedMs: Date.now(),
  });
  return { sessionId, info };
}

export function twitchMasterPlaylist(
  sessionId: string,
  uriForVariant: (variantIndex: number) => string,
): string | null {
  const session = sessions.get(sessionId);
  if (session === undefined) return null;
  session.lastUsedMs = Date.now();
  return rewriteTwitchMaster(session.primary.masterText, uriForVariant);
}

export async function twitchMediaPlaylist(
  sessionId: string,
  variantIndex: number,
): Promise<string | null> {
  const session = sessions.get(sessionId);
  const variantName = session?.primary.variants[variantIndex]?.name;
  if (session === undefined || variantName === undefined) return null;
  session.lastUsedMs = Date.now();
  let firstPlaylistWithAds: string | null = null;
  for (const playerType of TWITCH_PLAYER_TYPES) {
    const playlist = await variantPlaylist(session, playerType, variantName);
    if (playlist === null) continue;
    if (!hasAdSegments(playlist)) {
      report(session, variantIndex, playerType);
      session.lastPlayablePlaylist.set(variantIndex, playlist);
      return playlist;
    }
    firstPlaylistWithAds ??= playlist;
  }
  const adCut =
    firstPlaylistWithAds === null ? null : liveSegmentsAfterLastAd(firstPlaylistWithAds);
  if (adCut !== null) {
    report(session, variantIndex, "ad-cut");
    session.lastPlayablePlaylist.set(variantIndex, adCut);
    return adCut;
  }
  const frozen = session.lastPlayablePlaylist.get(variantIndex) ?? null;
  report(session, variantIndex, frozen === null ? "none" : "frozen");
  return frozen;
}
