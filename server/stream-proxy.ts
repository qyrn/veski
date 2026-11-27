import { once } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { type ByteRange, parseRangeHeader, splitIntoChunks } from "./byte-range.ts";
import type { StreamTarget } from "./stream-registry.ts";
import type { UpstreamFormat } from "./youtube-formats.ts";
import { resolveFormat } from "./youtube-resolver.ts";

const UPSTREAM_CHUNK_BYTES = 10 * 1024 * 1024;
const REFRESHABLE_STATUSES = new Set([403, 404, 410]);

async function waitUntilAvailable(format: UpstreamFormat, signal: AbortSignal): Promise<void> {
  const remainingMs = format.availableAtMs - Date.now();
  if (remainingMs > 0) await sleep(remainingMs, undefined, { signal });
}

async function fetchChunk(
  format: UpstreamFormat,
  chunk: ByteRange,
  signal: AbortSignal,
): Promise<Response> {
  await waitUntilAvailable(format, signal);
  return fetch(format.url, {
    headers: { ...format.headers, Range: `bytes=${chunk.start}-${chunk.end}` },
    signal,
  });
}

async function writeWithBackpressure(response: ServerResponse, data: Uint8Array): Promise<void> {
  if (!response.write(data)) await once(response, "drain");
}

async function pipeRange(
  target: StreamTarget,
  initialFormat: UpstreamFormat,
  range: ByteRange,
  response: ServerResponse,
  signal: AbortSignal,
): Promise<void> {
  let format = initialFormat;
  for (const chunk of splitIntoChunks(range, UPSTREAM_CHUNK_BYTES)) {
    let upstream = await fetchChunk(format, chunk, signal);
    if (REFRESHABLE_STATUSES.has(upstream.status)) {
      await upstream.body?.cancel();
      format = await resolveFormat(target.videoId, target.formatId, { bypassCache: true });
      upstream = await fetchChunk(format, chunk, signal);
    }
    if (upstream.status !== 206 || upstream.body === null) {
      throw new Error(`upstream answered ${upstream.status} for ${target.formatId}`);
    }
    for await (const data of upstream.body) {
      await writeWithBackpressure(response, data);
    }
  }
}

export async function serveStream(
  target: StreamTarget,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const format = await resolveFormat(target.videoId, target.formatId, { bypassCache: false });
  const rangeRequest = parseRangeHeader(request.headers.range, format.sizeInBytes);
  if (rangeRequest.kind === "unsatisfiable") {
    response.writeHead(416, { "Content-Range": `bytes */${format.sizeInBytes}` }).end();
    return;
  }
  const range =
    rangeRequest.kind === "partial"
      ? rangeRequest.range
      : { start: 0, end: format.sizeInBytes - 1 };
  response.writeHead(rangeRequest.kind === "partial" ? 206 : 200, {
    "Content-Type": format.mimeType,
    "Content-Length": range.end - range.start + 1,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    ...(rangeRequest.kind === "partial"
      ? { "Content-Range": `bytes ${range.start}-${range.end}/${format.sizeInBytes}` }
      : {}),
  });
  const abortController = new AbortController();
  response.on("close", () => abortController.abort());
  try {
    await pipeRange(target, format, range, response, abortController.signal);
    response.end();
  } catch (error) {
    if (!abortController.signal.aborted) console.error(`stream ${target.formatId} failed:`, error);
    response.destroy();
  }
}
