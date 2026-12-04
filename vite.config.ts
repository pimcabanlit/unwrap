import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import netlify from "@netlify/vite-plugin";

// The Netlify Vite plugin emulates Functions and Blobs in `npm run dev`. Its static files, headers and redirects
// stay off locally: netlify.toml's CSP would block Vite's dev scripts, and its rewrites point at the
// built index.html. Both are checked on the Deploy Preview instead.
export default defineConfig({
  plugins: [react(), netlify({ headers: { enabled: false }, redirects: { enabled: false }, staticFiles: { enabled: false } })],
  build: {
    // No source maps in production: nothing server-side is bundled here, but keep the bundle lean.
    sourcemap: false,
  },
});
