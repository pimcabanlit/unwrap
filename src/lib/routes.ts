// The app's pages and their paths. netlify.toml rewrites exactly these paths to index.html;
// anything else gets the static 404 page.

export type Route =
  | { name: "home" }
  | { name: "make" }
  | { name: "workshop"; giftId: string | null }
  | { name: "replay" }
  | { name: "reveal"; token: string }
  | { name: "notFound" };

export type ScreenName = Route["name"];

/** A gift ID is crypto.randomUUID() (docs/data-dictionary.md, Conventions). */
export const GIFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** A link token is 32 random bytes, base64url: 43 characters. */
export const LINK_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function matchRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "/" || path === "") return { name: "home" };
  if (path === "/make") return { name: "make" };
  if (path === "/workshop") return { name: "workshop", giftId: null };
  // The replay of a real run (src/lib/replay.ts) sits under /workshop/*, which netlify.toml already serves.
  if (path === "/workshop/replay") return { name: "replay" };
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 2 && parts[0] === "workshop" && GIFT_ID.test(parts[1] ?? "")) {
    return { name: "workshop", giftId: parts[1] ?? null };
  }
  if (parts.length === 2 && parts[0] === "g" && LINK_TOKEN.test(parts[1] ?? "")) {
    return { name: "reveal", token: parts[1] ?? "" };
  }
  return { name: "notFound" };
}

export function titleFor(route: Route): string {
  switch (route.name) {
    case "home": return "Unwrap: give a gift built for someone you love";
    case "make": return "Tell Tala · Unwrap";
    case "workshop": return "The workshop · Unwrap";
    case "replay": return "Watch a gift being made · Unwrap";
    case "reveal": return "A gift for you";
    case "notFound": return "Not in the barrio · Unwrap";
  }
}
