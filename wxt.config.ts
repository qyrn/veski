import { defineConfig } from "wxt";
import { SERVER_ORIGIN } from "./lib/server-address.ts";

export default defineConfig({
  outDir: "dist",
  manifest: {
    name: "Veski",
    description: "Lit les vidéos YouTube sans pub via un serveur local yt-dlp.",
    host_permissions: [`${SERVER_ORIGIN}/*`, "https://*.googlevideo.com/*"],
    web_accessible_resources: [
      { resources: ["player.html"], matches: ["https://www.youtube.com/*"] },
    ],
  },
});
