// The share cards (docs/build-plan.md, Phase 5, task 3): index.html's tags, gift.html's, and the pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { GIFT_CARD, HOME_CARD, SITE, giftPage, shareBlock, shareTags } from "../../shared/share.ts";

const root = new URL("../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), "utf8");
const metas = (html: string): Map<string, string> =>
  new Map([...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)">/g)].map((m) => [m[1]!, m[2]!]));

test("index.html holds the home page's card, exactly as shared/share.ts writes it", () => {
  const html = read("index.html");
  assert.equal(shareBlock(html), shareTags(HOME_CARD));
  const tags = metas(shareBlock(html));
  assert.equal(tags.get("og:url"), `${SITE}/`);
  assert.equal(tags.get("og:image"), `${SITE}/share/home.jpg`);
  assert.equal(tags.get("twitter:card"), "summary_large_image");
  assert.equal(html.match(/<title>/g)?.length, 1);
  assert.equal(html.match(/name="description"/g)?.length, 1);
});

test("gift.html is index.html with the gift's card: the same for every gift, no og:url, nothing about the gift", () => {
  const index = read("index.html");
  const gift = giftPage(index);
  assert.equal(gift.replace(shareBlock(gift), ""), index.replace(shareBlock(index), ""));
  const tags = metas(shareBlock(gift));
  assert.equal(tags.get("og:title"), "A gift for you");
  assert.equal(tags.get("og:image"), `${SITE}/share/gift.jpg`);
  assert.equal(tags.get("og:image:width"), "1200");
  assert.equal(tags.get("og:image:height"), "630");
  assert.equal(tags.has("og:url"), false);
  assert.match(gift, /<title>A gift for you<\/title>/);
  // Only fixed words: the card has no field that a gift, a giver or a link could fill.
  assert.deepEqual(Object.keys(GIFT_CARD).sort(), ["alt", "description", "image", "title"]);
  assert.doesNotMatch(shareBlock(gift), /\/g\//);
});

test("a page without exactly one share block is refused", () => {
  assert.throws(() => giftPage("<head><title>x</title></head>"), /one share block/);
  const twice = shareTags(HOME_CARD) + shareTags(HOME_CARD);
  assert.throws(() => giftPage(twice), /one share block/);
});

test("the tags escape what they write", () => {
  const block = shareTags({ title: 'a "b" <c> & d', description: "e", image: "/share/x.jpg", alt: "f" });
  assert.match(block, /content="a &quot;b&quot; &lt;c&gt; &amp; d"/);
  assert.match(block, /<title>a &quot;b&quot; &lt;c&gt; &amp; d<\/title>/);
});

/** A JPEG's size from its start-of-frame marker. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  assert.equal(bytes.readUInt16BE(0), 0xffd8, "not a JPEG");
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes.readUInt16BE(at);
    const length = bytes.readUInt16BE(at + 2);
    if (marker >= 0xffc0 && marker <= 0xffc3) return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    at += 2 + length;
  }
  throw new Error("no frame marker");
}

test("each card's picture is a 1200 by 630 JPEG under 300 KB", () => {
  for (const card of [HOME_CARD, GIFT_CARD]) {
    const file = new URL(`public${card.image}`, root);
    assert.ok(statSync(file).size < 300_000, card.image);
    assert.deepEqual(jpegSize(readFileSync(file)), { width: 1200, height: 630 }, card.image);
  }
});
