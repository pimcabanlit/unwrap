// The share cards (docs/build-plan.md, Phase 5, task 3): the tags a chat reads when an Unwrap link is
// pasted. The home page's tags sit in index.html between the share markers; the build writes gift.html,
// the same page with the gift's tags, and netlify.toml serves it at /g/*. A gift's tags hold no name,
// photo, memory or gift title, and no og:url, so a link's token is never written into the page.

/** The site the cards are served from: a chat fetches og:image by its absolute URL. */
export const SITE = "https://unwrap-pim.netlify.app";

export const SHARE_START = "<!-- share:start -->";
export const SHARE_END = "<!-- share:end -->";

type Card = { title: string; description: string; image: string; alt: string; url?: string };

export const HOME_CARD: Card = {
  title: "Unwrap: give a gift built for someone you love",
  description:
    "Give a gift built for someone you love: tell Tala a few memories and watch a workshop of elves build a one-of-a-kind tiny game about one person.",
  image: "/share/home.jpg",
  alt: "Unwrap: a gift box under parols on a starry night, with the words Give a gift built for someone you love",
  url: `${SITE}/`,
};

/** The same card for every gift: nothing about the gift, the giver or the recipient. */
export const GIFT_CARD: Card = {
  title: "A gift for you",
  description: "Someone made you a tiny game. Pull the ribbon to open it.",
  image: "/share/gift.jpg",
  alt: "A wrapped gift under parols on a starry night, with the words A gift for you",
};

const escape = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The tags between the markers, indented as index.html holds them. */
export function shareTags(card: Card): string {
  const meta = (attr: "name" | "property", key: string, value: string) => `<meta ${attr}="${key}" content="${escape(value)}">`;
  const image = `${SITE}${card.image}`;
  return [
    SHARE_START,
    meta("name", "description", card.description),
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", "Unwrap"),
    meta("property", "og:title", card.title),
    meta("property", "og:description", card.description),
    ...(card.url ? [meta("property", "og:url", card.url)] : []),
    meta("property", "og:image", image),
    meta("property", "og:image:type", "image/jpeg"),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("property", "og:image:alt", card.alt),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", card.title),
    meta("name", "twitter:description", card.description),
    meta("name", "twitter:image", image),
    meta("name", "twitter:image:alt", card.alt),
    `<title>${escape(card.title)}</title>`,
    SHARE_END,
  ].join("\n    ");
}

/** index.html's share block, start marker to end marker. */
export function shareBlock(html: string): string {
  const start = html.indexOf(SHARE_START);
  const end = html.indexOf(SHARE_END);
  if (start < 0 || end < start || html.indexOf(SHARE_START, start + 1) >= 0) throw new Error("index.html needs one share block");
  return html.slice(start, end + SHARE_END.length);
}

/** gift.html: the built index.html with the gift's card in place of the home page's. */
export function giftPage(indexHtml: string): string {
  return indexHtml.replace(shareBlock(indexHtml), shareTags(GIFT_CARD));
}
