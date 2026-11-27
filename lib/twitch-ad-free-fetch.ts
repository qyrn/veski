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
  liveSegmentsAfterLastAd,
  parseTwitchMaster,
  type TwitchVariant,
} from "./twitch-playlist.ts";

type FetchFunction = typeof fetch;

export type PlaylistOutcome = "twitch" | BackupPlayerType | "ad-cut" | "frozen" | "ad-shown";

interface WatchedVariant {
  login: string;
  supportedCodecs: string;
  variant: TwitchVariant;
}

const USHER_MASTER_PATTERN =
  /^https:\/\/usher\.ttvnw\.net\/api\/(?:v2\/)?channel\/hls\/([A-Za-z0-9_]+)\.m3u8/;
const MAX_WATCHED_VARIANTS = 100;
const DEFAULT_SUPPORTED_CODECS = "h264";

function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input);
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
    report(`${watched.login} ${watched.variant.name ?? watched.variant.resolution} ${outcome}`);
  };

  const backupKey = (watched: WatchedVariant, playerType: BackupPlayerType): string =>
    `${watched.login}/${playerType}/${watched.supportedCodecs}`;

  const backupStream = async (
    watched: WatchedVariant,
    playerType: BackupPlayerType,
  ): Promise<BackupStream> => {
    const key = backupKey(watched, playerType);
    const cached = await backupStreams.get(key)?.catch(() => null);
    if (cached !== undefined && cached !== null && cached.expiresAtMs > Date.now()) return cached;
    const loading = fetchBackupStream(
      baseFetch,
      watched.login,
      playerType,
      watched.supportedCodecs,
    );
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

  const adFreePlaylist = async (
    mediaUrl: string,
    watched: WatchedVariant,
    original: string,
  ): Promise<string> => {
    if (!hasAdSegments(original)) {
      note(mediaUrl, watched, "twitch");
      lastPlayable.set(mediaUrl, original);
      return original;
    }
    for (const playerType of BACKUP_PLAYER_TYPES) {
      const backup = await backupPlaylist(watched, playerType);
      if (backup === null || hasAdSegments(backup)) continue;
      note(mediaUrl, watched, playerType);
      lastPlayable.set(mediaUrl, backup);
      return backup;
    }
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

  const watchMaster = async (
    login: string,
    supportedCodecs: string,
    response: Response,
  ): Promise<void> => {
    if (watchedVariants.size > MAX_WATCHED_VARIANTS) {
      watchedVariants.clear();
      lastPlayable.clear();
      lastOutcome.clear();
    }
    for (const variant of parseTwitchMaster(await response.text())) {
      watchedVariants.set(variant.mediaUrl, { login, supportedCodecs, variant });
    }
  };

  const watchedResponse = async (
    url: string,
    masterLogin: string | undefined,
    watched: WatchedVariant | undefined,
    response: Response,
  ): Promise<Response> => {
    if (watched !== undefined) {
      const original = await response.clone().text();
      const served = await adFreePlaylist(url, watched, original);
      return served === original ? response : playlistResponse(served, response);
    }
    const login = twitchChannelName(masterLogin ?? "");
    const supportedCodecs = new URL(url).searchParams.get("supported_codecs");
    if (login !== null) {
      await watchMaster(login, supportedCodecs ?? DEFAULT_SUPPORTED_CODECS, response.clone());
    }
    return response;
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
