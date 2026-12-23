import {
  BACKUP_PLAYER_TYPES,
  type BackupPlayerType,
  type BackupStream,
  fetchBackupStream,
} from "./twitch-backup-stream.ts";
import { twitchChannelName } from "./twitch-channel.ts";
import {
  findMatchingVariant,
  hasAdSegments,
  heightOf,
  keepMasterVariants,
  liveSegmentsAfterLastAd,
  parseTwitchMaster,
  type TwitchVariant,
} from "./twitch-playlist.ts";

type FetchFunction = typeof fetch;

export type PlaylistOutcome = "twitch" | BackupPlayerType | "ad-cut" | "frozen" | "ad-shown";

interface LiveSession {
  login: string;
  playsBackup: boolean;
}

interface WatchedVariant {
  session: LiveSession;
  variant: TwitchVariant;
}

const USHER_MASTER_PATTERN =
  /^https:\/\/usher\.ttvnw\.net\/api\/(?:v2\/)?channel\/hls\/([A-Za-z0-9_]+)\.m3u8/;
const MAX_WATCHED_VARIANTS = 100;
const BACKUP_VIDEO_CODEC = "avc1";
const BACKUP_MAX_HEIGHT = 1080;

function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input);
}

function backupCanReplace(variant: TwitchVariant): boolean {
  const codecMatches = variant.videoCodec === null || variant.videoCodec === BACKUP_VIDEO_CODEC;
  return codecMatches && heightOf(variant) <= BACKUP_MAX_HEIGHT;
}

function playlistResponse(body: string, original: Response): Response {
  const headers = new Headers(original.headers);
  headers.delete("content-length");
  return new Response(body, {
    status: original.status,
    statusText: original.statusText,
    headers,
  });
}

export function createAdFreeFetch(
  baseFetch: FetchFunction,
  report: (message: string) => void,
): FetchFunction {
  const watchedVariants = new Map<string, WatchedVariant>();
  const backupStreams = new Map<string, Promise<BackupStream>>();
  const lastPlayable = new Map<string, string>();
  const lastOutcome = new Map<string, PlaylistOutcome>();

  const note = (mediaUrl: string, watched: WatchedVariant, outcome: PlaylistOutcome): void => {
    if (lastOutcome.get(mediaUrl) === outcome) return;
    lastOutcome.set(mediaUrl, outcome);
    report(
      `${watched.session.login} ${watched.variant.name ?? watched.variant.resolution} ${outcome}`,
    );
  };

  const backupKey = (watched: WatchedVariant, playerType: BackupPlayerType): string =>
    `${watched.session.login}/${playerType}`;

  const backupStream = async (
    watched: WatchedVariant,
    playerType: BackupPlayerType,
  ): Promise<BackupStream> => {
    const key = backupKey(watched, playerType);
    const cached = await backupStreams.get(key)?.catch(() => null);
    if (cached !== undefined && cached !== null && cached.expiresAtMs > Date.now()) return cached;
    const loading = fetchBackupStream(baseFetch, watched.session.login, playerType);
    backupStreams.set(key, loading);
    return loading;
  };

  const backupPlaylist = async (
    watched: WatchedVariant,
    playerType: BackupPlayerType,
  ): Promise<string | null> => {
    try {
      const stream = await backupStream(watched, playerType);
      const variant = findMatchingVariant(watched.variant, stream.variants);
      if (variant === null) return null;
      const response = await baseFetch(variant.mediaUrl);
      if (response.ok) return await response.text();
    } catch {}
    backupStreams.delete(backupKey(watched, playerType));
    return null;
  };

  const twitchPlaylist = (mediaUrl: string, watched: WatchedVariant, original: string): string => {
    note(mediaUrl, watched, "twitch");
    lastPlayable.set(mediaUrl, original);
    return original;
  };

  const adFreePlaylist = async (
    mediaUrl: string,
    watched: WatchedVariant,
    original: string,
  ): Promise<string> => {
    const originalHasAd = hasAdSegments(original);
    if (!originalHasAd && !watched.session.playsBackup) {
      return twitchPlaylist(mediaUrl, watched, original);
    }
    for (const playerType of BACKUP_PLAYER_TYPES) {
      const backup = await backupPlaylist(watched, playerType);
      if (backup === null || hasAdSegments(backup)) continue;
      watched.session.playsBackup = true;
      note(mediaUrl, watched, playerType);
      lastPlayable.set(mediaUrl, backup);
      return backup;
    }
    watched.session.playsBackup = false;
    if (!originalHasAd) return twitchPlaylist(mediaUrl, watched, original);
    const adCut = liveSegmentsAfterLastAd(original);
    if (adCut !== null) {
      note(mediaUrl, watched, "ad-cut");
      lastPlayable.set(mediaUrl, adCut);
      return adCut;
    }
    const frozen = lastPlayable.get(mediaUrl);
    note(mediaUrl, watched, frozen === undefined ? "ad-shown" : "frozen");
    return frozen ?? original;
  };

  const replaceableMaster = (login: string, master: string): string => {
    const variants = parseTwitchMaster(master);
    const kept = variants.filter(backupCanReplace);
    if (kept.length === 0 || kept.length === variants.length) return master;
    const dropped = variants.filter((variant) => !backupCanReplace(variant));
    report(
      `${login} hides ${dropped.map((variant) => `${variant.name ?? variant.resolution} ${variant.videoCodec}`).join(", ")}: no ad-free copy exists`,
    );
    return keepMasterVariants(master, backupCanReplace);
  };

  const watchMaster = (login: string, master: string): void => {
    if (watchedVariants.size > MAX_WATCHED_VARIANTS) {
      watchedVariants.clear();
      lastPlayable.clear();
      lastOutcome.clear();
    }
    const session: LiveSession = { login, playsBackup: false };
    for (const variant of parseTwitchMaster(master)) {
      watchedVariants.set(variant.mediaUrl, { session, variant });
    }
  };

  const watchedResponse = async (
    url: string,
    masterLogin: string | undefined,
    watched: WatchedVariant | undefined,
    response: Response,
  ): Promise<Response> => {
    const original = await response.clone().text();
    if (watched !== undefined) {
      const served = await adFreePlaylist(url, watched, original);
      return served === original ? response : playlistResponse(served, response);
    }
    const login = twitchChannelName(masterLogin ?? "");
    if (login === null) return response;
    const master = replaceableMaster(login, original);
    watchMaster(login, master);
    return master === original ? response : playlistResponse(master, response);
  };

  return async (input, init) => {
    const url = requestUrl(input);
    const masterLogin = USHER_MASTER_PATTERN.exec(url)?.[1];
    const watched = watchedVariants.get(url);
    if (masterLogin === undefined && watched === undefined) return baseFetch(input, init);
    const response = await baseFetch(input, init);
    if (!response.ok) return response;
    try {
      return await watchedResponse(url, masterLogin, watched, response);
    } catch (error) {
      report(`left the playlist untouched after an error: ${String(error)}`);
      return response;
    }
  };
}
