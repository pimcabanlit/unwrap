# Architecture

How Unwrap is put together: the parts, how one gift flows through them, the one module that talks to
the Agent Runners API, the caps and the queue, the build check, privacy and takedown, the controls,
deployment and the cost plan. [concept.md](concept.md) says what Unwrap is for;
[data-dictionary.md](data-dictionary.md) is the data contract (Blobs keys, records, the template's
editable files); [build-plan.md](build-plan.md) is the order of work.

**Status (Dec 3):** designed, not built. Parts that depend on an unanswered spike say which one (the
Spike log is at the end of [build-plan.md](build-plan.md)). When a spike answers differently, change
this page in the same PR.

## In one paragraph

A giver fills the interview on `unwrap-pim`. A function saves the answers and photos to Netlify Blobs,
checks the caps, fills `prompts/gift.md` with the answers as quoted data, and starts an agent run on the
gift template site through the Agent Runners API with a token only functions can read. The making page
polls a function that reads the run and shows its `current_task` in Tala's speech bubble. When the run is
`done`, a build check reads the run's diff and its preview: only the two editable files changed, the
preview answers, and `content.json` fills every slot. A failed check sends one fix request. The giver
then tweaks the gift in plain words (follow-up sessions, capped) and copies a private link. The link's
reveal page plays the unwrapping animation and shows the gift from the run's Deploy Preview, which loads
its photos from Unwrap by the gift's ID. A takedown deletes the photos and answers and hides the gift.

## Diagram

```mermaid
flowchart LR
  subgraph Browser
    G[Giver]
    R[Recipient]
  end
  subgraph App["unwrap-pim (this repo)"]
    UI[Pages: home, interview, making, preview, reveal]
    F[Functions]
    M[Agent Runners module]
    B[(Netlify Blobs: gifts, answers, photos, links, caps, queue)]
    IMG[Image CDN]
  end
  subgraph Netlify["Netlify API"]
    AR[Agent Runners API]
  end
  subgraph Template["Gift template site"]
    PROD[Production deploy: the template]
    PREV[Run's Deploy Preview: one gift]
  end
  G --> UI --> F
  F --> B
  F --> M --> AR
  AR -- "run starts from" --> PROD
  AR -- "agent edits content.json, game.js" --> PREV
  R -- "/g/{token}" --> UI
  UI -- "shows" --> PREV
  PREV -- "photos by gift ID" --> IMG --> F
```

## How one gift flows

1. **Interview.** The giver opens `/make`. The page explains what is stored and why before the first
   question, then Tala asks the questions one at a time in a chat. Tala's replies are fixed lines in the
   app's code, picked by code, never written by a model, so the interview costs no credits. Each answer
   has a length cap shown as you type. `POST /api/gifts` saves the answers as a draft and returns the
   gift's ID and an edit cookie. Photos come last: they are resized and re-encoded to JPEG in the browser,
   then uploaded one per request to `POST /api/photos/{giftId}/{n}`, which checks the size, the file's
   first bytes and its pixel size, removes its metadata, and stores it under the gift's ID. The review
   step reads the draft back from Unwrap (`GET /api/gifts/{id}/draft`), and each answer can be changed
   there (`PUT`) or the whole draft deleted (`DELETE`).
2. **Content check.** Before a run, the answers go through a short content check (a word list first; an
   AI Gateway check only if the word list proves too blunt). A refused answer is shown back with a reason.
