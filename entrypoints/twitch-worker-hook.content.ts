import { WORKER_PATCH_URL_KEY } from "../lib/twitch-worker-patch-address.ts";

const TWITCH_PLAYER_WORKER_MARKER = "amazon-ivs-wasmworker";

function readBlobSource(blobUrl: string): string | null {
  try {
    const request = new XMLHttpRequest();
    request.open("GET", blobUrl, false);
    request.send();
    return request.responseText;
  } catch {
    return null;
  }
}

function patchedWorkerUrl(scriptUrl: string | URL, options?: WorkerOptions): string | URL {
  const patchUrl = document.documentElement.dataset[WORKER_PATCH_URL_KEY];
  const scriptHref = String(scriptUrl);
  if (patchUrl === undefined || !patchUrl.startsWith("chrome-extension://")) return scriptUrl;
  if (!scriptHref.startsWith("blob:") || options?.type === "module") return scriptUrl;
  const source = readBlobSource(scriptHref);
  if (source === null || !source.includes(TWITCH_PLAYER_WORKER_MARKER)) return scriptUrl;
  const patchedSource = `try { importScripts(${JSON.stringify(patchUrl)}); } catch (error) { console.warn("[veski] patch not loaded", error); }\n${source}`;
  return URL.createObjectURL(new Blob([patchedSource], { type: "text/javascript" }));
}

export default defineContentScript({
  matches: ["https://www.twitch.tv/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    const TwitchWorker = window.Worker;
    window.Worker = class extends TwitchWorker {
      constructor(scriptUrl: string | URL, options?: WorkerOptions) {
        super(patchedWorkerUrl(scriptUrl, options), options);
      }
    };
  },
});
