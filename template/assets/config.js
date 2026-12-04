// Fixed settings of the gift template. An agent run can't change this file.

// The Unwrap app, which says whether a gift is live and serves its photos.
// It must match the origin in _headers (img-src, connect-src, frame-ancestors).
const UNWRAP_PRODUCTION_ORIGIN = "https://unwrap-pim.netlify.app";

// Served from this computer (`node scripts/serve-template.mjs`), the
// local server stands in for Unwrap on the same origin. Nothing else switches it.
export const IS_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

export const UNWRAP_ORIGIN = IS_LOCAL ? location.origin : UNWRAP_PRODUCTION_ORIGIN;

// The gift's two Unwrap routes (docs/data-dictionary.md, "What the gift asks Unwrap").
export const liveUrl = (giftId) => `${UNWRAP_ORIGIN}/api/gifts/${encodeURIComponent(giftId)}/live`;
export const photoUrl = (giftId, n, width) =>
  `${UNWRAP_ORIGIN}/api/gifts/${encodeURIComponent(giftId)}/photos/${n}?w=${width}`;

// How long to wait before giving up on Unwrap or a photo.
export const LIVE_TIMEOUT_MS = 8000;
export const PHOTO_TIMEOUT_MS = 10000;
