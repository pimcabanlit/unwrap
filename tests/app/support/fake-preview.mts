// A stand-in for a gift's Deploy Preview on the template's origin, for the build check: it serves the
// gift's page, content.json and game.js (from template-samples/lola-rice-cake by default, made to name the
// gift being checked) and records each request. Any file can be replaced, or answered with a status.

import { readFileSync } from "node:fs";

const sample = (file: string) => readFileSync(new URL(`../../../template-samples/lola-rice-cake/${file}`, import.meta.url), "utf8");

export type PreviewFile = { status: number; body: string } | { network: "fail" | "timeout" };

export class FakePreview {
  requests: string[] = [];
  files = new Map<string, PreviewFile>();

  /** Serve a passing gift for `giftId` with `photos` photos. */
  serveGift(giftId: string, photos = 0, change: (content: Record<string, unknown>) => void = () => {}): this {
    const content = JSON.parse(sample("content.json")) as Record<string, unknown>;
    content.giftId = giftId;
    content.captions = Array.from({ length: photos }, (_, i) => `Photo ${i + 1}`);
    change(content);
    this.files.set("/", { status: 200, body: "<!doctype html><title>Gift</title>" });
    this.files.set("/gift/content.json", { status: 200, body: JSON.stringify(content) });
    this.files.set("/gift/game.js", { status: 200, body: sample("game.js") });
    return this;
  }

  fetch: typeof fetch = async (input) => {
    const url = new URL(String(input));
    this.requests.push(url.href);
    const file = this.files.get(url.pathname);
    if (!file) return new Response("Not found", { status: 404 });
    if ("network" in file) {
      const err = new Error(file.network === "timeout" ? "The operation timed out." : "fetch failed");
      if (file.network === "timeout") err.name = "TimeoutError";
      throw err;
    }
    return new Response(file.body, { status: file.status });
  };
}
