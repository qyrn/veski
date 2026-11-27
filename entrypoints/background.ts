import { isPrefetchMessage } from "../lib/prefetch-message.ts";
import { SERVER_ORIGIN } from "../lib/server-address.ts";

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isPrefetchMessage(message)) return;
    const url = `${SERVER_ORIGIN}/prefetch?v=${message.videoId}&priority=${message.priority}`;
    fetch(url).catch(() => undefined);
  });
});
