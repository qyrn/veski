import type { IncomingMessage, ServerResponse } from "node:http";

const EXTENSION_ORIGIN_PREFIX = "chrome-extension://";

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

export function isRequestFromExtension(request: IncomingMessage): boolean {
  const { origin } = request.headers;
  if (origin !== undefined) return origin.startsWith(EXTENSION_ORIGIN_PREFIX);
  return request.headers["sec-fetch-site"] === "none";
}
