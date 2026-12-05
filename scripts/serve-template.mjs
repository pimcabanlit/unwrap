#!/usr/bin/env node
// Serve the gift template locally, the way Netlify serves a gift's preview, with
// Unwrap's two routes faked on the same origin. No dependencies.
//
//   node scripts/serve-template.mjs                         the template as deployed (its starter gift)
//   node scripts/serve-template.mjs --sample lola-rice-cake   a sample gift from template-samples/
//   options: --port 8788  --photos <0-3>  --state live|gone|trouble  --preview
//
// What it fakes (docs/data-dictionary.md, "What the gift asks Unwrap"):
//   GET /api/gifts/{giftId}/live        200 { live: true, photos } for the served gift, else 404
//   GET /api/gifts/{giftId}/photos/{n}  the sample's photo-{n}.svg|jpg|png, or a drawn stand-in
// --state gone answers 404 (a taken-down gift); --state trouble answers 503.
// The template's _headers are sent on every file, with Unwrap's origin replaced
// by this server's, so the content security policy is tested as deployed. --preview
// sends the CSP header a run's preview gets instead (Netlify's own, netlify-setup.md
// lesson 16), so only the pages' <meta> policy fences the gift, as on a real gift.

import { createServer } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, extname, join, resolve, sep } from "node:path";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const templateRoot = join(repo, "template");
const UNWRAP_ORIGIN = "https://unwrap-pim.netlify.app";
/** The CSP header Netlify sends on a run's preview in place of the template's (seen Dec 4). */
export const PREVIEW_CSP = "frame-ancestors https://*.netlify.com";

export function parseArgs(argv) {
  const opts = { port: 8788, sample: null, photos: null, state: "live", host: "127.0.0.1", preview: false };
  for (let i = 0; i < argv.length; i++) {
    const [key, value] = [argv[i], argv[i + 1]];
    if (key === "--port") (opts.port = Number(value)), i++;
    else if (key === "--sample") (opts.sample = value), i++;
    else if (key === "--photos") (opts.photos = Number(value)), i++;
    else if (key === "--state") (opts.state = value), i++;
    else if (key === "--host") (opts.host = value), i++;
    else if (key === "--preview") opts.preview = true;
    else throw new Error(`Unknown option ${key}`);
  }
  if (!["live", "gone", "trouble"].includes(opts.state)) throw new Error("--state is live, gone or trouble");
  if (opts.photos !== null && !(Number.isInteger(opts.photos) && opts.photos >= 0 && opts.photos <= 3)) {
    throw new Error("--photos is 0 to 3");
  }
  if (opts.sample !== null && !/^[a-z0-9-]+$/.test(opts.sample)) throw new Error("--sample is a folder name in template-samples/");
  return opts;
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

// Netlify's _headers format: a path line, then indented "Name: value" lines.
export function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split("\n")) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = { path: raw.trim(), headers: [] };
      rules.push(current);
    } else if (current) {
      const i = raw.indexOf(":");
      current.headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
    }
  }
  return rules;
}

function matches(rulePath, urlPath) {
  if (rulePath.endsWith("/*")) return urlPath.startsWith(rulePath.slice(0, -1));
  return rulePath === urlPath;
}

// A drawn stand-in photo, for a gift served with more photos than its sample has.
function standInPhoto(n) {
  const hues = ["#FF4D8D", "#22CDB8", "#FFC83D"];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800">
<rect width="400" height="400" fill="${hues[(n - 1) % 3]}"/><circle cx="200" cy="170" r="80" fill="#FFF5E6"/>
<rect x="90" y="270" width="220" height="130" rx="60" fill="#FFF5E6"/>
<text x="200" y="195" font-size="80" text-anchor="middle" font-family="sans-serif" fill="#130D33">${n}</text></svg>`;
}

export async function startServer(opts) {
  const headerRules = parseHeaders(await readFile(join(templateRoot, "_headers"), "utf8"));
  const sampleDir = opts.sample ? join(repo, "template-samples", opts.sample) : null;
  if (sampleDir) await stat(join(sampleDir, "content.json"));
  const giftRoot = sampleDir ?? join(templateRoot, "gift");
  const content = JSON.parse(await readFile(join(giftRoot, "content.json"), "utf8"));
  const samplePhotos = sampleDir ? (await readdir(sampleDir)).filter((f) => /^photo-[1-3]\.(svg|jpe?g|png|webp)$/.test(f)) : [];
  const photoCount = opts.photos ?? samplePhotos.length;

  const server = createServer(async (req, res) => {
    const origin = `http://${req.headers.host}`;
    const url = new URL(req.url, origin);
    const path = decodeURIComponent(url.pathname);
    const send = (status, type, body, extra = {}) => {
      res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...extra });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    try {
      if (req.method !== "GET" && req.method !== "HEAD") return send(405, "text/plain", "Method not allowed");

      let m = path.match(/^\/api\/gifts\/([^/]+)\/live$/);
      if (m) {
        if (opts.state === "trouble") return send(503, "application/json", JSON.stringify({ error: "unavailable" }));
        if (opts.state === "gone" || m[1] !== content.giftId) return send(404, "application/json", JSON.stringify({ live: false }));
        return send(200, "application/json", JSON.stringify({ live: true, photos: photoCount }));
      }
      m = path.match(/^\/api\/gifts\/([^/]+)\/photos\/([1-3])$/);
      if (m) {
        const n = Number(m[2]);
        if (opts.state !== "live" || m[1] !== content.giftId || n > photoCount) return send(404, "text/plain", "Not found");
        const file = samplePhotos.find((f) => f.startsWith(`photo-${n}.`));
        if (file) return send(200, TYPES[extname(file)], await readFile(join(sampleDir, file)));
        return send(200, TYPES[".svg"], standInPhoto(n));
      }

      // Static files, with the gift's two files taken from the sample when there is one.
      let file;
      if (path === "/gift/content.json" || path === "/gift/game.js") file = join(giftRoot, path.slice("/gift/".length));
      else file = resolve(templateRoot, `.${path.endsWith("/") ? `${path}index.html` : path}`);
      if (file !== templateRoot && !file.startsWith(templateRoot + sep) && !file.startsWith(giftRoot + sep)) {
        return send(403, "text/plain", "Forbidden");
      }
      let body;
      let status = 200;
      try {
        body = await readFile(file);
      } catch {
        status = 404;
        file = join(templateRoot, "404.html");
        body = await readFile(file);
      }
      const headers = {};
      for (const rule of headerRules) {
        if (!matches(rule.path, path)) continue;
        for (const [name, value] of rule.headers) headers[name] = value.split(UNWRAP_ORIGIN).join(origin);
      }
      if (opts.preview) headers["Content-Security-Policy"] = PREVIEW_CSP;
      return send(status, TYPES[extname(file)] ?? "application/octet-stream", body, headers);
    } catch (err) {
      console.error(err);
      return send(500, "text/plain", "Server error");
    }
  });
  await new Promise((ok) => server.listen(opts.port, opts.host, ok));
  const address = server.address();
  return { server, url: `http://${opts.host}:${address.port}`, content, photoCount };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  const { url, content, photoCount } = await startServer(opts);
  console.log(`Gift template at ${url}/  (${opts.sample ?? "starter gift"}, "${content.title}", ${photoCount} photo(s), Unwrap says: ${opts.state})`);
}
