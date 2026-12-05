import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import netlify from "@netlify/vite-plugin";
import type { Plugin } from "vite";
import { giftPage } from "./shared/share.ts";

// gift.html: the built index.html with the gift's share card (shared/share.ts), served at /g/* by
// netlify.toml, so a pasted gift link shows the same card for every gift and nothing about it.
const giftHtml = (): Plugin => ({
  name: "unwrap-gift-html",
  apply: "build",
  enforce: "post",
  generateBundle(_options, bundle) {
    const index = bundle["index.html"];
    if (!index || index.type !== "asset") throw new Error("the build has no index.html");
    this.emitFile({ type: "asset", fileName: "gift.html", source: giftPage(String(index.source)) });
  },
});

// The Netlify Vite plugin emulates Functions and Blobs in `npm run dev`. Its static files, headers and redirects
// stay off locally: netlify.toml's CSP would block Vite's dev scripts, and its rewrites point at the
// built index.html. Both are checked on the Deploy Preview instead.
export default defineConfig({
  plugins: [react(), giftHtml(), netlify({ headers: { enabled: false }, redirects: { enabled: false }, staticFiles: { enabled: false } })],
  build: {
    // No source maps in production: nothing server-side is bundled here, but keep the bundle lean.
    sourcemap: false,
  },
});
