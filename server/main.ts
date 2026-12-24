import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { isPrefetchPriority } from "../lib/prefetch-message.ts";
import { SERVER_HOST, SERVER_PORT } from "../lib/server-address.ts";
import { isYoutubeVideoId } from "../lib/stream-catalog.ts";
import { buildStreamCatalog } from "./catalog-builder.ts";
import { classifyResolveFailure } from "./failure-kind.ts";
import { playbackErrorLine } from "./playback-error-line.ts";
import { prefetchVideo } from "./prefetch-queue.ts";
import { serveStream } from "./stream-proxy.ts";
import { findStream } from "./stream-registry.ts";
import { serveSubtitle } from "./subtitle-proxy.ts";
import { isResolvedOrPending, resolveCatalogInfo } from "./youtube-resolver.ts";

const EXTENSION_ORIGIN_PREFIX = "chrome-extension://";
const TOKEN_PATH_PATTERN = /^\/(stream|subtitle)\/([0-9a-f]{32})$/;

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

function isRequestFromExtension(request: IncomingMessage): boolean {
  const { origin } = request.headers;
  if (origin !== undefined) return origin.startsWith(EXTENSION_ORIGIN_PREFIX);
  return request.headers["sec-fetch-site"] === "none";
}

function handlePrefetch(request: IncomingMessage, response: ServerResponse, url: URL): void {
  const videoId = url.searchParams.get("v") ?? "";
  const priority = url.searchParams.get("priority");
  const valid = isYoutubeVideoId(videoId) && isPrefetchPriority(priority);
  if (!isRequestFromExtension(request) || !valid) {
    response.writeHead(400).end();
    return;
  }
  prefetchVideo(videoId, priority);
  response.writeHead(202).end();
}

function handlePlaybackError(request: IncomingMessage, response: ServerResponse, url: URL): void {
  const videoId = url.searchParams.get("v") ?? "";
  if (!isRequestFromExtension(request) || !isYoutubeVideoId(videoId)) {
    response.writeHead(400).end();
    return;
  }
  console.error(playbackErrorLine(videoId, url.searchParams.get("detail") ?? ""));
  response.writeHead(204).end();
}

async function handleResolve(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): Promise<void> {
  if (!isRequestFromExtension(request)) {
    const { origin, "sec-fetch-site": fetchSite } = request.headers;
    console.warn(
      `resolve refused: origin=${origin ?? "none"} sec-fetch-site=${fetchSite ?? "none"}`,
    );
    sendJson(response, 403, { error: "forbidden origin" });
    return;
  }
  const videoId = url.searchParams.get("v") ?? "";
  if (!isYoutubeVideoId(videoId)) {
    sendJson(response, 400, { error: "invalid video id" });
    return;
  }
  try {
    const startedAt = Date.now();
    const wasReady = isResolvedOrPending(videoId);
    const catalogInfo = await resolveCatalogInfo(videoId);
    console.log(
      `resolve ${videoId} ${wasReady ? "prefetched" : "cold"} ${Date.now() - startedAt}ms${catalogInfo.streamsSigned ? "" : " unsigned"}`,
    );
    sendJson(response, 200, buildStreamCatalog(videoId, catalogInfo));
  } catch (error) {
    console.error(`resolve ${videoId} failed:`, error);
    sendJson(response, 502, { error: "resolution failed", kind: classifyResolveFailure(error) });
  }
}

async function handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET") {
    response.writeHead(405).end();
    return;
  }
  const url = new URL(request.url ?? "/", `http://${SERVER_HOST}`);
  if (url.pathname === "/prefetch") {
    handlePrefetch(request, response, url);
    return;
  }
  if (url.pathname === "/playback-error") {
    handlePlaybackError(request, response, url);
    return;
  }
  if (url.pathname === "/resolve") {
    await handleResolve(request, response, url);
    return;
  }
  const [, route, token] = TOKEN_PATH_PATTERN.exec(url.pathname) ?? [];
  const target = token === undefined ? undefined : findStream(token);
  if (target === undefined) {
    response.writeHead(404).end();
    return;
  }
  if (route === "subtitle") await serveSubtitle(target, response);
  else await serveStream(target, request, response);
}

createServer((request, response) => {
  handleRequest(request, response).catch((error: unknown) => {
    console.error("request failed:", error);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
}).listen(SERVER_PORT, SERVER_HOST, () => {
  console.log(`veski server listening on ${SERVER_HOST}:${SERVER_PORT}`);
});
