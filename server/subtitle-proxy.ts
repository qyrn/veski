import type { ServerResponse } from "node:http";
import type { StreamTarget } from "./stream-registry.ts";
import { resolveSubtitle } from "./youtube-resolver.ts";

async function fetchSubtitleText(target: StreamTarget, bypassCache: boolean): Promise<Response> {
  const subtitle = await resolveSubtitle(target.videoId, target.formatId, { bypassCache });
  return fetch(subtitle.url);
}

export async function serveSubtitle(target: StreamTarget, response: ServerResponse): Promise<void> {
  let upstream = await fetchSubtitleText(target, false);
  if (upstream.status >= 400 && upstream.status < 500 && upstream.status !== 429) {
    upstream = await fetchSubtitleText(target, true);
  }
  if (!upstream.ok) {
    console.error(`subtitle ${target.formatId} answered ${upstream.status}`);
    response.writeHead(502).end();
    return;
  }
  response.writeHead(200, {
    "Content-Type": "text/vtt; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(await upstream.text());
}