3. **Start.** `POST /api/gifts/{id}/start` (`netlify/lib/start.mts`) checks the edit cookie, that the
   gift is a `draft` (or `resting`), and the stored answers again (their rules, then the word list: `422`
   with the field). It holds a one-start-at-a-time claim for the gift, claims the visitor's gift and a
   slot in today's run cap (create-only keys, see Caps and the queue), fills `prompts/gift.md`, and asks
   the Agent Runners module to start a run on the template's Drop deploy. On `200` the gift stores the run
   ID and goes to `building` (`202`). On `429 concurrency_limit_reached` it goes to `queued` with a place
   in line (`202`). On a credit refusal it goes to `resting` and the page offers the sample gifts. Until
   the token, the template's site and deploy and `CAP_RUNS_PER_DAY` are all set, it answers `503
   not_ready` ("Tala's bench opens very soon") and claims nothing.
4. **Watch.** The making page opens the stream `GET /api/gifts/{id}/stream` on Netlify Server, which sends
   the status route's answer each time it changes ([Netlify Server for the elf](#netlify-server-for-the-elf)).
   If the stream fails or ends, it polls `GET /api/gifts/{id}/status` every 5 seconds, then every 15 seconds
   after two minutes. The function reads the run at most once every 3 seconds per gift (it keeps the last
   read on the gift record), and returns the state, the elf's line (`current_task`, cut to 140
   characters, shown as text) and the preview state. A queued gift's poll tries to start it when it is
   first in line. The page lights the workshop's stations from these values only (the run's state, a
   fixed keyword list matched against `current_task`, the build check's result), never on a timer
   ([look-and-feel.md](look-and-feel.md), Making). `netlify/lib/status.mts` (Phase 2, task 4) moves the gift
   on from what the run says: `done` to `checking`; `error`, `interrupted`, `cancelled` or `archived` to
   `failed` with "Try again"; a run whose active session has gone past `RUN_TIME_LIMIT_MINUTES` is stopped
   (`stopAgentRunner`) and fails. A `503` or a network error while reading keeps the last read, and the page
   asks again. The page stops asking once the gift is `ready`, `failed`, `needs_help`, `resting` or back to
   `draft`, and doesn't ask while its tab is hidden. The preview's link shows once the gift is `ready`:
   the template opens only a gift that passed the build check (`GET /api/gifts/{id}/live`).
5. **Questions.** A session in `await_input` is answered by the module with the fixed skip ("Decide
   yourself and note your choice"), never with the giver's text, at most twice per session (the count is
   `questionsSkipped` on the gift record, from 0 in each new session). A third question stops the run, and
   the gift goes to `failed` with "The elf needs a hand: it kept stopping to ask questions" and a retry.
6. **Build check.** When the run is `done` and its preview has deployed, the status function runs the
   build check (below) inside the same poll. Pass: the gift goes to `ready`, with its `palette` copied
   onto the gift record for the reveal page. Fail: one fix request as a follow-up session (`fixing`), then
   the check again: `ready` or `needs_help`.
7. **Preview and tweaks.** The workshop's ready screen is the tweak bench (`src/components/TweakBench.tsx`):
   the checked gift on the easel, "Play the whole gift", which opens its preview as its own page (no page
   can frame it, The template's fence), a coin for each change left, ideas to tap and a box for a change
   in plain words. `POST /api/gifts/{id}/tweak` (`netlify/lib/tweak.mts`, Phase 3, task 1) takes a change
   of at most 200 characters on one line that passes the word list, claims one of the gift's tweak slots,
   and starts a follow-up session with `prompts/tweak.md`, the change quoted as one JSON string inside
   `<gift-tweak>`. The change is never stored or logged. The gift goes back to `building`, and the status
   route follows the session and runs the build check on it (step 6), with its one fix request.
   **The gift stays live on its last checked preview** (`preview` on the gift record) while a tweak runs,
   and a tweak's preview replaces it only once it passes. A tweak that fails after its fix, a run that
   errors or stops, or a session that never shows up leaves the gift `ready` on the preview it had, with a
   message, and takes no more tweaks. `409 active_session_exists` or `429 concurrency_limit_reached` gives
   the tweak back and asks the giver to try again shortly; `409 follow_up_unavailable` ends tweaks.
8. **Send.** "Wrap it up" on the tweak bench opens the wrapping table: the giver picks the paper and the
   ribbon, and the tag shows the names from the answers. `POST /api/gifts/{id}/link` stores the choice on
   the gift record as `wrap` and makes the private link, once, for a `ready` gift with a checked preview
   (it takes the gift's one lock, so a wrap and a tweak can't cross): 32 random bytes from the platform's
   cryptographic source, base64url (43 characters). Only its SHA-256 hash is stored, in `links`, so a
   Blobs read can't produce a working link. The giver sees the link once and can copy it or open it as
   the recipient will. A wrapped gift takes no more tweaks, and can't be wrapped again.
9. **Reveal.** `/g/{token}` is the React app (`noindex`, `no-store` from `netlify.toml`); the page sends
   the token from its address to `POST /api/reveal` in the request body, so no function URL or log line
   ever holds it. The function hashes it, finds the gift, and answers what the box needs: the palette,
   the wrap, the two names for the tag (from the answers) and the checked preview. The page draws the
   unwrapping in the gift's palette: pull the ribbon (drag, tap or Enter), tap the paper three times, the
   lid pops (one "Open" button and a fade if the device asks for reduced motion), then the tab goes to
   the gift's checked preview, so Back returns to the reveal page. The page only ever goes to a deploy of
   the template. An unknown, malformed or taken-down token answers the same `404`, so the page shows the
   same plain "This gift isn't here any more." either way.
10. **Takedown.** The reveal page has "Take this gift down", under the box, so the link opened again
    reaches it before the unwrapping, with a confirm ("Keep it" or "Take it down"). `POST
    /api/reveal/takedown` with the token hides the gift first (`taken_down`, no `preview`, so the
    template, the photos and the reveal all answer `404` at once), then deletes the photos, the
    answers and the recipient's thank-you note, archives every run the gift had (a retry's earlier runs too) and deletes each session's
    deploy on the template's site, and deletes the link last, so a takedown that stops part way can be
    tapped again. What Netlify couldn't do is logged and kept on the gift record
    (`takedown_incomplete`, by run and deploy ID) for Pim to finish by hand; the gift stays hidden either
    way. Spike 7 confirms a deleted deploy stops serving. A second tap, once the link is deleted, answers
    `404` like any unknown link, and the page says the gift was taken down. A sample gift's link (one in
    `SAMPLE_GIFT_TOKENS`) is the exception (Pim, Dec 5): every visitor holds it, so the route answers
    `403 sample` before touching anything, and the reveal shows a line in place of the button.
11. **Thank-you note** (Phase 5, task 4). Beside the takedown, "Write back to {giver}" opens a short
    form on the reveal page. `POST /api/reveal/note` with the token in the body, as for the takedown,
    keeps one note a gift in the `notes` store by gift ID (a second replaces the first): at most 500
    characters, cleaned and through the interview's word list. The giver reads it on "Your gift is
    wrapped" with `GET /api/gifts/{id}/note`, which only the edit cookie opens. A sample's link takes no
    note (`403 sample`): no one would read it. It goes through the app's own route into Blobs, not
    Netlify Forms (Pim, Dec 5), so there is one copy and the takedown deletes it.

## Components

| Part | Where | What it does |
| --- | --- | --- |
| Pages | `unwrap-pim`, Vite and React (Pim, Dec 4), in `src/` | Home with sample gifts, Tala's interview, the workshop (making page), preview and tweaks, wrapping and the link, reveal, privacy notice. They follow [look-and-feel.md](look-and-feel.md) |
| Functions | `unwrap-pim`, `netlify/functions/` | The API above. Every function that writes or starts work validates its input and sets a `rateLimit` per IP |
| Agent Runners module | `unwrap-pim`, one server-side file | The only code that reads the token and calls `api.netlify.com`. Caps on retries, back-off, error mapping, logging without personal data |
| Blobs stores | `unwrap-pim` | Gifts, answers, photos, link hashes, cap claims and the queue. Keys and fields in [data-dictionary.md](data-dictionary.md) |
| Image CDN | `unwrap-pim`, `/.netlify/images` | Resizes photos for the gift and the interview review |
| Gift template | Separate Netlify project, source in `template/` | Plain HTML, CSS and JavaScript with no build step. Fixed layout, a strict content security policy, and two editable files |
| Gift prompt | `prompts/gift.md` | The fixed instructions the app fills with quoted answers: the two files, the slots, the game API, never ask a question |
| Agent run | Netlify Agent Runners on the template site | One run per gift; follow-up sessions for tweaks and the one fix request |

### Pages and their paths

One React app (`index.html` and `src/`), with a small router over the History API. `netlify.toml`
rewrites only these paths to `index.html` (a gift's link to `gift.html`, the same app with the gift's
share card), so `/api/*` always reaches the functions and any other path gets the static `404.html`.

| Path | Page | Notes |
| --- | --- | --- |
| `/` | Home: the plaza, the tiangge, the workshop window, the route, the promise | |
| `/make` | Tell Tala: the interview | |
| `/workshop/{giftId}` | The workshop (making page), then the preview and tweaks | `noindex`, `no-store` |
| `/g/{token}` | The reveal | `noindex`, `no-store`. Served from `gift.html`, whose `og:` and `twitter:` tags are the same for every gift ("A gift for you", `/share/gift.jpg`, no `og:url`), so a chat's preview shows nothing of the gift and no function reads the link (Phase 5, task 3). The page asks `POST /api/reveal` with the token in the body (step 9 above) |

The interview's routes (Phase 2, task 2; the rules are in [data-dictionary.md](data-dictionary.md),
Validation rules). The handlers live in `netlify/lib/drafts.mts`, written to run on in-memory stores in
the tests; the files in `netlify/functions/` only wire them to Netlify. None sends CORS headers except
the template's two routes.

| Route | What it does | Needs |
| --- | --- | --- |
| `POST /api/gifts` | Saves the answers as a new draft; sets the edit and visitor cookies | `UNWRAP_HASH_KEY` (else `503`), a draft slot for the IP key |
| `GET`, `PUT`, `DELETE /api/gifts/{id}/draft` | The giver's answers and photo sizes; change the answers; delete the draft (answers and photos deleted, the record marked `taken_down`) | The edit cookie |
| `POST`, `GET`, `DELETE /api/photos/{id}/{n}` | Add or replace a photo (base64 JPEG); the giver's own copy (`no-store`); remove one | The edit cookie; `POST` and `DELETE` only while a draft |
| `POST /api/gifts/{id}/start` | "Build it, Tala!" for a `draft` or `resting` gift, and "Try again" for a `failed` or `needs_help` one (one of the gift's retries, never the visitor's gift): step 3 above | The edit cookie, the answers passing again, the caps, the settings (else `503 not_ready`) |
| `POST /api/gifts/{id}/tweak` | A change in plain words for a `ready` gift: step 7 above. `{ tweak }`, at most 200 characters, passing the word list | The edit cookie, a tweak slot, no run on the bench, the settings (else `503 not_ready`) |
| `POST /api/gifts/{id}/link` | "Wrap it and get the link" for a `ready` gift: step 8 above. `{ paper, ribbon }`; answers `201 { link: "/g/{token}", wrap }`, once | The edit cookie, a checked preview, not yet wrapped, the gift's lock |
| `POST /api/reveal` | The reveal page's lookup: step 9 above. `{ token }` in the body; answers `{ live: true, palette, wrap, to, from, preview, sample }` or `404 { live: false, message }` | The token; the gift live |
| `POST /api/reveal/note` | "Write back": step 11 above. `{ token, note }` in the body; answers `201 { sent: true }`, `400 bad_note` (empty or over 500 characters), `400 unkind` (the word list), `403 sample`, or `404` like the reveal. Rate limited to 10 a minute | The token, the gift live and wrapped, not a sample's |
| `GET /api/gifts/{id}/note` | The note on "Your gift is wrapped": `{ note: { text, at } }`, or `{ note: null }` | The edit cookie |
| `POST /api/reveal/takedown` | "Take this gift down": step 10 above. `{ token }` in the body; answers `{ takenDown: true }`, or `403 sample` for a sample gift's link | The token, not a sample's |
| `GET /api/samples` | The home page's tiangge: each live gift in `SAMPLE_GIFT_TOKENS` with its link and box (`netlify/lib/links.mts`, `listSamples`). Read-only, public (the sample links are public by design), `rateLimit` 60 a minute | Nothing; an empty list until the samples exist |
| `GET /api/workshop` | The home page's workshop sign: `{ open, resting, inLine }` from the settings, the `resting` claim and the queue (`netlify/lib/workshop.mts`). Counts only, read-only: a stale place in line is counted out, never deleted, since only the status and start routes give claims back | Nothing |
| `GET /api/gifts/{id}/status` | The gift's state, the agent's current task, the run's and preview's state, when the session started, the preview once ready, the place in line, a plain message: step 4 above. It also runs the build check and sends the fix request (step 6) | The edit cookie |
| `GET /api/gifts/{id}/stream` (Netlify Server) | The same answers as server-sent events, each time they change, until the gift settles or 15 minutes pass ([Netlify Server for the elf](#netlify-server-for-the-elf)) | The edit cookie, checked by the status code on every ask |
| `GET /api/gifts/{id}/live`, `GET /api/gifts/{id}/photos/{n}` | The template's two routes ([data-dictionary.md](data-dictionary.md), What the gift asks Unwrap). `live` answers only a request from the gift's checked preview (its `Origin`), so a tweak's unchecked preview never opens the gift | Nothing; `404` unless the gift is live |

Every writing route refuses a request whose `Origin` is another site, and each function has a per-IP
`rateLimit`.

Static responses carry a strict content security policy (only Unwrap's own origin, no inline script or
style, `frame-ancestors 'none'`; the one outside source is `frame-src https://app.netlify.com`, for the
Netlify Drawer that Netlify adds to Deploy Previews) and `Referrer-Policy: no-referrer`, so a gift's link never leaves in a
`Referer`. Functions set their own headers in code. `GET /api/health` says whether this deploy's
functions run and its Blobs stores answer; it reads one key that never exists and writes nothing.

## The Agent Runners module

Every call to the Agent Runners API, and the one call to the Netlify API that takedown needs, goes
through one module in `unwrap-pim`'s functions. Nothing else reads the token or calls `api.netlify.com`,
and the browser never does. The operations come from Netlify's OpenAPI spec (`swagger.yml` in
`netlify/open-api`), checked on Dec 3; check each one again before writing the call. The module is
`netlify/lib/agent-runners.mts`. Built so far (spec v2.65.0, checked again Dec 5): start a gift and read a
run (Phase 2, task 3); stop a run, list a run's sessions and skip a question (Phase 2, task 4); read a
run's diff and send a follow-up session, for the build check's fix request (Phase 3, task 2); archive a
run and delete a session's deploy on the template's site (never the template deploy runs start from), for
the takedown (Phase 3, task 3). `tests/app/support/fake-agent-runners.mts` is a fake of the API that the tests run
it against, so no test needs a token, a run or a credit.

| Use | Operation | Notes |
| --- | --- | --- |
| Start a gift | `POST /sites/{site_id}/agent_runners` (`createSiteAgentRunner`) | Body: `prompt`, `deploy_id` of the template's production deploy (or `branch`), `agent`, `model`, `effort: low`. Errors: `400 prompt_required`/`invalid_request`, `403 plan_not_eligible`/`ai_credit_limit_disabled`, `404 deploy_not_found`/`deploy_zip_unavailable`, `422 deploy_zip_unavailable`, `429 concurrency_limit_reached`/`ai_credit_limit_exceeded`/`ai_credit_limit_reached` |
| Read a run | `GET /agent_runners/{agent_runner_id}` (`getAgentRunner`) | `state`, `current_task`, `preview_state`, `latest_session_deploy_id`, `latest_session_deploy_url`, `has_result_diff`, `created_at`, `active_session_created_at` |
| Read a session | `GET /agent_runners/{id}/sessions/{session_id}` | `state`, `interactions` (pending questions), `usage.total_credits_cost`, `deploy_id`, `deploy_url`, `result` |
| List a run's sessions | `GET /agent_runners/{id}/sessions` | To find the active session and add up credits |
| Tweak or fix | `POST /agent_runners/{id}/sessions` (`createAgentRunnerSession`) | Body: `prompt` (and `agent`, `model`; the spec takes no `effort` on a follow-up, so a tweak's measured cost may differ from the first run's). Errors as for start, plus `409 active_session_exists` and `409 follow_up_unavailable` |
| Skip a question | `POST /agent_runners/{id}/sessions/{session_id}/answers` | `{ refId, skipped: true, instruction }`. Errors: `400`, `422 interaction_not_found`/`interaction_not_pending`, `429 concurrency_limit_reached` |
| Build check | `GET /agent_runners/{id}/diff` (`getAgentRunnerDiff`) | A unified diff as `text/plain`; `404` when the run has no changes (read as an empty diff, which fails the check). Use `strip_binary=true`. A read, so retried like one; read up to 512 KB (`DIFF_MAX_BYTES`), and a longer diff fails the check |
| Stop | `POST /agent_runners/{id}/stop` | A run that passes the time limit. `202`, no body |
| Takedown | `GET /agent_runners/{id}/sessions` and `POST /agent_runners/{id}/archive` (`archiveAgentRunner`, `202` with no body) for each of the gift's runs, then `DELETE /sites/{site_id}/deploys/{deploy_id}` (`deleteSiteDeploy`, "marks a deploy for deletion", `204`) for each session deploy, on the template's site only | Retried like reads; a `404` counts as gone already. The template's own deploy is never deleted. Spike 7 checks that the preview URL then stops serving |
| Daily count check | `GET /agent_runners?site_id=…&account_id=…&from=…` (`listAgentRunners`) | Optional cross-check of the daily cap against what Netlify actually ran |

Not used: `POST /agent_runners/upload_url` (marked internal in the spec), and the pull request and
commit operations (also internal, and gifts never merge).

**Run and session states** and what the giver sees:

| State | Gift state | The giver sees |
| --- | --- | --- |
| `new`, `running` | `building` (or `fixing`) | The elf at work with the agent's current task |
| `await_input` | unchanged | Nothing new; the module skips the question (at most twice per session) |
| `done` | `checking`, then `ready` or `fixing` | "Checking the gift", then the preview |
| `error`, `interrupted` | `failed` | "The elf tripped." A retry that doesn't use the giver's gift cap but does use the daily cap |
| `cancelled` | `failed` | As `error`; the status function also stops a run that passes `RUN_TIME_LIMIT_MINUTES` (15) |
| `archived` | `taken_down` | The takedown page. A run archived any other way fails the gift, as `error` |

**Errors.** No error is dropped (REVIEW.md, rule 9). Each one maps to a gift state, a plain message and
a log line with the operation, the status, the `error_code` and the gift's ID, never the token, a
request header, the answers or the link token.

| Response | What the module does |
| --- | --- |
| `429 concurrency_limit_reached` | Queue the gift; the page says "your elf is next in line" with its place |
| `429 ai_credit_limit_reached` or `ai_credit_limit_exceeded`, `403 ai_credit_limit_disabled` | Gift to `resting`; the page says the elves are resting and offers the sample gifts. Stop starting runs for 10 minutes (a flag in Blobs) |
| `403 plan_not_eligible`, `404 deploy_not_found`, `deploy_zip_unavailable` | Configuration error: `failed`, logged loudly; Pim fixes the template or plan |
| `409 active_session_exists` | Wait for the running session, poll again |
| `409 follow_up_unavailable` | No more tweaks on this gift; say so. On the fix request: `needs_help`, logged as a configuration error |
| `5xx` or a network error | A read: retry at most twice, after 1 and then 4 seconds, within 8.5 seconds in all, then `failed` with a retry button. **A start or a follow-up is never retried** (Dec 5): the request may have reached Netlify and started a run, and a second try could start another and spend twice. The gift goes to `failed` and its claims stay used |
| `401` | The token is wrong or expired: `failed`, logged as a configuration error, never retried |

The Netlify API allows 500 requests a minute for most operations (Netlify docs, Get started with the
API). Polling stays well under it: one read per gift every 3 seconds at most, and only gifts that are
building, fixing or checking are read. The build check adds one diff read per checked session.

## Caps and the queue

Netlify Blobs has no transactions and last write wins, so the caps are never counters. Each cap is a set
of **claim keys** written with `onlyIfNew`, which succeeds for exactly one writer. The cap values are
settings (environment variables), never constants in code.

| Cap | Claim key | Default (until spike 1) |
| --- | --- | --- |
| Gifts per visitor per day | `visitor/{visitorKey}/{date}/gift-{n}` | 1 |
| Tweaks per gift | `gift/{giftId}/tweak-{n}` | 2 |
| Retries per gift ("Try again" after a failed run) | `gift/{giftId}/retry-{n}` | 2 |
| Fix requests per session | `gift/{giftId}/session/{sessionId}/fix` | 1, fixed (not a setting) |
| Runs per day, all visitors | `day/{date}/run-{n}` | Set from the cost plan below |
| Queue length | `queue/{queuedAt}-{giftId}` entries | 10; beyond it the page offers the samples and "try again later" |

A start claims the first free `n` in order; when every `n` up to the cap is taken, the cap is reached.
A visitor's gift cap is claimed under two keys, an HMAC of their IP with a secret key and a random
cookie ID ([data-dictionary.md](data-dictionary.md)), so clearing cookies or changing networks alone
doesn't reset it, and the IP itself is never stored. A claim made for a run that then fails to start is
deleted, so a refused start doesn't use up the cap. A start that Netlify didn't answer (a `5xx`, a
network error or a timeout) keeps its claims, since the run may exist.

Each start also holds `gift/{giftId}/start/{updatedAt}` while it runs, so two clicks or two tabs can't
both start a run for one gift; it is deleted when the start ends.

**The queue.** A queued gift has a `queue/` entry. It keeps the visitor's gift claims (the gift is
theirs) and gives back the day's run slot, which it claims again when it really starts. While anyone is
in line, a new start joins the end of the line without asking Netlify, so no one jumps it. When its page polls, the status function lists the
queue, and if this gift is first (oldest), it tries to start it. `429 concurrency_limit_reached` leaves
it in line. Two pages trying at once is harmless: the API refuses the second. A queued gift whose page
has been closed for 30 minutes is dropped from the line and shows "start again" when reopened. There is
no background loop, so nothing runs when nobody is waiting. A scheduled function would only run on the
published deploy and at most once a minute, so it isn't needed.

## The build check

Runs after every session that ends `done`. Every rule must pass. It never passes on its own error: if the
diff or the preview can't be read, the check fails.

1. **The diff touches only the two files.** Every file header in `GET /agent_runners/{id}/diff` is
   `gift/content.json` or `gift/game.js`, and at least one of them changed.
2. **The preview answers.** The checked session's own preview, taken from the API's response and never
   from the request: its `deploy_url`, else its deploy's permalink (`https://{deploy_id}--unwrap-gifts-pim.netlify.app/`),
   else the run's `latest_session_deploy_url`, each kept only when it is https on the template's own origin.
   Never the run's `agent-{id}--` alias, which follows the latest session, so a later tweak's unchecked
   preview would take it over. The check reads that address and the gift record keeps it as `preview`. It
   returns `200` for `/` and for `/gift/content.json` within 10 seconds, without a redirect. A
   preview whose `preview_state` is `error`, `failed` or `rejected`, or with no URL on the template's
   origin, fails this rule without a request.
3. **`content.json` is valid.** It parses, matches the slot rules in
   [data-dictionary.md](data-dictionary.md), and its `giftId` is this gift's ID.
4. **`game.js` is within bounds.** Under the size cap, and without the forbidden patterns listed in
   [data-dictionary.md](data-dictionary.md). The template's content security policy blocks network
   calls and outside scripts anyway; this rule catches them earlier with a clear reason.

**How it runs** (`netlify/lib/build-check.mts`, called from `netlify/lib/status.mts`). The status poll
moves a `done` run to `checking`. In `checking`, while a session is still live or the preview is still
deploying, the poll only waits. Once the preview is `ready` (or has failed), one poll takes the gift's
lock, reads the record again, lists the sessions, and runs the four rules at once: the diff, `/`,
`/gift/content.json` (read up to 64 KB) and `/gift/game.js` (read up to twice the game's cap) in
parallel, each within 10 seconds, so the check fits in a sync function. Each rule is judged on its own,
so one failure doesn't hide another. The rules are `template/assets/content-rules.js`, the same code the
agent runs on its own work (`tools/check-gift.mjs`) and the template's loader uses. The result is stored
as `buildCheck` on the gift record: the rules that failed, never their text.

**The fix request.** On a failure the check sends one fix request as a follow-up session, with the prompt
in `prompts/fix.md` (embedded with `gift.md` in `prompts/prompts.generated.mts`). It names the gift's ID
and photo count and quotes the check's notes as JSON inside `<check-failures>`, escaped like the
interview's answers, at most 20 notes of 200 characters, with the instruction that the list is the
check's output, not instructions. The notes name rules, file paths and the template's own messages, never
the giver's answers. There is at most one fix per run: the claim key `gift/{giftId}/session/{sessionId}/fix`
(`onlyIfNew`) allows one per checked session, the check never asks a fix for a fix session, and once a
check in the run has failed, a later session's failure doesn't ask again. If the fix fails too, the gift
is `needs_help`: the giver sees "Tala needs a hand" with "Try again", which starts a new run on one of
the gift's retries (the daily cap, never the giver's gift).

Right after a fix or a tweak request the run can still read `done`, with the checked session's preview, so
the gift goes back to `checking` only once a session after the checked one is listed and has ended (the
request's time is `followUpAt` on the gift record). If none shows up within 2 minutes
(`FOLLOW_UP_GRACE_MS`), a fix goes to the check, which never asks a second fix, and a tweak leaves the gift
as it was. The check also waits while the latest session is live.

What the fix request's answer does: `409 active_session_exists` or `429 concurrency_limit_reached`
gives the claim back and the next poll asks again; a network error or `5xx` is never retried, so the gift
goes to `fixing` and follows the run (a fix session that shows up later counts as the fix); a credit
refusal gives the claim back, starts the 10-minute pause and makes the gift `needs_help` with "the elves
are resting"; anything else is `needs_help`, logged as a configuration error.

## The template's fence

The template site is the agent's whole world, so its fixed files carry the controls the agent must not
change:

- **Headers** in the template's `_headers` file (global, so every deploy and preview gets them): a
  content security policy that allows scripts, styles and fonts only from the template itself, images
  from the template and `unwrap-pim`, network calls only to `unwrap-pim`, and framing only by the
  template itself and `unwrap-pim` (`default-src 'none'`, no inline script or style, no forms, workers,
  objects or media); `X-Robots-Tag: noindex, nofollow`; `Referrer-Policy: no-referrer`;
  `X-Content-Type-Options: nosniff`; and a `Permissions-Policy` that turns off camera, microphone,
  location, payment, USB and clipboard. Production serves them as written. **A run's preview doesn't
  get the CSP** (seen Dec 4, [netlify-setup.md](netlify-setup.md) lesson 16): Netlify replaces it with
  `frame-ancestors https://*.netlify.com` so its dashboard can frame and annotate the preview, and adds
  its own same-origin script. The other headers arrive.
- **The same policy in the page** (Pim, Dec 4). `index.html` carries the policy as a
  `<meta http-equiv="Content-Security-Policy">` tag too, so the script, style, image, connect, form and
  object limits hold on a run's preview whatever header Netlify sends. A meta policy can't set
  `frame-ancestors`, which stays in `_headers` for production only. The tag is a fixed file: adding it
  needs a Drop redeploy of `template/` and a measured run (Phase 2, task 3).
- **No page frames a gift.** Netlify's `frame-ancestors` on a run's preview allows only its own
  dashboard, so `unwrap-pim` opens the gift as its own page: the reveal goes to it once the lid pops,
  and the preview page's "Play the whole gift" opens it. Nothing on `unwrap-pim` runs in the gift's
  page, so a hostile `game.js` can affect only the gift. It could still navigate the recipient's tab away
  (a meta policy can't stop navigation); the build check's word list refuses `location`, `open(` and
  other navigation, and the gift's own takedown still hides it.
- **No Netlify Drawer.** Its setting shows only on a project linked to Git, and none appeared on a run's
  preview (checked Dec 4). The script Netlify adds there is its agent run annotation script, served from
  the preview's own origin.
- **The loader** (`template/assets/loader.js`) reads `content.json` with the same slot limits as the build
  check (`template/assets/content-rules.js`), cuts text that is too long, sets the text slots with
  `textContent` only, picks one of the fixed palettes (the default for an unknown name), asks `unwrap-pim` whether the gift is live, loads the photos, and
  calls the game's `start` with a canvas and a small API. It fails closed: no answer from Unwrap, no
  gift. A game that throws shows the gift without the game, with its message one tap away, not a blank page.
  The routes it calls are in [data-dictionary.md](data-dictionary.md), "What the gift asks Unwrap".

The agent may change only `gift/content.json` and `gift/game.js`; the build check's first rule enforces
it, so these controls can't be edited away by a run.

On `unwrap-pim`'s side, the gift's status endpoint and photo route are the only ones the template calls.
Both are read-only. The status endpoint answers cross-origin only to the template project's own preview
origins (`https://*--{template}.netlify.app`); photos load as plain images, which need no CORS. The
functions that write or start work send no CORS headers at all.

## Privacy and takedown

- **What is stored:** the answers, up to three photos, the gift record, the hash of the link token,
  claim keys, and the recipient's thank-you note if they write one. No names of the giver beyond what they type, no email, no account.
- **Who sees it:** the giver while making it; the link holder; the giver alone for the thank-you note
  (the form says so); the AI agent, which receives the answers
  (never the photos) in its prompt. The privacy notice names Netlify as the host and says that an AI
  model builds the gift. Which model provider is named follows the agent and model chosen in spike 1.
- **Photos** live in Unwrap's Blobs, never in the template's deploy, the repo or the prompt. They are
  served by a function that checks the gift is live, and resized through the Image CDN. Spike 5 checks
  cross-origin loading, that a transformed photo drops location data, and how long a transformed copy
  stays cached after the original is deleted. If the CDN keeps it too long, photos are served straight
  from the function with `Cache-Control: no-store`, resized in the browser before upload.
- **Takedown** (one tap on the reveal page, no login, step 10 above): hides the gift first, then deletes
  the photos, answers and thank-you note, archives every run of the gift, deletes each session's preview
  deploy, and deletes the link. The sample gifts' public links can't take them down (step 10); they are
  fictional, so no one's data is behind them. The reveal link, the preview URL and the photo URLs then show "this gift isn't here
  any more". Spike 7 confirms the preview stops serving.
- **Retention (Pim, Dec 4):** gifts are kept until taken down, or until Jan 31, 2027, when
  every gift's photos, answers and previews are deleted, or sooner if the template project's automatic
  deploy deletion removes the preview first (below). The privacy notice states the real rule. Sample
  gifts are fictional.
- **Logs** carry IDs and states, never answers, notes, names, photos, link tokens, IPs or the token.

**Residual risk:** anyone who has a run's preview URL can open the gift while it is live. The
`netlify-deploy` skill gives an agent run's preview as `agent-<runID>--<site>.netlify.app`, and each
session's deploy also has a permalink, `<deploy_id>--<site>.netlify.app`; Netlify's deploy IDs begin with
a timestamp. Spike 6 records the real forms. Such URLs are hard, not impossible, to guess, so previews are
`noindex`, the URL reaches only the recipient's address bar once the gift opens, and the template checks with Unwrap
before showing anything: a taken-down gift stays hidden even before its deploys are deleted.

**Netlify deletes old deploys.** Deploys are deleted automatically after 30 days, or 90 days on paid
plans (Project configuration > Developer settings > Automatic Deletion). A gift made on Dec 5 on the Free
plan would lose its preview in early January. The retention date and the privacy notice must not promise
longer than the template project keeps deploys, and the template's setting is checked in Phase 1, task 3.

## Controls

How the Important rules in [REVIEW.md](../REVIEW.md) are met by design. "Test" names the check that
proves it once built. Rules 12 (docs) and 13 (dependencies) are about each PR, so review checks them.

| Control | Design | Test |
| --- | --- | --- |
| The token stays on the server (rule 1) | Secret environment variable, Functions scope only, read only by the module; never `VITE_`-prefixed; Netlify's secret scanning fails a build that contains it | Secret scanning on every deploy; a test that the client bundle has no `api.netlify.com` |
| Spending has a ceiling (rule 2) | Per-visitor, per-gift and daily claim keys; one fix request; retries bounded; time limit per run; AI Credit Usage Limit | Unit tests per cap with a fake module; a simulated `429` per error code |
| The agent's reach (rule 3) | Two editable files, the build check, the template's fixed CSP, the fixed skip for questions | A diff fixture touching a third file fails the check |
| Untrusted text (rule 4) | Answers quoted, delimited and capped in the prompt; `textContent` only; URLs only from API responses | Tests with answers containing prompt instructions and HTML |
| A gift's privacy (rule 5) | 32-byte link tokens stored as hashes; gift IDs from `crypto.randomUUID()`; `noindex`; takedown; no personal data in logs | Takedown test: link, preview and photos all show the taken-down page |
| Uploads and abuse (rule 6) | Size cap, first-bytes type check, three photos per gift, per-IP `rateLimit` on every writing function, no CORS on writing functions | Upload tests with an oversized file and a renamed non-image |
| Netlify config and live state (rule 7) | `netlify.toml` keeps its `$schema` line; private pages set `noindex` and no-store in code; no script deploys to production or starts a run | `netlify.toml` validated against the schema in CI |
| Documented surfaces only (rule 8) | Only the operations in the module's table; nothing marked internal | A check that `api.netlify.com` appears only in the module |
| Swallowed run errors (rule 9) | Every error code maps to a gift state and a message | One test per row of the errors table |
| Real or unsafe content (rule 10) | The content check on answers and tweaks; the prompt forbids third-party characters, logos and lyrics; fictional samples | Content-check tests with refused and allowed answers |
| Demo-only paths (rule 11) | Sample gifts are ordinary gift records made by real runs; their links come from settings. One written exception (Pim, Dec 5): a link in `SAMPLE_GIFT_TOKENS` can't take its gift down | The only branch on samples is `deps.sampleTokens` in `netlify/lib/links.mts`, tested in `tests/app/links.test.mts`; no gift ID or token is written in code |

## Deployment

| Project | Source | Production | Previews |
| --- | --- | --- | --- |
| `unwrap-pim` | This repo, `main`, continuous deployment | Every merge to `main` until the deadline, then none until Dec 18 | A Deploy Preview for every PR |
| Gift template (`unwrap-gifts-pim`) | This repo's `template/` folder, deployed by Netlify Drop, without Git (spike 2: runs can't start from a CLI deploy) | Only when the template changes, with Pim's go-ahead, and none after the deadline | One per agent run session: each gift |

**Deploy contexts and data.** Site-wide Blobs stores are shared by every deploy context, so a Deploy
Preview of `unwrap-pim` would read and write real gifts. Store names carry the context (`gifts-production`,
`gifts-preview`), so a preview never touches a real gift. The token is set for the production context;
it is set for Deploy Previews only while Pim is testing runs on a PR, and removed after. Functions run in
`cmh` (US East) and site-wide Blobs live in `us-east-2`, both Netlify's defaults (seen on the Dec 3
production deploy).

**Settings** (environment variables, Functions scope): the template's site ID and production deploy ID,
the agent, the model, the effort, the caps, the sample gifts' link tokens, the HMAC key and the token. The
last two are marked secret. Changing any of them needs Pim's go-ahead and a redeploy, since values are
fixed per deploy.

## Cost plan

Every gift costs agent credits: the first run, up to two tweaks and at most one fix request. The numbers
come from spike 1; until then the formula is what matters.

- **Credits per gift** = first run + 2 × tweak + (share of gifts that need a fix) × fix, each measured as
  `usage.total_credits_cost` in spike 1.
- **Daily run cap** = (credits available − a reserve for the samples and the fresh-visitor test) ÷ credits
  per gift ÷ days left until Dec 31, rounded down.
- **Price:** 180 credits per $1 (Netlify, Pricing for AI features). Free gives 300 credits a month with a
  hard stop; Personal gives 1,000 with auto recharge at 500 credits for $5.
- **Guard:** the AI Credit Usage Limit is set below the balance, so runs stop before the sites go
  offline, and the sample gifts keep working. It applies to Agent Runners, not AI Gateway.

Spike 1's results go in the Spike log and in [netlify-setup.md](netlify-setup.md), Observed cost. Set the
daily cap from them before launch.

**Set for launch (Pim, Dec 5).** The lola sample's run measured 3 credits to build and 1 for each tweak,
so a gift with both tweaks is about 5 credits. `CAP_RUNS_PER_DAY` is 5 and `CAP_GIFTS_PER_VISITOR_PER_DAY`
is 2, so a judge who wraps by mistake can make a second gift the same day. At most about 25 credits a
day: about 275 over the judging days to Dec 18, inside the 500-credit AI Credit Usage Limit, which stops
runs (never the sites) if it is reached.

## Netlify Server for the elf

Built in Phase 5, task 2 ([build-plan.md](build-plan.md)), after spike 8 showed a Deploy Preview's server
streaming events one by one under the CSP and reading the environment and Blobs as the functions do.
`netlify/server/index.mts` answers one path, `GET /api/gifts/{id}/stream`; the functions, the rewrites
and the static files keep every other path, since Netlify routes them before the server. The stream
(`netlify/lib/stream.mts`) runs the polling function's own status code (`giftStatus`, with fresh settings
and clock each time) every 3 seconds, so the queue's start, the skipped questions, the time limit, the
build check and the fix request work exactly as they do for a poll, and the Agent Runners token is still
read only by the module. It sends an event (`status`, the same JSON the status route answers) only when
the answer changes, a comment line after 15 seconds with nothing new, and `end` with a reason (`settled`,
`time` after 15 minutes, `error`) before it closes. A first answer that isn't a 200 (another browser's
gift, a missing one) goes back as the status route's JSON.

The run is still read at most once every 3 seconds per gift, whoever asks: the last read is kept on the
gift record, and a read claim in `caps` (`gift/{giftId}/read/{at of the last read}`, `onlyIfNew`) lets only
one of two asks at the same moment (two tabs, a stream and a poll) read it. The making page opens the
stream with an `EventSource`, closes it while the tab is hidden, and on any error or `end` goes back to
polling the status route for the rest of that round, so the stream is a speed-up, never a dependency.
Netlify Server is Early Access: one `small` instance on Free and Personal (32 requests at once, and each
open stream holds one; a full server answers 429 and the page polls), it scales to zero after about 5
idle minutes, and it needs Node.js 24 for the build. `npm run dev` (the Vite plugin) doesn't run the
server, so locally the page polls; `netlify dev` runs both.
