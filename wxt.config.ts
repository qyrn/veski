import { defineConfig } from "wxt";
import { SERVER_ORIGIN } from "./lib/server-address.ts";

export default defineConfig({
  outDir: "dist",
  manifest: {
    name: "Veski",
    description: "Lit YouTube et les lives Twitch sans pub via un serveur local.",
    host_permissions: [`${SERVER_ORIGIN}/*`, "https://*.googlevideo.com/*"],
    web_accessible_resources: [
      {
        resources: ["player.html"],
        matches: ["https://www.youtube.com/*", "https://www.twitch.tv/*"],
      },
    ],
  },
});
