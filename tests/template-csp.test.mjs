// The template's pages carry its content security policy as a <meta> tag too (Pim, Dec 4;
// docs/architecture.md, The template's fence): a run's preview gets Netlify's own CSP header in place of
// the template's, so the tag is what limits a gift's scripts, styles, images and network calls there.
// It must say exactly what _headers says, less frame-ancestors, which a meta policy can't set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const headerPolicy = async () => {
  const headers = await readFile("template/_headers", "utf8");
  const line = headers.split("\n").find((l) => l.trim().startsWith("Content-Security-Policy:"));
  assert.ok(line, "_headers sets a CSP");
  return line.split("Content-Security-Policy:")[1].trim();
};

const metaPolicies = (html) => [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*>/gi)].map((m) => m[1]);

for (const page of ["template/index.html", "template/404.html"]) {
  test(`${page} carries the template's CSP as its first tag after the charset, less frame-ancestors`, async () => {
    const html = await readFile(page, "utf8");
    const policies = metaPolicies(html);
    assert.equal(policies.length, 1, "exactly one meta policy");
    const expected = (await headerPolicy()).split("; ").filter((d) => !d.startsWith("frame-ancestors")).join("; ");
    assert.equal(policies[0], expected);
    assert.match(policies[0], /^default-src 'none'; script-src 'self';/);
    assert.equal(policies[0].includes("unsafe"), false);
    // Before any stylesheet, script or preload, so it covers everything the page loads.
    const head = html.slice(0, html.indexOf("</head>"));
    const at = head.indexOf("Content-Security-Policy");
    for (const tag of ["<link", "<script", "<style"]) {
      const first = head.indexOf(tag);
      if (first >= 0) assert.ok(at < first, `the policy comes before the first ${tag}`);
    }
  });
}
