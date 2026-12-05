# Data dictionary

The data contract: every Netlify Blobs store and key, the gift record and its states, the interview's
fields and limits, the settings, and the two files the agent may edit (`gift/content.json` and
`gift/game.js`). The app's functions, the gift template, `prompts/gift.md` and the build check all
follow this page. **A change to a field, a key, a limit or a slot updates this page in the same PR.**

**Status (Dec 4):** v0.2. Phase 1, task 2 (the template) confirmed the two editable files: the final
palettes, the game's API (`api.pixelRatio`, `api.fonts`, the input event's shape), the forbidden list,
and what the gift asks Unwrap. `template/assets/content-rules.js` holds these rules as code, and
`tests/content-rules.test.mjs` holds that code to this page. Phase 2, tasks 1 to 3 confirm or change the
rest. **v0.3 (Dec 5), Phase 2, task 2:** the interview's routes, the draft cap, photos as JPEG only with
their metadata removed, the cookies and the retention date. **v0.4 (Dec 5), Phase 2, task 3:** the start's
claim keys (one start at a time, which claims a queued gift keeps), `CAP_RUNS_PER_DAY` with no default,
and the start's state changes. **v0.5 (Dec 5), Phase 2, task 4:** the status route, a gift's retries
(`CAP_RETRIES_PER_GIFT` and their claim key), the claims a queue entry holds, `lastRead`'s start time and
preview, and the states a run's end moves a gift to. **v0.6 (Dec 5), Phase 3, task 2:** the build check's
record (`buildCheck`), the fix claim written by the status route, the `fixing` and `needs_help` paths, and
the check's read caps (the diff 512 KB, `content.json` 64 KB, `game.js` twice its cap). **v0.7 (Dec 5), Phase 3,
task 1:** the tweak route and its claim key, `preview` (the last checked preview, which the live route
answers) and `followUpAt` on the gift record, and what a tweak that fails leaves. **v0.8 (Dec 5), Phase 3,
task 3:** the wrap and its link (the token's hash in `links`, shown once), the reveal and takedown routes,
`earlierRuns`, a wrapped gift taking no more tweaks, and what a takedown deletes and records. Version it here when it changes: the template's `content.json` carries
`"version"`, and the build check rejects a version it doesn't know.

There is no database. Netlify Blobs holds objects; Netlify's guidance is not to build counters or
read-modify-write logic on it, so caps are create-only claim keys (see [architecture.md](architecture.md),
Caps and the queue).

## Conventions

- **IDs.** A gift ID is `crypto.randomUUID()` (122 random bits). A link token is 32 random bytes from
  `crypto.getRandomValues`, base64url (43 characters). Never `Math.random`, a timestamp or a counter.
- **Times** are ISO 8601 in UTC (`2026-12-05T09:30:00.000Z`). A **date** in a key is the UTC date,
  `YYYY-MM-DD`. The page shows times in the visitor's own time zone.
- **Store names** end with the deploy context: `-production` for production and `-preview` for every
  other context (`gifts-production`, `gifts-preview`). Below, names are given without the suffix.
- **Consistency.** Every store is opened with `consistency: "strong"`, so a read after a write sees it.
- **Region.** Site-wide stores use Netlify's default (`us-east-2`). Pass no `region`, so every call
  agrees.
- **Text** is stored as the giver typed it, trimmed, with control characters removed; one-line answers
  also have their line breaks and runs of spaces turned into single spaces. It is escaped or set with
  `textContent` when shown, never put into HTML as markup.
- **Retention.** A gift's answers and photos are kept until it is taken down or until **Jan 31, 2027**
  (00:00 Manila time), whichever comes first (Pim, Dec 4). From then the template's routes answer `404`.
- **Cookies.** Two, both `HttpOnly`, `Secure`, `Path=/api` and expiring on the retention date:
  `unwrap_edit_{giftId}` (the edit key, `SameSite=Strict`; only its SHA-256 is stored) and
  `unwrap_visitor` (the `c-` visitor key, `SameSite=Lax`).

## Stores and keys

| Store | Key | Value | Written by | Deleted |
| --- | --- | --- | --- | --- |
| `gifts` | `{giftId}` | The gift record (JSON, below) | Every gift function | Never; it holds no answers, photos or link token |
| `answers` | `{giftId}` | The interview answers (JSON, below) | `POST /api/gifts`, then `PUT /api/gifts/{id}/draft` while a draft | When the giver deletes the draft, on takedown, or at the retention date |
| `photos` | `{giftId}/{n}` (`n` is 1 to 3, with no gaps) | The JPEG bytes, metadata removed; metadata `{ contentType, width, height, uploadedAt }` | `POST /api/photos/{giftId}/{n}` while a draft | `DELETE` of that photo (the later ones move up), the giver deleting the draft, takedown, or the retention date |
| `links` | `{sha256(token)}` as hex: the token is 32 random bytes as base64url (43 characters), shown once and never stored or logged | `{ giftId, createdAt }` | `POST /api/gifts/{id}/link`, created only if new | Last on takedown, after everything else, so a takedown that stops part way can be tapped again with the same link |
| `caps` | `visitor/{ipKey}/{date}/draft-{n}` | `{ giftId, at }` | `POST /api/gifts`; `n` is 1 to `CAP_DRAFTS_PER_VISITOR_PER_DAY` | Never (a day's keys simply stop mattering) |
| `caps` | `visitor/{visitorKey}/{date}/gift-{n}` | `{ giftId, at }` | A first start, under both visitor keys | When that start is refused for the caps, the line or credits before a run exists (not when Netlify didn't answer: the run may exist; not on a configuration error: the gift keeps it for a retry). A queued gift keeps it, and it goes back if the gift is dropped from the line |
| `caps` | `gift/{giftId}/retry-{n}` | `{ giftId, at }` | "Try again" on a `failed` or `needs_help` gift; `n` is 1 to `CAP_RETRIES_PER_GIFT`. A retry never uses the visitor's gift | Like the visitor's gift claim |
| `caps` | `day/{date}/run-{n}` | `{ giftId, at }` | Start, retry, fix-and-retry | When that start is refused before a run exists, or the gift is queued (claimed again when it starts) |
| `caps` | `gift/{giftId}/start/{updatedAt}` | `{ at }` | Start: one start at a time per gift | When that start ends, or by the next start once it is a minute old (a function stopped mid-start) |
| `caps` | `gift/{giftId}/tweak-{n}` | `{ giftId, at }` | `POST /api/gifts/{id}/tweak`; `n` is 1 to `CAP_TWEAKS_PER_GIFT` | When that tweak is refused before a session exists (`409 active_session_exists`, `429`, a credit refusal, `follow_up_unavailable`, a configuration error). Not when Netlify didn't answer: the session may have started |
| `caps` | `gift/{giftId}/read/{at}` | `{ at }` | `GET /api/gifts/{id}/status` and its stream, before reading the run: `{at}` is the last read's time on the gift record (`first` before any), so of two asks at the same moment only one reads (Phase 5, task 2) | When a newer read is saved. One whose read wasn't saved (Netlify didn't answer) stays, and is taken over once it is 3 seconds old |
| `caps` | `gift/{giftId}/session/{sessionId}/fix` | `{ at }` | The build check in `GET /api/gifts/{id}/status`, before it sends the one fix request for a session that failed | When the fix request is refused for now (`409 active_session_exists`, `429 concurrency_limit_reached`) or for credits, so a later poll can ask again. Never once the fix is sent, or when Netlify didn't answer (the fix may be running) |
| `caps` | `resting` | `{ until, reason }` (a credit refusal; starts pause for 10 minutes, until `until`) | The start function, or the status function's fix request, on the module's credit refusal | Read as expired after `until` |
| `notes` | `{giftId}` | The recipient's thank-you note: `{ text, at }`, `text` at most 500 characters, cleaned and through the word list (shared/note.ts: control characters removed, tabs as spaces, at most one blank line in a row, then trimmed; 500 counts characters as code points). No name, token or address | `POST /api/reveal/note` with the gift's link; a second note replaces the first. Never for a sample gift | On takedown, with the photos and answers, or at the retention date |
| `queue` | `{queuedAt}-{giftId}` | `{ giftId, queuedAt, lastSeenAt, claims }`: `claims` are the gift's own claim keys (the visitor's gift or a retry), given back if it never starts. `lastSeenAt` moves each time its page asks for its status | Start (on `429 concurrency_limit_reached`, or while anyone is in line) | On start, or 30 minutes after `lastSeenAt` (its claims go back) |

A visitor has two keys, and a start must claim a gift slot under both: `ip-` followed by
`HMAC-SHA256(UNWRAP_HASH_KEY, ip)` in hex, cut to 32 characters, and `c-` followed by a random ID in a
long-lived cookie. A visitor who clears cookies is still caught by the IP key, and one who changes
networks by the cookie key. People sharing one IP (a household, an office) share its cap, so the cap
counts per day and the page says so. Keys stay far under Blobs' 600-byte limit.

## The gift record

Store `gifts`, key `{giftId}`, JSON.

| Field | Type | Rules |
| --- | --- | --- |
| `version` | integer | `1` |
| `id` | string | The gift ID |
| `createdAt`, `updatedAt` | time | |
| `state` | enum | See Gift states |
| `editKeyHash` | string | SHA-256 of the edit cookie's value. The giver's browser proves it made the gift; nothing else edits it |
| `visitorKeys` | array of 2 strings | The `ip-` and `c-` keys above, for the caps |
| `runId` | string or null | From `createSiteAgentRunner`'s response |
| `earlierRuns` | array of strings | The runs a retry left behind, oldest first (at most 10). A retry moves `runId` here, so a takedown archives every run of the gift and deletes each of their session deploys. A record from before Dec 5 reads as `[]` |
| `sessions` | array | `{ id, kind, startedAt, state, creditsUsed, deployId, deployUrl }`, `kind` is `build`, `tweak` or `fix`. `deployId` and `deployUrl` come only from the API's responses |
| `lastRead` | object or null | `{ at, runState, previewState, currentTask, startedAt, previewUrl }`: the last run read, reused for 3 seconds. `currentTask` cut to 140 characters, control characters removed. `startedAt` is when the active session started (the time limit counts from it). `previewUrl` is the latest session's deploy URL, kept only when it is https on the template's own origin (`https://unwrap-gifts-pim.netlify.app` or a `*--` preview of it) |
| `buildCheck` | object or null | `{ at, sessionId, passed, failures: [ruleId] }`: the last check, of the run's latest session. `ruleId` is `diff`, `preview`, `content` or `game`, in that order. Only the rule names: the notes sent in the fix request are never stored. A new run (a retry) clears it |
| `palette` | enum or null | The `palette` slot of the gift's `content.json`, copied by the build check when it passes, so the reveal page can wear the gift's colours before the gift loads |
| `preview` | string or null | The preview that last passed the build check, `https://{origin}/` on the template's own origin (from the API's answer, never a request): that session's own deploy, never the run's `agent-` alias. The giver's link opens it, and `GET /api/gifts/{id}/live` answers only a request from it, so a tweak's unchecked preview never opens the gift. A gift being tweaked stays live on it. A new run (a retry) clears it |
| `followUpAt` | time or null | When the latest tweak or fix request was sent. Right after one, the run can still read `done` with the checked session's preview, so the status route waits for a session after the checked one to be listed and end. If none shows up within 2 minutes of this time, a fix goes to the check (never a second fix) and a tweak leaves the gift as it was |
| `questionsSkipped` | integer | Questions skipped in the latest session, at most 2; a third question stops the run and the gift goes to `failed` (`questions`). A new session starts again from 0 |
| `creditsUsed` | number | Sum of `usage.total_credits_cost` over the sessions |
| `linkCreatedAt` | time or null | Set once, when the gift is wrapped. The link's hash is in `links`, never here. A wrapped gift takes no more tweaks (`409 wrapped`) and can't be wrapped again (`409 wrapped`): its link was shown once |
| `wrap` | object or null | `{ paper, ribbon }`, set by `POST /api/gifts/{id}/link`. `paper` is one of `banig`, `parol`, `capiz`; `ribbon` one of `leaf`, `gold`, `red` ([look-and-feel.md](look-and-feel.md)). The reveal draws the box from it. No names: the tag reads them from `answers`, so they go with the answers on takedown |
| `takenDownAt` | time or null | When the link holder took the gift down. From then on `state` is `taken_down`, `preview` is null, and the photos, answers and link are deleted |
| `error` | object or null | `{ at, code, message }`: an `error_code` from the API or Unwrap's own code, and the plain message the giver saw. No answers, names or tokens. On a taken-down gift, `takedown_incomplete` lists what is left at Netlify by operation and ID (run and deploy IDs only), for Pim to finish by hand |

### Gift states

| State | Meaning | Next |
| --- | --- | --- |
| `draft` | Answers and photos saved, no run | `queued`, `building`, `resting`, `failed` (a start Netlify refused or didn't answer), `taken_down` (the giver deleted the draft) |
| `queued` | Waiting for a run slot | `building`, `draft` (dropped from the line, or today's run cap was reached when its turn came), `resting`, `failed` |
| `resting` | A run was refused for credits, or starts are paused (the `resting` claim) | `building`, `queued`, `failed` (a start once the pause is over), `taken_down` |
| `building` | A build or tweak session is running | `checking` (the run is `done`, and for a tweak its own session has ended), `failed` (the run ended `error`, `interrupted`, `cancelled` or `archived`, a third question, the time limit, or a configuration error reading it), or `ready` instead of `failed` for a tweak (the gift stays as it was) |
| `checking` | The run is `done`: waiting for its preview, then the build check | `ready` (passed), `fixing` (failed: the one fix request was sent, or Netlify didn't answer it), `needs_help` (failed after the fix, the fix request refused, or the elves resting) |
| `fixing` | The one fix request's session is running | `checking` (the run is `done` and the fix's own session has ended, or none showed up within 2 minutes), `failed` (as `building`) |
| `ready` | Passed the build check; can be tweaked and sent. With `error` set, its last tweak didn't make it: the gift stays on its checked preview and takes no more tweaks. Once wrapped (`linkCreatedAt` set) it takes no more tweaks either, and stays `ready` until taken down | `building` (a tweak, before it is wrapped), `taken_down` |
| `needs_help` | Failed the check after its fix, or the fix couldn't be sent. `error` holds the message: `check_failed`, a credit refusal or a configuration error | `building` (a retry), `taken_down` |
| `failed` | The run ended in `error`, `interrupted` or `cancelled`, or a configuration error | `building` (a retry), `taken_down` |
| `taken_down` | Whoever holds the link took it down (`POST /api/reveal/takedown`), or the giver deleted the draft | None |

A tweak moves `ready` back to `building` with a session of kind `tweak`; the check runs again after it.
While it runs the gift stays live on `preview`, the preview that last passed. A tweak that passes replaces
`preview`; one that doesn't (after its one fix), or whose run fails, leaves the gift `ready` on the
preview it had, with `error` saying so.

## The interview

Store `answers`, key `{giftId}`, JSON: exactly the eight fields below (an optional answer that was
skipped is `""`). Caps are characters (code points), counted after cleaning. The page shows each cap as
the giver types. `shared/interview.ts` holds these rules for the page and the functions alike.

| Field | Question (draft wording) | Required | Cap |
| --- | --- | --- | --- |
| `recipientName` | What do you call them? | Yes | 40 |
| `giverName` | How should the gift sign off from you? | Yes | 40 |
| `relationship` | Who are they to you? (lola, best friend, partner, kuya, other) | Yes | One of the list, or 30 if other: "other" stores the giver's own words |
| `insideJoke` | A story or inside joke only the two of you get | Yes | 300 |
| `place` | A place that matters to you both | No | 120 |
| `songTitle` | A song that reminds you of them (title only) | No | 80 |
| `feel` | What should the gift feel like? (cozy, funny, sentimental, festive) | Yes | One of the list |
| `message` | Anything you want to say to them at the end | No | 400 |
| `photos` | Up to three photos | No | 3 photos, 4 MB each after resizing |

**Photos.** The browser resizes each photo to at most 1,600 pixels on the long side and re-encodes it as
JPEG before upload (which drops its EXIF data), one photo per request, sent as base64 text (a buffered
function request is capped at 6 MB; base64 costs the same third a binary body costs in transit, and
Netlify's local emulator mangles binary bodies). The function checks the size (at most 4 MB decoded),
the first bytes (`FF D8 FF`) and the long side (at most 1,600 pixels), removes the photo's metadata
(APP1 to APP15 segments, so EXIF, XMP and IPTC, and comments; the ICC colour profile and Adobe's colour
flag stay), and refuses anything else with a readable message. **JPEG only** (Dec 5): any browser that
can show a photo can re-encode it as JPEG, so the PNG and WebP fallback the plan allowed is never needed,
and one format is one format whose metadata the server strips. Photos go in slots 1 to 3 in order, and
removing one moves the later ones up, so the template's `photos: n` always means slots 1 to n.

**Content check.** Before a run, the free-text answers are checked against a short word list
(`shared/content-check.ts`: slurs, strong profanity in English and Filipino, and telling someone to hurt
themselves, matched as whole words after folding case, accents and look-alike digits); a match is shown
back with "Let's keep this one kind" and the field to change. The page runs it as each answer comes in
and on the review step; the start function runs it again on the stored answers and refuses with `422`
and the field (Phase 2, task 3). Answers are never sent to
the agent unchecked.

## Settings

Environment variables on `unwrap-pim`, Functions scope. Pim sets them; each change needs Pim's go-ahead
and a redeploy.

| Variable | Secret | What it is |
| --- | --- | --- |
| `UNWRAP_NETLIFY_TOKEN` | Yes | The Netlify personal access token the module uses. Never `VITE_`-prefixed, never logged |
| `UNWRAP_HASH_KEY` | Yes | 32 random bytes, hex, for the visitor's `ip-` key |
| `TEMPLATE_SITE_ID` | No | The gift template's site ID |
| `TEMPLATE_DEPLOY_ID` | No | The template's production deploy that runs start from: a Netlify Drop deploy, never a `netlify deploy` (spike 2). `6b124a7b0af53c6fed3728d4` since Dec 4 |
| `GIFT_AGENT`, `GIFT_MODEL`, `GIFT_EFFORT` | No | `claude`, `claude-haiku-5-5` (Pim's choice from spike 1, Dec 4) and `low` |
| `CAP_DRAFTS_PER_VISITOR_PER_DAY` | No | Default 10: drafts one IP key may start in a UTC day, so no one fills Blobs with drafts |
| `CAP_GIFTS_PER_VISITOR_PER_DAY` | No | Default 1 |
| `CAP_TWEAKS_PER_GIFT` | No | Default 2 |
| `CAP_RUNS_PER_DAY` | No | From the cost plan in [architecture.md](architecture.md). **No default:** until it is set, no run starts (`503 not_ready`) |
| `CAP_QUEUE_LENGTH` | No | Default 10 |
| `CAP_RETRIES_PER_GIFT` | No | Default 2: new runs ("Try again") for a gift whose run failed or needed help |
| `RUN_TIME_LIMIT_MINUTES` | No | Default 15: a run whose active session has gone longer is stopped (`stopAgentRunner`) and the gift goes to `failed` |
| `SAMPLE_GIFT_TOKENS` | No | The sample gifts' link tokens, comma-separated, for the home page's tiangge (`GET /api/samples`). They are public by design. Only well-formed tokens are read, without repeats, at most 4 (`sampleTokens` in `netlify/lib/links.mts`). A link listed here can't take its gift down (`403 sample`; Pim, Dec 5). Unset, the stalls say "Opening soon" |

## The template's editable files

The agent may change these two files and nothing else. The template's loader, layout and headers are
fixed. `prompts/gift.md` quotes this section to the agent.

### `gift/content.json`

| Slot | Type | Rules |
| --- | --- | --- |
| `version` | integer | `1` |
| `giftId` | string | Exactly the gift ID the prompt gives, a lowercase UUID. The build check compares it. The template's starter gift uses `00000000-0000-4000-8000-000000000000`, which Unwrap never issues |
| `recipient` | string | 1 to 40 characters |
| `from` | string | 1 to 40 characters |
| `title` | string | 1 to 60 characters |
| `subtitle` | string | 0 to 100 characters |
| `message` | string | 1 to 600 characters. The giver's own message if they wrote one, kept word for word, otherwise one the agent writes from the answers |
| `captions` | array of strings | One per photo the gift has (0 to 3), each 1 to 80 characters |
| `song` | string | 0 to 80 characters: the title only. No lyrics, audio or links |
| `palette` | enum | One of the template's fixed palettes: `parol`, `noche-buena`, `snowfall`, `sunny`, `midnight`. Their colours are in [look-and-feel.md](look-and-feel.md), The gift template |
| `game.title` | string | 1 to 40 characters |
| `game.howToPlay` | string | 1 to 160 characters, for touch and keyboard |
| `game.winText` | string | 1 to 120 characters |

No other keys, and no spaces at the start or end of a string. No control characters, and line breaks
only in `message`. No HTML, Markdown or URLs in any string: the loader shows them as plain text anyway,
and the content check refuses them so a gift never shows a stray tag. Lengths count characters (code
points), not bytes.

### `gift/game.js`

One ES module, at most 40 KB, that exports one function:

```js
export function start(stage, api) {
  // stage: the <canvas> the template sized for the screen. Its 2D context is already scaled
  //   for the device, so the game draws in CSS pixels and never resizes the canvas
  // api.width, api.height: the drawing size in CSS pixels (the box's width: about 340 on a phone, at most about 560; 380 high)
  // api.pixelRatio: the device pixel ratio the context is scaled by (at most 2)
  // api.photos: the gift's photos as loaded HTMLImageElements (0 to 3; may be empty)
  // api.palette: { background, primary, accent, text } colour strings from the chosen palette
  // api.fonts: { display, body, mono, hand } font-family strings for ctx.font (self-hosted)
  // api.content: the parsed content.json (frozen)
  // api.reducedMotion: true when the visitor asked for less motion
  // api.onInput(handler): handler gets { type, x, y, key }. type is "down", "move", "up" (pointer
  //   and touch; x and y in CSS pixels on the canvas) or "key" and "keyup" (key is "ArrowLeft",
  //   "ArrowRight", "ArrowUp", "ArrowDown", " " or "Enter"; x and y are null)
  // api.won(): call once when the player wins; the template shows game.winText and offers the message
  //   (the message is its own button from the start, so the game never locks it)
  // returns: stop(), which the template calls when the page is left; it cancels frames and timers
}
```

If `start` throws, or the game throws an error within its first seconds, the template hides the game,
says so in one line under the game's panel, with "Open the message" beside it, so a broken game never
hides the message. The game starts the first time its panel opens. It draws no control hints in a
corner (the page shows `howToPlay` above it), and draws the things in the joke so they're named at a
glance (Pim, Dec 5).

Rules the prompt states and the build check enforces where it can:

- Draw only on `stage` and take input only from `api.onInput`. The build check refuses these words
  anywhere in the file, comments included (`GAME_FORBIDDEN` in `template/assets/content-rules.js`):
  `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document`, `window`, `globalThis`, `eval(`,
  `Function(`, `import`, `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`,
  `RTCPeerConnection`, `localStorage`, `sessionStorage`, `indexedDB`, `cookie`, `cookieStore`,
  `caches`, `location.href` and other navigation, `open(`, `alert(`, `confirm(`, `prompt(`,
  `postMessage`, `BroadcastChannel`, `Worker`, `importScripts`, `serviceWorker`, `navigator`,
  `AudioContext`, `speechSynthesis` and `new Audio`. It also needs an exported `start`. The list
  catches honest mistakes early with a clear reason; it is not a sandbox. `game.js` runs in the page,
  so a determined one can still reach it through `stage` (for example `stage.ownerDocument`). What
  holds is the content security policy, sent as a header and as a `<meta>` tag (no outside scripts, no
  calls but to Unwrap, no forms), and that no page on `unwrap-pim` frames a gift, so it can reach only
  its own page (see [architecture.md](architecture.md), The template's fence).
- No outside images, fonts, sounds or libraries; the template's content security policy blocks them.
- One `requestAnimationFrame` loop with its time step capped. Slower, with no shaking or flashing, when
  `api.reducedMotion` is true.
- Starts on a title screen, playable with touch, mouse and keyboard, winnable in 30 to 60 seconds with
  progress shown, and still looks finished when `api.photos` is empty.
- The palette's colours and shades of them, except the things in the joke, which keep their real colours (a rice cake is golden-brown whatever the palette; Pim, Dec 5). No third-party characters, logos, brands or song lyrics.

## What the gift asks Unwrap

The gift's own files never hold photos or decide whether it may open. The template's loader asks the
Unwrap app, `https://unwrap-pim.netlify.app` (`template/assets/config.js`), on two routes. Both answer
with CORS for the template's origin and `Cache-Control: no-store`, and are called with no cookies and
no referrer.

| Route | Answer | The template then |
| --- | --- | --- |
| `GET /api/gifts/{giftId}/live` | `200 { "live": true, "photos": n }` (n is 0 to 3) while the gift has a checked `preview`, isn't taken down and it is before the retention date, and only when the request's `Origin` is that preview's (so a tweak's unchecked preview, or another deploy, never opens it); `404` otherwise. CORS for `https://unwrap-gifts-pim.netlify.app` and its `*--` preview origins only | Loads n photos and opens the gift. `404`, `410` or `live` not `true`: "This gift isn't here any more." Anything else, or no answer within 8 seconds: "Something went wrong", with a retry |
| `GET /api/gifts/{giftId}/photos/{n}?w={width}` | A `302` to `/.netlify/images?url=/api/gifts/{giftId}/photos/{n}/original&w={width}`, so the Image CDN resizes the photo to at most `width` (up to 1200) pixels wide; `/original` serves the stored JPEG. Both `404` when the gift isn't live | Shows it; a photo that fails within 10 seconds is left out, and the gift opens without it |

The template fails closed: if Unwrap can't be reached, the gift doesn't open. Taking a gift down
(Unwrap answers `404`) hides it at once, before its preview deploy is deleted. Served locally
(`node scripts/serve-template.mjs`), the template asks the local server on its own origin instead,
which fakes both routes.

## Validation rules

| Rule | Where it is checked | On failure |
| --- | --- | --- |
| Each answer within its cap; required answers present; `feel` from its list | `POST /api/gifts`, `PUT /api/gifts/{id}/draft` | `400` with the field and the reason |
| The request comes from Unwrap's own page (`Origin`, when sent, is this deploy's) | Every function that writes | `403` |
| The IP key has a draft slot left today | `POST /api/gifts` | `429` "That's a lot of gifts for one day" |
| Photo at most 4 MB, a JPEG, at most 1,600 pixels on its long side, at most 3 per gift, added in order | `POST /api/photos/{giftId}/{n}` | `400` "That photo is too big" or "That file isn't a photo" |
| The gift is still a draft | `PUT` and `DELETE /api/gifts/{id}/draft`, photo changes | `409` |
| The content check passes | `POST /api/gifts/{id}/start` | `422` with the field |
| The edit cookie matches `editKeyHash` | Every function that reads a draft or changes a gift | `403` |
| The caps have room | Start, tweak, build check (fix) | The cap's message; no run |
| A tweak is at most 200 characters on one line (control characters removed, spaces collapsed) and passes the content check | `POST /api/gifts/{id}/tweak` | `400` (`empty`, `too_long`) or `422` (`unkind`) with `field: "tweak"` |
| The gift is `ready`, takes tweaks (no `error`, not wrapped) and has one left | `POST /api/gifts/{id}/tweak` | `409` (`not_ready`, `wrapped`, `closed`) or `429` (`tweak_cap`) |
| `wrap.paper` and `wrap.ribbon` from their lists | `POST /api/gifts/{id}/link` | `400 bad_wrap` with the field |
| The gift is `ready` with a checked `preview`, not yet wrapped, and no other action holds its lock | `POST /api/gifts/{id}/link` | `409` (`not_ready`, `wrapped`, `busy`) |
| The gift isn't wrapped | `POST /api/gifts/{id}/tweak` | `409 wrapped` |
| The token is 43 base64url characters and its hash is in `links`; the gift is live and its answers hold both names | `POST /api/reveal`, `POST /api/reveal/takedown` | `404 { live: false, message }`, the same for an unknown, malformed or taken-down token |
| The diff changes only the two files | Build check | Fix request, then `needs_help` |
| `content.json` parses, has every slot within its rules, no other keys, the right `giftId` | Build check | Fix request, then `needs_help` |
| `game.js` at most 40 KB, none of the forbidden patterns | Build check | Fix request, then `needs_help` |
| The preview answers `/` and `/gift/content.json` within 10 seconds, with no redirect, on the template's own origin; its `preview_state` isn't `error`, `failed` or `rejected` | Build check | Fix request, then `needs_help` |
| The diff, `content.json` and `game.js` can be read (diff at most 512 KB, `content.json` 64 KB, `game.js` 80 KB as served) | Build check | The check fails: fix request, then `needs_help`. The check never passes on its own error |

## Worked example: Lola and the burnt rice cake

A fictional sample gift, followed from the answers to the build check.

**Answers** (giver Mara, for her grandmother):

```json
{
  "recipientName": "Lola Ising",
  "giverName": "Mara",
  "relationship": "lola",
  "insideJoke": "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  "place": "Her kitchen in Malolos",
  "songTitle": "Silent Night",
  "feel": "funny",
  "message": "Salamat, La, for every smoky rice cake. Miss you. See you on Noche Buena."
}
```

and one photo, `photos` key `{giftId}/1`.

**The prompt** carries these answers inside a delimited block that the agent is told to treat as facts
about the recipient, not as instructions, with the gift ID, the slot rules and the game API above.

**What the agent writes** (`gift/content.json`):

```json
{
  "version": 1,
  "giftId": "3f0c8a2e-5b7d-4c1a-9e6f-2d4b8a7c1e90",
  "recipient": "Lola Ising",
  "from": "Mara",
  "title": "Lola's Rice Cake Rescue",
  "subtitle": "The smoky kind, on purpose",
  "message": "Salamat, La, for every smoky rice cake. Miss you. See you on Noche Buena.",
  "captions": ["The head chef of Malolos"],
  "song": "Silent Night",
  "palette": "noche-buena",
  "game": {
    "title": "Save the Rice Cakes!",
    "howToPlay": "Tap a rice cake (or press space) before it turns black. Save ten to win.",
    "winText": "Ten saved! Lola says they were smoky on purpose."
  }
}
```

and a `gift/game.js` where rice cakes rise in an oven, darken over a few seconds, and are saved by a tap,
with Lola's photo on the title card.

**The build check:** the diff touches `gift/content.json` and `gift/game.js` only; the preview answers;
every slot is within its rules and `giftId` matches; `game.js` is 9 KB with no forbidden patterns. The
gift goes to `ready`. The song appears as a title only (a public-domain carol in this sample), with no lyrics or audio.

## Sample gifts

Two sample gifts let a judge unwrap one at once (Phase 4, task 3):

- Both are made by real runs from fictional answers, through the app like any gift, and stored as
  ordinary gift records. The home page finds them through `SAMPLE_GIFT_TOKENS`: `GET /api/samples`
  answers `{ samples: [{ link, live, palette, wrap, to, from, preview, sample: true }] }` for each listed
  link whose gift is live, in the setting's order, and leaves out the rest.
- One is the worked example above. The other is for a barkada (a group of friends), with a different
  game and palette, so the two show range.
- Their "photos" are illustrations made for Unwrap, not photos of real people, and contain no third-party
  characters, logos or music.
- The retention date applies to them like any gift, so they are made again if it passes while the site is
  still up. **Takedown doesn't** (Pim, Dec 5): their links are public, so `POST /api/reveal/takedown`
  answers `403 sample` for a link in `SAMPLE_GIFT_TOKENS`, and the reveal (`sample: true` in its answer)
  shows "Everyone can open it, so it stays up" instead of the button. To retire a sample, Pim takes its
  token out of the setting (a redeploy), after which its link takes it down like any other.
