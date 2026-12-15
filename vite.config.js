import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// Cloudflare (and Netlify before it) serves from the domain root, so the base is "/".
// (For a GitHub Pages project site served from /<repo>/, this would be
// "/PIC-APP/" instead.)
const PROD_BASE = "/";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Root in dev (so `npm run dev` stays at http://localhost:5173/),
  // subpath only for the production build that GitHub Pages serves.
  const base = mode === "production" ? PROD_BASE : "/";

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: "autoUpdate",
        // Custom service worker (src/sw.js) so we can handle Web Push +
        // notification clicks, while still precaching the app shell.
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.js",
        includeAssets: ["apple-touch-icon.png", "logo-mark.svg"],
        injectManifest: {
          globPatterns: ["**/*.{js,css,html,svg,png,jpg,ico}"],
        },
        manifest: {
          name: "Plugged In Charging",
          short_name: "PIC",
          description:
            "Find nearby power-bank charging stations, check availability, and get directions.",
          theme_color: "#13294B",
          background_color: "#ffffff",
          display: "standalone",
          orientation: "portrait",
          start_url: base,
          scope: base,
          icons: [
            { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
            {
              src: "pwa-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
      }),
    ],
  };
});
