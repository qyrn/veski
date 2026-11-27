import type { IncomingMessage, ServerResponse } from "node:http";
import { SERVER_ORIGIN } from "../lib/server-address.ts";
import type { LiveCatalog } from "../lib/stream-catalog.ts";
import { twitchChannelName } from "../lib/twitch-channel.ts";
import { isRequestFromExtension, sendJson } from "./http-replies.ts";
import { TwitchChannelOffline } from "./twitch-api.ts";
import {
  openTwitchLive,
  twitchMasterPlaylist,
  twitchMediaPlaylist,
} from "./twitch-live-session.ts";

const MASTER_PATH_PATTERN = /^\/twitch\/master\/([0-9a-f]{32})$/;
const MEDIA_PATH_PATTERN = /^\/twitch\/media\/([0-9a-f]{32})\/(\d{1,2})$/;

function sendPlaylist(response: ServerResponse, playlist: string | null): void {
  if (playlist === null) {
    response.writeHead(503, { "Cache-Control": "no-store" }).end();
    return;
  }
  response.writeHead(200, {
    "Content-Type": "application/vnd.apple.mpegurl",
    "Cache-Control": "no-store",
  });
  response.end(playlist);
}

async function handleLive(response: ServerResponse, url: URL): Promise<void> {
  const login = twitchChannelName(url.searchParams.get("channel") ?? "");
  if (login === null) {
    sendJson(response, 400, { error: "invalid channel" });
    return;
  }
  try {
    const startedAt = Date.now();
    const { sessionId, info } = await openTwitchLive(login);
    console.log(`twitch ${login} opened ${Date.now() - startedAt}ms`);
    const catalog: LiveCatalog = {
      kind: "live",
      title: info.title,
      thumbnailUrl: info.thumbnailUrl,
      manifestUrl: `${SERVER_ORIGIN}/twitch/master/${sessionId}`,
    };
    sendJson(response, 200, catalog);
  } catch (error) {
    const offline = error instanceof TwitchChannelOffline;
    if (!offline) console.error(`twitch ${login} failed:`, error);
    sendJson(response, 502, {
      error: "twitch live failed",
      kind: offline ? "unavailable" : "extractor",
    });
  }
}

export async function handleTwitchRequest(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): Promise<void> {
  if (!isRequestFromExtension(request)) {
    sendJson(response, 403, { error: "forbidden origin" });
    return;
  }
  if (url.pathname === "/twitch/live") {
    await handleLive(response, url);
    return;
  }
  const [, masterSession] = MASTER_PATH_PATTERN.exec(url.pathname) ?? [];
  if (masterSession !== undefined) {
    sendPlaylist(
      response,
      twitchMasterPlaylist(
        masterSession,
        (variantIndex) => `${SERVER_ORIGIN}/twitch/media/${masterSession}/${variantIndex}`,
      ),
    );
    return;
  }
  const [, mediaSession, variantIndex] = MEDIA_PATH_PATTERN.exec(url.pathname) ?? [];
  if (mediaSession !== undefined && variantIndex !== undefined) {
    sendPlaylist(response, await twitchMediaPlaylist(mediaSession, Number(variantIndex)));
    return;
  }
  response.writeHead(404).end();
}
