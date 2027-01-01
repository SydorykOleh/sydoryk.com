// Private Tailscale-only SSR preview build config for worker01 (never used by Cloudflare Pages).
process.env.SHARP_CONCURRENCY = "1";
import { defineConfig } from "astro/config";
import node from "@astrojs/node";

const SITE_URL = process.env.PUBLIC_SITE_URL || "https://preview.sydoryk.com/";

export default defineConfig({
  output: "static",
  adapter: node({
    mode: "standalone",
  }),
  server: {
    host: true,
    port: 4321,
  },
  security: {
    checkOrigin: false,
  },
  markdown: {
    shikiConfig: {
      theme: "github-dark",
      wrap: true,
    },
  },
  envPrefix: "PUBLIC_",
  site: SITE_URL,
  css: {
    preprocessorOptions: {
      sass: {
        api: "modern",
      },
    },
  },
});
