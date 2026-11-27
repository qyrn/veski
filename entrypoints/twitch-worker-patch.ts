import { createAdFreeFetch } from "../lib/twitch-ad-free-fetch.ts";

export default defineUnlistedScript(() => {
  self.fetch = createAdFreeFetch(self.fetch.bind(self), (message) =>
    console.info(`[veski] ${message}`),
  );
});
