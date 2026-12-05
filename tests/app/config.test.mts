// netlify.toml, the fonts and the bundle's boundaries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), "utf8");

test("netlify.toml keeps its $schema line first and builds the app with Vite", () => {
  const toml = read("netlify.toml");
  assert.equal(toml.split("\n")[0], '"$schema" = "https://open-api.netlify.com/netlify.schema.json"');
  assert.match(toml, /command = "npm run build"/);
  assert.match(toml, /publish = "dist"/);
});

test("only the app's own routes are rewritten, a gift's link to gift.html, so /api/* stays with the functions", () => {
  const toml = read("netlify.toml");
  const rewrites = [...toml.matchAll(/from = "([^"]+)"\s+to = "([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(rewrites, ["/make /index.html", "/workshop /index.html", "/workshop/* /index.html", "/g/* /gift.html"]);
  assert.ok(!rewrites.some((r) => r.startsWith("/* ")));
});

test("a gift's link and the workshop are noindex and no-store; every static page has a CSP and no referrer", () => {
  const toml = read("netlify.toml");
  for (const path of ["/g/*", "/workshop/*"]) {
    const block = toml.split("[[headers]]").find((b) => b.includes(`for = "${path}"`));
    assert.ok(block, path);
    assert.match(block, /X-Robots-Tag = "noindex"/);
    assert.match(block, /Cache-Control = "no-store"/);
  }
  assert.match(toml, /Content-Security-Policy = "default-src 'self'; script-src 'self';[^"]*frame-ancestors 'none'"/);
  assert.match(toml, /Referrer-Policy = "no-referrer"/);
});

test("the four fonts are self-hosted with their OFL licences, and nothing loads from Google Fonts", () => {
  const css = read("src/styles/fonts.css");
  const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]!);
  assert.equal(urls.length, 8);
  for (const url of urls) assert.ok(existsSync(new URL(`public${url}`, root)), url);
  const fonts = readdirSync(new URL("public/fonts/", root));
  for (const ofl of ["OFL-bagelfatone.txt", "OFL-caveat.txt", "OFL-nunito.txt", "OFL-spacemono.txt"]) assert.ok(fonts.includes(ofl));
  for (const file of ["index.html", "src/styles/app.css", "src/styles/fonts.css"]) assert.doesNotMatch(read(file), /fonts\.googleapis|fonts\.gstatic/);
});

function sources(dir: string): string[] {
  return readdirSync(new URL(dir, root), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(tsx?|mts)$/.test(e.name))
    .map((e) => `${e.parentPath}/${e.name}`);
}

test("browser code never sets markup from strings, reads a VITE_ setting, or calls the Netlify API", () => {
  for (const file of sources("src/")) {
    const code = readFileSync(file, "utf8");
    assert.doesNotMatch(code, /dangerouslySetInnerHTML|innerHTML|new Function|\beval\(/, file);
    assert.doesNotMatch(code, /import\.meta\.env\.VITE_|api\.netlify\.com/, file);
  }
});
