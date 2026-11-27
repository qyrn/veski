import { WORKER_PATCH_PATH, WORKER_PATCH_URL_KEY } from "../lib/twitch-worker-patch-address.ts";

export default defineContentScript({
  matches: ["https://www.twitch.tv/*"],
  runAt: "document_start",
  main() {
    document.documentElement.dataset[WORKER_PATCH_URL_KEY] =
      browser.runtime.getURL(WORKER_PATCH_PATH);
  },
});
