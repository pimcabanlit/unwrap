# Build plan

How Unwrap gets from an empty Netlify project to a Netlify Unwrapped Week 1 submission. It lists what is
already decided, what is still Pim's to decide, the order of work with a test for when each task is done,
the risks and their fallbacks, the judge's walkthrough and the submission checklist.

- **Submission deadline:** Mon **Dec 7, 2026, 11:59 PM Pacific** (Tue Dec 8, 3:59 PM Manila).
  **Target: submit on Mon Dec 7 by 10:00 PM Manila.** Tue Dec 8 until 3:59 PM is the buffer, not the plan.
- **Judging:** a pass/fail screen (fits the theme, meaningfully uses a featured primitive, follows the
  rules), then scoring from Dec 15 to 17, winners on Dec 18. What is judged is the last production deploy
  before the deadline. After it, **no production deploys** on either Netlify project until Dec 18, and the
  app stays **public, working and free through Dec 31**.
- **Where it stands (Dec 3):** the repo has the Claude Code and Netlify setup and the plan in `CLAUDE.md`
  (PR #1), this plan (PR #2), `REVIEW.md` and the PR template (PR #3), and the design docs listed below.
  `unwrap-pim` exists with no app code and builds Deploy Previews again, since Pim linked the GitHub
  account under Git contributors. The team is on the Free plan with team login on every deploy. The
  gift template site does not exist yet, and no agent run has been started.

What Unwrap is and why is in [concept.md](concept.md); how it fits together, the Agent Runners module,
caps, the build check and the cost plan in [architecture.md](architecture.md); the data contract and the
template's two editable files in [data-dictionary.md](data-dictionary.md); the Netlify setup in
[netlify-setup.md](netlify-setup.md); every hackathon rule against its status in
[requirements-map.md](requirements-map.md). The guardrails and the Agent Runner rules are in
[CLAUDE.md](../CLAUDE.md); how it looks, sounds and moves in [look-and-feel.md](look-and-feel.md). This
plan is the order of work. Update a task's status in the same PR that finishes it.

## Decisions already made

| Topic | Decision |
| --- | --- |
| Name | **Unwrap** |
| Track and theme | Track 1, **Gifting** |
| Featured primitive | **Netlify Agent Runners** powers the core feature: every gift is an agent run. Netlify Server is an optional second primitive, streaming the elf (Phase 5, task 2) |
| Concept (Dec 3) | The gift is software: a memory interview, an agent run that builds a small site or mini-game about the recipient, plain-words tweaks, and a private link that opens with an unwrapping animation |
| Two projects (Dec 3) | `unwrap-pim` is the app. A separate **gift template site** is what the agent edits. Each gift is one run on it and lives on that run's Deploy Preview, so no gift ever changes the template's production deploy |
| Runtime API (Dec 3, PR #1) | The app's server code calls the public Agent Runners API with a Netlify token stored only as a secret environment variable that Pim sets. Claude's own work still uses the documented CLI only |
| Commits (Dec 3) | Authored as Pim with the Claude co-author trailer. The Free plan builds private-repo commits from one linked Git contributor only |
| Runs need a yes (Dec 3) | Every run Claude starts, including test runs, needs Pim's go-ahead with the agent and model named |
| Reveal (Pim, Dec 4) | Netlify serves a run's preview with its own `frame-ancestors https://*.netlify.com` in place of the template's CSP ([netlify-setup.md](netlify-setup.md) lesson 16), so no page on `unwrap-pim` can frame a gift. The reveal plays the unwrapping on `unwrap-pim`, then opens the gift's preview as its own page, and the template carries its CSP as a `<meta>` tag as well ([architecture.md](architecture.md), The template's fence). Chosen over `unwrap-pim` proxying the preview's files |
| Credits until Jan 2 (Pim, Dec 5) | The team used its 300-credit monthly allowance on Dec 5, about 250 of it on production deploys (15 credits each, one per merge to `main`) and 27 on the Dec 4 spike runs. Netlify paused production deploys and Agent Runners until the allowance resets. Pim first chose to stay on Free until Jan 2, then decided the same day to move to Personal (next row), which was done at 12:03 PM Manila and lifted the pause. Work goes on against fakes and on free Deploy Previews, and every ask to merge says what the merge costs ([netlify-setup.md](netlify-setup.md) lesson 23) |
| Personal before launch (Pim, Dec 5) | Pim will move the team to **Personal** ($9 a month, 1,000 credits) once the phases are built, so the final production deploy of both projects, the template's Drop redeploy and the two sample runs happen before the deadline. Until then nothing spends: work goes on against fakes and on free Deploy Previews. The launch steps after the move take a few hours with checks between them, so the target is to subscribe by **Mon Dec 7, 9:00 AM Manila** (Phase 6). **Done early: Pim subscribed on Sat Dec 5, 12:03 PM Manila**, which lifted the pause, and set the AI Credit Usage Limit at 500 of the 1,000 credits. From then on every merge to `main` is a 15-credit production deploy |
| Sample gifts stay up (Pim, Dec 5) | A sample gift's link can't take it down: every visitor holds it, so one tap would empty the tiangge for everyone until Dec 18 (no production deploy may replace it), and a sample is fictional, so its takedown protects no one. The links in `SAMPLE_GIFT_TOKENS` answer `403 sample` to a takedown and the reveal shows a line instead of the button. It is REVIEW.md rule 11's one written exception |
| Stretch phase (Pim, Dec 5) | Phases 1 to 4 were built a day early, so the stretch goals get a phase of their own before launch: **Phase 5, Sat Dec 5 to the feature freeze at the end of Sun Dec 6**, built against fakes and free Deploy Previews, each goal its own PR and cut in a set order if time runs short. Launch and submission becomes Phase 6. The stretch PRs merge before the move to Personal, while a merge still costs nothing |
| Thank-you notes' route (Pim, Dec 5) | A note goes through the app's own route, `POST /api/reveal/note`, into Blobs, as the takedown works, **not Netlify Forms**. Forms are not a featured primitive, so they add nothing to the judging, and they would keep a second copy of a private note in the team's Forms dashboard that a takedown must delete through the API and the privacy notice must explain. The own route keeps one copy, which the takedown already deletes |
| Look and feel (Dec 3) | A Filipino barrio on Christmas Eve night: Tala the elf, the workshop, a countdown to Noche Buena, sound on by default once the browser allows it (Pim, Dec 5; it was off by default until then), a game at every wait, pull-the-ribbon reveal. Inspired by what keeps people on Google's Santa Tracker, with nothing copied from it. Every page follows [look-and-feel.md](look-and-feel.md); its mockup, [mockup/index.html](mockup/index.html), is the reference |

## Open decisions (Pim)

Each one blocks the task named in "Needed by". The recommendation is what this plan assumes until Pim
decides.

| Decision | Options | Recommendation | Needed by |
| --- | --- | --- | --- |
| Netlify plan | Stay on Free (1 active run, 300 credits a month with a hard stop) or move to Personal (3 active runs, 1,000 credits, auto recharge at 500 credits for $5) | **Personal.** 300 credits is about $1.67 of model use, and Netlify's docs warn one prompt can use most of it on Free. **Pim, Dec 4: stay on Free for now.** The spikes run on the cheapest models, as few runs as answer the questions, and the plan is decided again from spike 1's credits. **Pim, Dec 5: Personal once the phases are built** (Decisions already made) | Phase 1, task 4 |
| AI Credit Usage Limit | A team cap on Agent Runner inference credits | **On**, set below the balance, so runs stop before the sites do. It doesn't cap AI Gateway. **Set Dec 5: 500 credits** (Pim) | Phase 1, task 4 |
| Template site source | Connected to GitHub (its own repo) or deployed without Git from this repo's `template/` folder with the CLI (runs start from its production deploy) | **Without Git first.** Gift runs then make no branches and skip the contributor check. Connect it to GitHub only if spike 2 fails. **Settled Dec 4 (spike 2):** without Git, deployed by Netlify Drop; a `netlify deploy` can't be a run's starting point | Phase 1, task 3 |
| Agent and model | Claude, Codex, Antigravity, Muse or OpenCode, each with its model and effort | The cheapest that passes the build check in the cost spike. **Pim, Dec 4: Claude `claude-haiku-5-5`** (4 credits a gift in spike 1; Codex `gpt-6-luna` was 2 credits but missed the joke and hardcoded names). Effort `low` once the API can set it | Phase 2, task 3 |
| App stack | Any framework the Netlify Vite plugin supports | **Vite and React** for the app (Pim, Dec 4), **Netlify Functions** for the API, **Netlify Blobs** for gifts and photos. The template is plain HTML, CSS and JavaScript with **no build step**, so runs are short and previews build in seconds | Phase 2, task 1 |

## Phases

Each task has a **Done when** line: the check that proves it, not a description of the work. A phase is
done when every task in it is. Days are Manila time. Anything that starts an agent run, sets an
environment variable or deploys to production waits for Pim's go-ahead (see `CLAUDE.md`).

### Phase 1: Foundations and the cost spike (Thu Dec 3)

**Status (Dec 4, afternoon):** tasks 1 and 2 are done (PR #6 for the template and the gift prompt). Task 3
is done: `unwrap-gifts-pim` exists, serves the template from a Netlify Drop deploy, and its production and
previews are public (Dec 4; a run's preview answers logged out). Task 4: spikes 1, 2, 3 and 6 are answered in the Spike log (three runs, 11 credits on the run
cards); spikes 4, 5 and 7 need the function and the token, so they move to Phase 2, task 3. The agent and
model are chosen: Claude `claude-haiku-5-5` (Pim, Dec 4).

1. **Docs and decisions.** This plan, `REVIEW.md` and the PR template, and the design docs (concept,
   architecture, data dictionary, Netlify setup, requirements map, look and feel), reviewed and merged,
   with `CLAUDE.md` pointing to them.
   Done when: the PRs are merged and `CLAUDE.md` lists the docs as the source of truth.
2. **Gift template site.** A static site with fixed slots and one bounded component. The agent may edit
   only `gift/content.json` (the recipient's name, a title, a message, captions, a song title, colours)
   and `gift/game.js` (one small game or animation, drawn in a given element, with a given API for
   photos and a "won" callback). Everything else (layout, fonts, the photo frames, the footer) is fixed.
   Photos are not in the site: it loads them at run time from Unwrap by the gift's ID (spike 5), and it
   hides the gift when Unwrap says it was taken down. It lives in this repo under `template/`. The gift
   prompt, `prompts/gift.md`, tells the agent which files it may edit and never to ask a question.
   Its fixed layout is the mockup's gift page ([look-and-feel.md](look-and-feel.md), The gift): title,
   photo ring and caption, the game, then the giver's letter, which unfolds on a win or on "Just open the
   message".
   Done when: served locally, it shows a sample gift built from a sample `content.json` and `game.js`, at
   375px and 1280px wide, with no console errors.
   **Done (Dec 4).** `node scripts/check-template.mjs` serves the template with Unwrap's two routes faked
   and opens it in Chromium: the Lola sample at 375px and 1280px, played to a win by keyboard and by
   touch, with no console errors; the starter gift; three photos; reduced motion; hostile content (HTML
   and URLs shown as plain text, a 2,000-character message cut to 600, no sideways scroll); a game that throws at once and one
   that throws later (the letter opens); a taken-down gift; Unwrap not answering; and the CSP blocking a
   fetch to another origin. 13 of 13 pass. `node --test tests/*.test.mjs` holds the content rules, the
   palettes' contrast and the gift prompt to this plan's data dictionary (21 of 21 pass).
3. **Template project on Netlify.** Created on Pim's team, deployed to production from `template/` with
   Pim's go-ahead (or linked to GitHub, as the open decision settles), with production and preview
   visibility set to public.
   Done when: the production URL opens in a logged-out browser, and a preview URL does once spike 1 has
   made one.
   **Done (Dec 4).** Both answer `200` logged out; production serves the template's headers. A run's
   preview gets Netlify's CSP in place of the template's, so the reveal opens the gift as its own page
   (Decisions already made, Reveal).
4. **Spikes.** Answer each question in the Spike log at the end of this file, with what was run. Runs
   need Pim's go-ahead and the plan decision. Spikes 1 to 3 use the CLI (`netlify agents:create
   --project <template>`); spikes 4 and 7 run from a function with the token Pim sets.
   1. **Cost per run.** The gift prompt (`prompts/gift.md`) on 2 or 3 agent and model pairs at low
      effort, on the template. Record each session's `usage.total_credits_cost`, the time to `done`,
      and whether the preview passes the build check's rules (Phase 3, task 2), checked by hand.
   2. **Starting point.** Does a run started from the template's production deploy (`deploy_id`) work
      without Git, and does its preview build?
   3. **Questions.** Does the agent pause in `await_input`? Does a "never ask, decide and note it" line
      in the prompt prevent it, and does skipping through the answers endpoint resume the run?
   4. **From a function.** Can a Netlify Function start a run on the template with
      `POST /sites/{site_id}/agent_runners` and the secret token, and which error comes back when the
      team's run limit is reached (`429 concurrency_limit_reached`)?
   5. **Photos.** Confirm the template can load photos from Unwrap's Blobs through the Image CDN, cross
      origin, and that a transformed photo carries no location data. Don't depend on the upload URL
      endpoint: the OpenAPI spec marks it internal.
   6. **Previews.** Does a run's preview open logged out, does it send a `noindex` header, and what form
      do its URLs take (`agent-<runID>--<site>` and the session deploy's permalink)?
   7. **Takedown.** After archiving a run and deleting its session deploys (`deleteDeploy`), do the
      preview URLs stop serving the gift? Does a photo's Image CDN URL stop serving once its blob is
      deleted, and how long does a cached copy last?
   Done when: every question has an answer and a date in the Spike log, and the agent and model are
   chosen.
   **What the CLI can't do (Netlify CLI 27.22 and 27.23, checked Dec 4).** `netlify agents:create` takes
   `--agent` (`claude`, `codex`, `antigravity`), `--model`, `--branch` and `--prompt`, but no effort and
   no `deploy_id`: on a project without Git it starts from the latest production deploy, at the agent's
   default effort. `netlify agents:show --json` has no credits and no preview URL, so spike 1 read them
   from the run's detail view in the Netlify UI. Spike 1 therefore measured at the default effort, and the
   function in spike 4 measures `effort: "low"` through the API. A run can't start from a CLI deploy (spike
   2), so the template is deployed by Netlify Drop.

### Phase 2: The gift loop (Fri Dec 4)

1. **App skeleton.** The stack above on `unwrap-pim`: a home page, the interview, a "making" page and the
   reveal page, a Blobs store for gifts, and Deploy Previews on every PR. The look's base comes first:
   the colour tokens, the four self-hosted fonts, the top bar (logo, countdown, sound, behind the
   scenes) and the night barrio on home ([look-and-feel.md](look-and-feel.md)).
   Done when: a PR's Deploy Preview shows each page with placeholder content inside the barrio's frame
   and top bar, at 375px and 1280px.
   **Built (Dec 5), checked on its Deploy Preview before merging.** Vite 8 and React 19, TypeScript 6 (7's
   native compiler breaks the Netlify Vite plugin, lesson 18 in netlify-setup.md). Home (plaza, tiangge with
   both stalls "Opening soon", workshop window with no queue numbers until the queue is real, jeepney
   route, promise), `/make`, `/workshop` and `/g/{token}` as placeholders, the top bar and the behind-the-
   scenes drawer; the `gifts` record and context-named stores in `netlify/lib/`; `GET /api/health`.
   `npm run check` (types, 38 tests, build) passes; the pages were checked in Chromium at 375px and
   1280px with no console errors, no sideways scroll and reduced motion.
2. **Memory interview.** Tala's chat: short questions, one at a time (their name and who they are to you,
   an inside joke, a place, a song title, what the gift should feel like, a closing message; the fields
   and caps are in [data-dictionary.md](data-dictionary.md)) and up to three photos, saved to Blobs. A
   plain notice says what is stored, that the answers go to an AI agent to build the gift, and how to
   delete it. Photos are resized in the browser before upload and served through the Image CDN. Tala's
   replies are fixed lines in code, and the memory box counts the answers.
   Done when: a filled interview saves a draft, the review step shows it back, and a photo over the size
   cap or of the wrong type is refused with a readable message.
   **Built (Dec 5), checked on its Deploy Preview before merging.** The notice comes first (what is
   stored, Claude by Anthropic reads the answers, photos stay in Unwrap, the private link, takedown,
   deleted by Jan 31, 2027 at the latest, the two cookies). Tala asks the eight questions one at a time
   with fixed lines; caps show as you type; lists are chips; an unkind answer gets "Let's keep this one
   kind" before it is kept. The answers are saved as a draft, then up to three photos (resized to
   1,600 px JPEG in the browser; the server takes JPEG only and strips its metadata), then the review step
   reads the draft back from Unwrap, with each answer changeable and the draft deletable. "Build it,
   Tala!" waits for task 3. The template's two routes answer for a `ready` gift only. Locally in
   Chromium at 375px and 1280px: the whole interview, a 320-character answer refused, a text file named
   `.jpg` and a 41 MB file refused in Tala's words, a 4 MB+ upload refused by the API, a reload finding
   the draft again, and the draft deleted.
3. **Start a run.** A server function fills `prompts/gift.md` from the answers and the gift's ID, starts a
   run on the template with the chosen agent and model, and stores the run ID with the gift. The token
   never reaches the browser. Before it, the template's `index.html` gets its CSP as a `<meta>` tag
   (Decisions already made, Reveal) and is redeployed by Drop with Pim's go-ahead, so every gift run
   starts from a template that carries it; this task's first run is that change's measured run.
   Done when: with Pim's go-ahead, one click starts a run, the gift record holds its ID and state, and the
   run's preview enforces the meta policy (a fetch to another origin is blocked there).
   **Built against a fake (Dec 5); the Done when test waits for Pim's go-ahead.** Pim asked to hold off
   on credits, so no run has started. Built: the Agent Runners module (`netlify/lib/agent-runners.mts`:
   start and read a run, every error code mapped, reads retried at most twice, a start never retried),
   the caps and the queue as claim keys (`netlify/lib/caps.mts`), the credit pause, and
   `POST /api/gifts/{id}/start` (`netlify/lib/start.mts`), which checks the answers again with the word
   list and fills the prompt; "Build it, Tala!" on the review step calls it and goes to the workshop. All
   of it is tested against a fake of the API (`tests/app/support/fake-agent-runners.mts`). The template's
   two pages carry the CSP as a `<meta>` tag, and `scripts/check-template.mjs` serves them with a
   preview's CSP header to show the tag alone blocks another origin and inline script. Still to do, each
   with Pim's go-ahead: the token and the settings on `unwrap-pim`, the Drop redeploy of `template/`, and
   the measured first run (Claude `claude-haiku-5-5`, low effort, about 4 credits).
4. **The elf at work.** The making page is the workshop. It polls the run through a function every few
   seconds and shows the agent's `current_task` in Tala's bubble, the state, and when `preview_state` is
   `ready`, the preview. The stations light only from real signals (look-and-feel.md, Making), and the
   catch-the-parols game fills the wait.
   A run in `await_input` is skipped with "decide yourself" so it doesn't hold the team's slot.
   Done when: a run is followed from `new` to `done` with the preview shown, and a stopped or failed run
   shows a plain message and a way to try again.
   **Built against a fake (Dec 5); the Done when test waits for Pim's go-ahead and the first run.**
   `GET /api/gifts/{id}/status` (`netlify/lib/status.mts`) reads the run at most every 3 seconds per gift,
   moves a queued gift to the bench when it is first in line, skips a question with the fixed instruction
   at most twice per session (a third stops the run), stops a run past `RUN_TIME_LIMIT_MINUTES`, and moves
   `done` to `checking` and a failed run to `failed`. "Try again" starts a new run on one of the gift's two
   retries, never the visitor's gift. The making page (`src/pages/Workshop.tsx`) asks every 5 seconds,
   then 15, not while hidden; Tala's bubble is the current task as text; the stations light from
   `src/lib/stations.ts` (the run's state, a fixed keyword list, the gift's state) and never go out; the
   parols game is under them. Tested against the fake (the module's stop, sessions and skip calls, every
   status outcome, the stations' rules), and checked in Chromium at 375px and 1280px, with and without
   reduced motion, against mocked status answers. One change to the Done when: the preview's link shows
   once the gift is `ready`, because the template opens only a gift that passed the build check (Phase 3,
   task 2).

### Phase 3: Preview, tweaks and the reveal (Sat Dec 5)

1. **Plain-words tweaks.** The giver writes a change ("make it snow", "use her nickname"); a function starts
   a follow-up session on the same run. A `409 active_session_exists` waits for the running session.
   Done when: a tweak changes the gift, the new preview loads, and the third tweak is refused by the cap.
   **Built against a fake (Dec 5); the Done when test on a real run waits until Agent Runners are back
   (Jan 2) and Pim's go-ahead.** `POST /api/gifts/{id}/tweak` (`netlify/lib/tweak.mts`) sends a change of
   at most 200 characters, checked with the word list, as a follow-up session (`prompts/tweak.md`, the
   change quoted as data), two per gift (`CAP_TWEAKS_PER_GIFT`). The status route waits for the tweak's
   own session, then checks it like any session. The gift stays live on its last checked preview while a
   tweak runs, and a tweak that fails leaves it as it was, taking no more tweaks. The workshop's ready
   screen is the tweak bench (coins, ideas, the box, "Play the whole gift"); "Wrap it up" comes with task
   3. Tested against the fake (the change quoted and escaped, the gift live only from its checked preview,
   the stale `done`, the third tweak refused, each refusal, every answer the API can give, a tweak that
   fails its check and its fix, errors, or never shows up) and checked in Chromium at 375px and 1280px
   against mocked answers.
2. **Build check.** After each session, a function reads the run's diff and its preview: only
   `gift/content.json` and `gift/game.js` changed, the preview answers, `content.json` parses and fills
   every required slot. On a failure it sends one automatic fix request, then stops.
   `checkDiffFiles`, `checkContent` and `checkGameSource` in `template/assets/content-rules.js` are its
   rules, written and tested in Phase 1, task 2.
   Done when: a deliberately broken gift gets one fix request and either passes or shows "the elf needs a
   hand" with a retry, and a diff that touches another file fails the check.
   **Built against a fake (Dec 5); the Done when test on a real run waits until Agent Runners are back
   (Jan 2, Pim's decision below) and Pim's go-ahead.** `netlify/lib/build-check.mts` runs the four rules
   from `GET /api/gifts/{id}/status` once the run is `done` and its preview is ready: the diff
   (`getAgentRunnerDiff`, at most 512 KB), and `/`, `gift/content.json` and `gift/game.js` from the
   preview on the template's own origin, in parallel, 10 seconds each. It never passes on its own error.
   A failure sends one fix request (`prompts/fix.md`, the check's notes quoted as data) as a follow-up
   session, at most one per run; a second failure is `needs_help` with "Try again". Tested against fakes
   of the API and of the preview: a diff touching `index.html`, broken content and a game using
   `document` (one fix, then `ready`), every way the check can't read what it needs, a preview that
   didn't deploy or sits on another origin (never fetched), and each answer the fix request can get
   (`409`, a timeout, `follow_up_unavailable`, a credit refusal).
3. **The reveal.** The giver picks the wrap (paper and ribbon) and gets a private link (`/g/{token}`, an
   unguessable token). It opens on the wrapped box: pull the ribbon, tear the paper, then the gift. The
   recipient can take it down in one tap, which deletes the photos and answers and hides the gift (spike
   7 decides whether its preview deploys can be deleted too). The page is `noindex`; once the lid pops the tab
   goes to the gift's preview, which can't be framed ([architecture.md](architecture.md), The template's
   fence). "Take this gift down" sits under the box.
   Done when: on a phone, logged out, the link opens the box in the chosen wrap, the ribbon and the tear
   work by touch and by keyboard, and the gift opens; and after a takedown the link, the gift's preview
   URL and the photo URLs all show a plain "this gift was taken down".
   **Built against a fake (Dec 5); the Done when test on a phone with a real gift waits until Agent
   Runners are back (Jan 2) and Pim's go-ahead, and spike 7 with it.** "Wrap it up" on the tweak bench
   opens the wrapping table (`src/components/WrapTable.tsx`: paper, ribbon, the tag from the answers);
   `POST /api/gifts/{id}/link` (`netlify/lib/links.mts`) stores the wrap and makes the link once, keeping
   only the token's SHA-256 in `links`; a wrapped gift takes no more tweaks. `/g/{token}`
   (`src/pages/Reveal.tsx`) sends the token to `POST /api/reveal` in the body and draws the box in the
   gift's palette: drag, tap or Enter unties the ribbon, three taps tear the paper, the lid pops and the
   tab goes to the checked preview (one "Open" button and a fade with reduced motion). "Take this gift
   down" (`POST /api/reveal/takedown`, with a confirm) hides the gift at once, deletes its photos, answers
   and link, archives every run it had and deletes each session's deploy through the Agent Runners
   module, and keeps what Netlify couldn't do on the record. Tested against in-memory stores and the
   API's fake (the token's shape and that only its hash is stored, each refusal, the reveal's answer and
   every miss answering alike, a takedown that Netlify can't finish, with no token, and one that stops
   part way and is tapped again), and checked in Chromium at 375px and 1280px, with and without reduced
   motion, against mocked answers.

### Phase 4: Guardrails and product readiness (Sun Dec 6)

**Status (Dec 5):** built against fakes and checked in Chromium, with nothing spent. Tasks 1, 2 and 4 are
done as far as code can take them; task 3's two real runs, and task 2's usage limit, wait for the move
to Personal (Decisions already made). The tasks below say what is left.

1. **Caps and the queue.** Per visitor: one gift and two tweaks. A global daily cap on runs, stored in
   Blobs. When the team's run limit is reached, the making page says "your elf is next in line" and starts
   the run when a slot frees.
   Done when: unit tests cover each cap, and a second gift started while a run is active shows its place in
   line and then starts on its own.
   **Done (Dec 5), against the fake.** Every cap has its tests (`tests/app/start.test.mts`,
   `status.test.mts`): the visitor's gift under both keys, the day's runs, two retries, two tweaks, one fix
   per session and the line's length. "Phase 4, task 1" in `status.test.mts` is this Done when: with the
   team's one run slot taken, a second gift waits first in line, its page shows the place, and once the
   slot frees its next ask starts it with no click. The home page's workshop sign now reads the real line
   (`GET /api/workshop`, `netlify/lib/workshop.mts`): "The bench opens soon" until a start could run, "The
   elves are resting" during the credit pause, then the number in line. It shows no "benches free" count,
   since Netlify gives none without listing runs.
2. **Credit protection.** The AI Credit Usage Limit is set (Pim). When a run is refused for credits
   (`429 ai_credit_limit_reached` or `ai_credit_limit_exceeded`), the app says the elves are resting and
   offers the sample gifts.
   Done when: a simulated credit refusal shows that message, and the sample gifts still open.
   **Built (Dec 5); the usage limit waits for the move to Personal.** A credit refusal (start, tweak or
   fix request) rests the gift and pauses starts for 10 minutes (Phase 2, task 3); the workshop's resting
   screen now shows sleeping Tala, "Try again" and the sample stalls themselves, and the review step offers
   "Unwrap a sample gift meanwhile" beside any refusal that waiting fixes. Checked in Chromium against a
   simulated refusal (`scripts/check-app.mjs`: `workshop-resting`, `make-review-resting`); the samples
   open from there once they exist (task 3). The AI Credit Usage Limit is Pim's setting, set after the
   move, below the new balance: **set Dec 5, 500 of 1,000 credits.**
3. **Sample gifts.** Two finished gifts, made by real runs: lola and the burnt rice cake, and one for a
   barkada. They are the two stalls in the home page's tiangge; one tap unwraps one, with no run.
   Done when: logged out, each sample unwraps from the home page in under 5 seconds.
   **Made Dec 5.** Both samples were made through the app on production in Pim's Chrome: lola at 2:37 PM
   Manila (the measured run noted below, then two tweaks) and the barkada at about 2:50 PM (parol paper, gold
   ribbon), each wrapped, and their two tokens set in `SAMPLE_GIFT_TOKENS` at 3:05 PM; the tiangge shows
   them from the next production deploy. Done when is checked after that deploy. The launch limits, set
   the same afternoon (Pim's choice): 5 runs a day and 2 gifts a visitor ([architecture.md](architecture.md),
   Cost plan). `GET /api/samples`
   (`netlify/lib/links.mts`, `listSamples`) lists each live gift in `SAMPLE_GIFT_TOKENS` with its link and
   box; the tiangge's stalls (`src/components/SampleStalls.tsx`) open its reveal with one tap and start no
   run, and a stall with no live sample says "Opening soon". A sample's link can't take it down (Decisions
   already made). Tested against in-memory stores and checked in Chromium. To make them, after the move:
   the template's Drop redeploy and the settings (Phase 2, task 3), a production deploy, then the two
   gifts made through the app from fictional answers (`prompts/examples/lola-rice-cake.json` and a barkada
   one) with drawn "photos", wrapped, and their tokens set in `SAMPLE_GIFT_TOKENS`, then one more
   production deploy so the setting is read (about 8 credits for the runs and 15 a deploy). Pim asked on
   Dec 5 for "rice cake" in place of "bibingka" everywhere, so judges read it at once; everything but
   `prompts/gift.md` changed then. The prompt's one example said bibingka until Dec 5, after the move,
   when it changed to rice cake just before the sample runs (High tier: the lola sample's run, the first
   on production with it, is its measured run). The second lola run (Dec 5, 2:17 PM, on the two-panel template)
   drew green cakes that burnt in 3 seconds: the prompt said "use only `api.palette` colours", so the
   cake took the palette's accent. Pim wrapped it before a change could fix it, and its link was lost, so
   the prompt now gives the joke's things their real colours as fixed values and sets a grandparent's
   pace (6 seconds or more to save a thing, at most two at once), and the lola sample was made again
   on Dec 5 at 2:37 PM as that change's measured run: claude, claude-haiku-5-5, 99 seconds to ready, the
   build check passed first time, golden cakes. Pim then asked for two tweaks (a faster pace, and the
   keyboard ring only after an arrow key and only on a cake), and wrapped it.
4. **States and polish.** Empty, loading and error states on every page, each in the barrio's style
   (queued, resting and needs-help each with its own Tala); mobile first; keyboard reachable; readable
   contrast; sound off until tapped; every animation has a reduced-motion version.
   Done when: every page has been opened in each state at 375px and 1280px, with a screenshot, and
   checked against [look-and-feel.md](look-and-feel.md) with reduced motion on and off.
   **Done (Dec 5), against mocked answers.** `node scripts/check-app.mjs --shots <dir>` serves the built
   app as `netlify.toml` does (its rewrites, its 404 and its CSP) and opens 34 page states (home with two,
   one and no samples, the sign's states and the API down; the interview's notice, a question, the review
   and two refusals; the workshop's 15 states; the reveal's 7; both not-found pages) at 375px and 1280px,
   with reduced motion off and on: 136 screenshots. Each must show its own words, have one `h1`, raise no
   console error, page error or CSP violation, never scroll sideways, and send the first Tab to the skip
   link. Fixed on the way: the interview, the workshop's bench and the reveal had no `h1`. Queued, resting
   and needs-help each have their own Tala now (`TalaWaiting` in `src/art/art.tsx`).

### Phase 5: Stretch goals (Sat Dec 5 to the feature freeze, end of Sun Dec 6)

Added by Pim on Dec 5, once Phases 1 to 4 were built a day early. **Plan very carefully, understand
deeply, absorb thoroughly and review/test accordingly.** The three stretch goals become tasks with a
Done when each, in the order of their value to the judging, with a spike first because Netlify Server
is Early Access and has never run on this team. The rules for this phase:

- **Off the critical path.** Each goal is its own PR and can be cut without touching the others. The app
  works the same without any of them: the making page polls, a pasted link shows the plain title, and
  the reveal has no note. A goal not merged by the feature freeze is cut, and the cut is written here.
- **Nothing spends.** Built against fakes and checked on free Deploy Previews in Pim's Chrome: no agent
  run, no production deploy and no environment variable change without Pim's go-ahead. A merge costs
  nothing while the team's credits are used up (Netlify skips the production deploy, Dec 5). After the
  move to Personal each merge is a 15-credit production deploy, so the stretch PRs were to merge **before
  Pim subscribes**. Pim subscribed early, on Sat Dec 5 at 12:03 PM Manila, so from then each merge costs
  15 credits: say so before asking Pim to merge, and batch what is left where it helps.
- **The fence stays shut.** No change to the template's files, `prompts/` or the build check: those
  need a measured run and a Drop redeploy. All of this phase is on `unwrap-pim`.
- **Cut order** if Sunday runs short: the thank-you notes first, then the share card. The live elf is
  cut last, because it is the one that adds a judged primitive (Week 1's second, Netlify Server).
- **What needs a real run** (the live elf on a real gift, a note on a real wrapped gift) is owed to Phase
  6, task 1, the first real gift after the move, with Pim's go-ahead.

1. **Spike 8: Netlify Server on this team.** Netlify Server is free during Early Access, on credit-based
   plans, one `small` instance on Free and Personal (32 requests at once, and each open stream holds
   one), scales to zero after about 5 idle minutes, and every deploy, Deploy Previews included, gets its
   own server, started by its first request. It needs **Node.js 24** for the build, and the app builds on
   22 today (`.nvmrc`, `engines`, `@types/node`). The spike answers, on a Deploy Preview:
   - Does a server deploy and answer on this team's Free plan with its credits used up?
   - Does the whole site build and pass on Node 24: the Vite build, every function, `npm run check` and
     `scripts/check-app.mjs`?
   - Does the server read Blobs and the environment as the functions do (`Netlify.env` or `process.env`)?
   - Does a `text/event-stream` answer reach the browser event by event, under the app's CSP, through
     team login, with no buffering?
   - How long is the first request's cold start, against the 20-second limit for the first byte?
   - Do the scoped rewrites and the functions keep their paths, with the server getting only its own?
   How: one PR with Node 24 and a minimal `netlify/server/index.mts` that streams a few events from one
   path, opened in Pim's Chrome. It costs nothing.
   Done when: each question has an answer and a date in the Spike log, with what was run, and a go or
   no-go for task 2. On a no-go, task 2 is cut, polling stays, and the reason goes in the Spike log and
   [requirements-map.md](requirements-map.md).
   **Done (Dec 5): go.** On PR 20's Deploy Preview the server ran on Node 24 with the credits used up,
   answered a new instance's first request in about half a second, streamed events one by one under the
   CSP and team login, and read the environment and Blobs as the functions do (Spike log, 8). The app
   now builds on Node 24 (`.nvmrc`, `engines`, `@types/node`), with `@netlify/server` 0.1.6; the spike's
   server was removed before the merge.
2. **The live elf over Netlify Server.** A stream at `GET /api/gifts/{id}/stream`, the server's only
   path, that the making page opens with an `EventSource`. It checks the request as the status route
   does, then every 3 seconds runs the **same status code** the polling function runs
   (`netlify/lib/status.mts`), so a stream drives the build check, the fix request and the queue's start
   exactly as polling does, and it sends an event only when the answer changes, with a comment line every
   15 seconds to keep the connection open. It ends when the run reaches a final state, after 15 minutes,
   or when the page closes. The 3-second read limit per gift holds across streams, polls and tabs,
   because it is kept on the gift record in Blobs, not in memory. The stream is a speed-up, never a
   dependency: on any error (429 when the 32 slots are full, 502 on a slow cold start, no server
   deployed) the page goes back to the polling it has today. The ⓘ drawer names Netlify Server on the making page, and the Agent Runners
   token is still read only through `netlify/lib/agent-runners.mts`. High tier (it polls runs and moves
   the queue): `/security-review`, and the measured run owed to Phase 6, task 1.
   Done when: tests against the fakes show that one gift, from queued to ready, sends the same states in
   the same order over a stream as by polling; that two streams and a poll on one gift never read the
   run more than once in 3 seconds; that a stream ends at `done`, `error` and `cancelled` and at 15
   minutes; and that a request without the gift's cookie is refused. `scripts/check-app.mjs` gains the
   making page on a stream and with the stream failing (it falls back to polling), at 375px and 1280px,
   reduced motion off and on. On the Deploy Preview, a draft's stream answers its first event in Pim's
   Chrome.
   **Built (Dec 5), against the fakes.** `netlify/server/index.mts` and `netlify/lib/stream.mts`; the
   making page streams first and polls on any error or end (`src/pages/Workshop.tsx`), and the ⓘ drawer
   names Netlify Server. `tests/app/stream.test.mts` holds each part of the Done when. Writing it found
   that two asks at the same moment could both read the run, since both saw the same last read: the status
   code now claims each read in `caps` first (`gift/{giftId}/read/{at}`), so of two at once only one reads,
   and a read Netlify didn't answer is tried again 3 seconds later. `scripts/check-app.mjs` adds four
   states (the stream's line with no poll, ready by the stream, a stream that ends and one that fails, each
   handing over to polling), and every older workshop state now runs with the stream answering 204, the
   fallback. The Deploy Preview check and the real run follow in its PR.
3. **A share card.** A private link pasted into Messenger, Viber, WhatsApp, iMessage or Slack previews
   as a wrapped box in the barrio at night, with "A gift for you" and "Pull the ribbon to open it": never
   a name, photo, memory or the gift's title. One static 1200 by 630 image drawn from the app's own art
   (no third-party marks), one for the home page, and `og:` and `twitter:` tags in `index.html` with
   absolute production URLs. No function reads the link: a chat's crawler gets the same static page as
   everyone, so a token never reaches a function's URL or a log, and `noindex` stays. One card for every
   gift rather than one per paper, since choosing the paper would mean reading the link's token at the
   edge. Medium tier.
   Done when: on the Deploy Preview, the tags are in the HTML of `/` and of `/g/<any token>` as served,
   before any JavaScript runs; the images are 1200 by 630 and under 300 KB; and the card is checked at
   375px and 1280px. A real chat's preview needs `unwrap-pim` public, so it is checked in Phase 6, task 2.
   **Built (Dec 5).** Two cards, `public/share/home.jpg` and `public/share/gift.jpg` (1200 by 630, about
   100 KB and 65 KB), drawn by `scripts/make-share-cards.mjs` from the app's own art and fonts.
   `index.html` holds the home page's tags between share markers; since a gift's link needs its own card
   and nothing reads the link, the build writes `gift.html`, the same page with the gift's tags and no
   `og:url` (`shared/share.ts`, emitted by `vite.config.ts`), and `netlify.toml` rewrites `/g/*` to it
   instead of `index.html`. That rewrite makes the change High tier, not Medium. `tests/app/share.test.mts`
   holds both blocks to `shared/share.ts`, the pictures' size and weight, and that the gift's block has no
   field a gift or link could fill; `scripts/check-app.mjs` now serves `netlify.toml`'s rewrites as written
   and checks every page's card at 375px and 1280px, with no `og:url` and nothing of the token in a gift
   page's head. The served HTML on the Deploy Preview follows in its PR.
4. **Thank-you notes.** The recipient writes a short note back from the reveal page, and the giver reads
   it on their own gift's page ("Your gift is wrapped", which only the giver's edit cookie opens). It
   travels through the app's own route, `POST /api/reveal/note`, into Blobs, not Netlify Forms (Pim,
   Dec 5, Decisions already made): at most 500 characters, through the
   same word list as the interview, with the link's token in the request body as for the takedown, one
   note a gift (a second replaces the first), rate limited, a line saying only the giver reads it, no
   note on a sample gift (no one would read it), and a takedown deletes it with the photos and answers.
   The gift's own page is the template's and stays as it is. High tier (link tokens, the privacy notice
   and the takedown): `/security-review`, and [data-dictionary.md](data-dictionary.md),
   [architecture.md](architecture.md) and [look-and-feel.md](look-and-feel.md) updated in the same PR.
   Done when: tests against in-memory stores show a note saved with a link's token appears on that
   gift's page for its giver and nowhere else, and is refused with a wrong token, on a sample, on a
   taken-down gift, over 500 characters and with a blocked word; a takedown deletes it; and
   `scripts/check-app.mjs` gains the note form, its sent and refused states and the giver's note, at
   375px and 1280px, reduced motion off and on. A note on a real wrapped gift is owed to Phase 6, task 1.
   **Built (Dec 5), against in-memory stores.** `netlify/lib/notes.mts` with `POST /api/reveal/note` and
   `GET /api/gifts/{id}/note` (rate limited), a `notes` store keyed by gift ID, the rules in
   `shared/note.ts`, and the takedown deleting the note. The reveal's "Write back to {giver}" sits above
   "Take this gift down" (none on a sample), and "Your gift is wrapped" shows "A note back".
   `tests/app/notes.test.mts` holds each part of the Done when, and that a note's words are never logged;
   `scripts/check-app.mjs` adds the form, sent and refused, and the giver's page with and without a note.

5. **Replay: "Watch a gift being made"** (Pim, Dec 5: judges won't appreciate the app from a sample
   alone, and a live run costs credits). A page that plays back the real run that made the lola sample:
   Tala's chat with its answers, then the workshop from the recorded status answers at their real
   spacing (played 3 times faster, and the page says so), then "Pull the ribbon" on the real sample. No
   run starts and nothing is spent. Built before the final deploy, so one production deploy carries it.
   Medium tier (a page, its tests and docs). Done when: `tests/app/replay.test.mts` holds the recording
   in order from the first answer to ready, the speed, the belt lit by the live rules and the chat built
   from `src/lib/talk.ts`, and `scripts/check-app.mjs` opens the chat, the workshop and the end at 375px
   and 1280px, reduced motion off and on.
   **Built (Dec 5).** `src/lib/replay.ts` (the recording of the run that made the lola sample, Dec 5,
   2:37 PM Manila: claude, claude-haiku-5-5, 99 seconds, the build check passed first time; the end says
   Mara asked for two changes before wrapping, as Pim did; the first run, 12:37 PM, stays in the tests), `src/pages/Replay.tsx` at
   `/workshop/replay`, a link under the home page's buttons and in the workshop band, and the cases
   `replay-chat`, `replay-workshop` and `replay-end`.

**Feature freeze: end of Sun Dec 6.** After this, only bug fixes and submission material.

### Phase 6: Launch and submission (Mon Dec 7, buffer to Tue Dec 8, 3:59 PM)

1. **Fresh-visitor test.** In a logged-out browser on a phone and a laptop, from the home page through one
   real gift (with Pim's go-ahead for the run), as a judge would. The same gift settles what Phase 5
   owes: Tala's bubble live over the stream from start to ready, and a thank-you note sent from its link
   and read on the giver's page.
   Done when: every step works with no help, and each problem found is fixed or written down.
   **Done (Dec 5, 3:10 to 3:25 PM Manila), on production after PR 34.** On Pim's phone, logged out on mobile
   data: the home page, a tiangge sample and the replay to "Pull the ribbon"; then a real gift for a made-up
   "Tito Ben" with no photo ("Tito Ben and the Midnight Liempo"): Tala's bubble changed on its own over
   the stream from start to ready, one tweak in plain words worked, and the gift was wrapped. On the laptop
   at 1280px: the link unwrapped (ribbon, paper, then the gift's two panels), a thank-you note was sent from
   it and showed on the giver's page on the phone, the home page has one `h1`, no sideways scroll and no
   console error, and a gift link answers with `X-Robots-Tag: noindex` and the gift's share card, which a
   link checker drew. No problem found. Pim's own chat app showed no preview for the link; the card is
   checked with a crawler instead.
2. **Make it public.** Production of both projects and the template's previews are public; team login is
   off for them (Pim). The template project is public since Dec 4.
   Done when: both production URLs and a gift preview open logged out, and a gift link pasted into a
   chat previews with the share card (Phase 5, task 3).
   **Done (Dec 5).** `unwrap-pim` reports no password or team login, and the fresh-visitor test opened
   it, a gift link and the gift's preview logged out; the share card is served to crawlers (task 1).
3. **Production deploy.** With Pim's go-ahead, the final production deploy of both projects.
   Done when: both are live, and the walkthrough below works on them.
   **Done (Dec 5).** `unwrap-pim` from PR 34's merge (3:05 PM Manila) and the template's Drop deploy
   `6b13a3f2f5bb17a916f33e4f` (1:41 PM) are live, and task 1 walked them. They are the judged deploys
   unless a fix needs one more before Tue Dec 8, 3:59 PM.
4. **Submit.** The form at netlify.com/unwrapped/submit, filled from the checklist below.
   Done when: the submission is confirmed, by Mon Dec 7, 10:00 PM Manila as the target.
   **Done (Dec 6).** Pim submitted at about 4:37 PM Manila and Netlify confirmed it ("Your app is in!");
   it appears on the showcase once Netlify has checked it. The primitive's field holds the Loom video
   (https://www.loom.com/share/383d477070a843549bf9b929586ab484), and the repo went public as the code link.

## Stretch goals

The stretch goals are Phase 5 (Pim, Dec 5): the live elf over Netlify Server, a share card, and
thank-you notes, in that order of work, cut in the reverse order if time runs short. Anything new that
comes up after the feature freeze waits until after Dec 18, since no production deploy may follow the
judged one.

## Risks

| Risk | Fallback |
| --- | --- |
| A run costs more credits than planned, or a visitor burns the balance | Measured on day 1; caps per visitor and per day; the AI Credit Usage Limit stops runs before sites go offline; sample gifts need no run |
| Credits run out and Netlify takes every site on the team offline | The usage limit is set below the balance; on Personal, auto recharge (500 credits for $5) is an option through Dec 31. The rules say a credit pause doesn't disqualify the entry, but it costs polish |
| Runs take minutes, which feels broken | Tala shows the agent's own current task; the catch-the-parols game fills the wait; the template is small and has no build step; low effort |
| The festive look takes more of five days than planned | Build it in layers: tokens, fonts, top bar and the barrio frame first (Phase 2, task 1), then each screen's must-haves. Cut in this order if short: the jeepney route, the tear (the ribbon alone opens the box), the waiting game, sound. Never cut: real signals, reduced motion, the privacy notice |
| The look reads as a copy of Santa Tracker | Only the ideas are borrowed (a world, a countdown, characters at work, games, sound). Every drawing is our own Filipino Christmas; REVIEW.md rule 10 reports anything copied |
| The agent's output varies or breaks the page | It edits two files only; the build check reads the diff and the preview and sends one fix request; the fixed layout never changes |
| The agent stops to ask a question and holds the team's slot | The prompt tells it never to ask; the app skips any pending question with "decide yourself" |
| The team's run limit (1 on Free, 3 on Personal) is reached by several visitors at once | The queue; a judge can unwrap a sample gift at once |
| The Agent Runners API changes (it is new) or refuses the token | Only documented, public operations; the run ID and state are stored, so a page reload resumes; a plain error with a retry |
| The broad Netlify token leaks | Stored only as a secret environment variable on `unwrap-pim`, used only in functions, never logged or sent to the browser; rotate it after Dec 31 |
| Someone uses the interview to make a hurtful or explicit gift | Gifts are private links; a takedown in one tap; a short content check on the answers before a run (a word list, or AI Gateway as a support feature) |
| Personal data in the interview and photos | A plain notice before saving; photos stay in Unwrap's Blobs, not in the deploy; takedown deletes them; nothing is shared or sold |
| Preview URLs are reachable by anyone who has them | Hard-to-guess run URLs, `noindex`, the URL shown only inside the reveal page, and the gift's content hidden after a takedown (spike 7) |
| Netlify deletes deploys after 30 days on Free (90 on paid plans), so a gift's preview disappears | The retention promise in the privacy notice is no longer than the template's deletion setting; the gift's page says when it expires |
| Netlify Server is Early Access: it may refuse this plan, change its API or start slowly | Spike 8 first, on a free Deploy Preview; the making page keeps polling as its fallback on any stream error, so the stream is never needed for a gift to work |
| Node 24, which Netlify Server needs, breaks the build or a function | Spike 8 runs `npm run check` and `scripts/check-app.mjs` on Node 24 and opens every page on the Deploy Preview; on a failure the bump is reverted and the live elf cut |
| One instance on Free and Personal holds at most 32 open streams | A full server answers 429 and the page polls instead; a stream ends at a final state or after 15 minutes, so slots free up |
| A thank-you note carries hurtful text, or more personal data | The word list, 500 characters, one note a gift, rate limits, read only by the giver, and deleted by the takedown |
| One builder, five days | Feature freeze at the end of Sun Dec 6, stretch goals included (Phase 5, cut in a set order); submit on Dec 7; the stretch goals stay off the critical path and merge before the move to Personal |

## Judge's walkthrough

No video is required. Judges open the live site, so the first two minutes have to sell it on their own.
This is the path the home page leads a judge through.

| Time | What the judge sees | What it proves |
| --- | --- | --- |
| 0:00–0:15 | The barrio at night: "Give a gift built for someone you love", the countdown to Noche Buena, two sample gifts on the tiangge's stalls and "Make a gift" | The idea in one line, and a world worth staying in |
| 0:15–1:15 | Or "Watch a gift being made": the lola sample's whole trip replayed from the real run, chat, workshop and ribbon, in about a minute, with nothing spent | The agent at work, for a judge who won't start a run |
| 0:15–0:40 | They unwrap a sample: pull the ribbon, tear the paper, then lola rescuing rice cakes from the oven, with her photo on the title screen and the letter unfolding on a win | It delights before it asks for anything |
| 0:40–1:10 | "Make a gift": Tala's chat, a few short questions and a photo, filling the memory box | Anyone can do it, with no prompting skill |
| 1:10–2:00 | The workshop: Tala's bubble shows the agent's real current task, the stations light as it works, and the catch-the-parols game fills the wait. A run takes minutes (spike 1 gives the number), so the page says how long and lets them keep exploring the samples. With Netlify Server (Phase 5), the bubble changes as the run does, over a stream. The ⓘ drawer names the primitive behind each screen | An Agent Runner is the core feature, live, with Week 1's second primitive behind the elf |
| When it's done | Their gift's preview on the tweak bench, a tweak in plain words, the wrapping, and the private link that opens on the wrapped box | Review before sending, and the recipient's view |

## Submission checklist

Submitted Dec 6, about 4:37 PM Manila.

- [x] Your name and email
- [x] App name and a one-line description
- [x] Live site URL (`https://unwrap-pim.netlify.app`, public)
- [x] Netlify team slug (`ephraim-cabanlit`)
- [x] Track 1, theme: Gifting
- [x] Primitive: Netlify Agent Runners, with a line on how Unwrap uses it
- [x] Code link (optional): this repo, public since Dec 6
- [x] Built on or after Dec 1, 2026, with commit history to show it
- [x] Public, working and free without sign-in, with sample gifts that need no run
- [x] A privacy notice for the interview and photos
- [x] No third-party trademarks, characters or music in the app or the samples
- [x] Production deploy of both projects before Tue Dec 8, 3:59 PM Manila (Dec 5)
- [ ] Then no production deploy of either project until Dec 18
- [x] Credits and the usage limit set to keep the app live through Dec 31

## Spike log

The answers to Phase 1, task 4, and Phase 5, task 1 (spike 8), with what was run.

| Spike | Date | What was run | Answer |
| --- | --- | --- | --- |
| 1. Cost per run | Dec 4 | The Lola prompt (`node scripts/fill-gift-prompt.mjs prompts/examples/lola-bibingka.json`) with `netlify agents:create --project unwrap-gifts-pim --branch main`, default effort (the CLI can't set it), from the Drop deploy `6b124a7b0af53c6fed3728d4`. Credits from each run's detail view; files fetched from the preview and checked with `node tools/check-gift.mjs --gift-id 3f0c8a2e-5b7d-4c1a-9e6f-2d4b8a7c1e90 --photos 1` | **Claude `claude-haiku-5-5`: 4 credits, 1m 43s** (run `6b124ac8b929b18fe0424f8d`): two files changed, checker OK, `game.js` 7,917 bytes, a four-oven game where a late pull still counts as "Smoky on purpose!", and the summary lists its decisions. **Codex `gpt-6-luna`: 2 credits, 1m 28s** (run `6b124bbcbd2155f9e5ef3f3c`): two files changed, checker OK, `game.js` 11,010 bytes, but smoky is the fail state (it misses the joke), the title screen hardcodes "Lola Ising" and "Mara" instead of reading `api.content`, and the summary lists no decisions. The first Haiku run (from the CLI deploy) cost 5 credits. The team balance fell 160 → 136 → 133 across the two runs, more than the cards show; Pim to check billing. **Pim chose Claude `claude-haiku-5-5` (Dec 4)**: it kept the inside joke and read names from the content, at about 4 credits a gift |
| 2. Starting point | Dec 4 | A run from the CLI production deploy (`6b1248296fe10ba088ec3f34`, `code_origin: "zip"`), then one from a Netlify Drop deploy of the same files | **A CLI deploy can't be a run's starting point.** `netlify deploy` never uploads our `netlify.toml`: it uploads one it writes from the resolved config (`hash-config.js` in CLI 27.23), with `base` and `publish` set to the local machine's absolute path, so the run's preview build failed ("resolves that under /opt/build/repo"). **A Drop deploy works:** the run starts from it with no Git (`code_origin: "netlify-git"`, `branch: main`, `base_deploy_id` the Drop deploy), and its preview builds (`preview_state: ready`) about 2 minutes after the start. Without Git, `agents:create` asks which branch to use, so it takes `--branch main` |
| 3. Questions | Dec 4 | The three runs above, watched with `netlify agents:show` every 30 seconds | **No run reached `await_input`.** With the "never ask" rule, both runs from the Drop deploy decided on their own. The blocked first run tried its question tool once (to ask for leave to edit `netlify.toml`); with no one connected, the run ended `done` with its question in the final message. The answers endpoint is untested: Phase 2's function skips any question it meets |
| 4. From a function | | Pending: needs the function and the token (Phase 2, task 3) | |
| 5. Photos | | Pending: needs Unwrap's photo route (Phase 2) | |
| 6. Previews | Dec 4 | `curl -sI` on both runs' preview URLs and session deploy permalinks | **URL forms:** `agent-<run id>--unwrap-gifts-pim.netlify.app` (the run's latest preview) and `<session deploy id>--unwrap-gifts-pim.netlify.app` (`latest_session_deploy_id` in `agents:show`). The CLI shows neither URL; the API's `latest_session_deploy_url` will. Both answered `401` while team login was on. **Public since Dec 4:** both forms answer `200` logged out with the template's `X-Robots-Tag`, `Referrer-Policy`, `Permissions-Policy` and `nosniff`, but Netlify replaces the CSP with `frame-ancestors https://*.netlify.com` and adds its annotation script (`/.netlify/scripts/ar`), so `unwrap-pim` can't frame a preview; the reveal opens it as its own page (Decisions already made, Reveal) |
| 7. Takedown | | Pending: needs the token and a real gift run (after the move to Personal). The takedown is built (Phase 3, task 3) and tested against the API's fake: it archives the runs and deletes each session deploy with `deleteSiteDeploy`; the spike checks that the preview URL then stops serving | |
| 8. Netlify Server | Dec 5 | PR 20's Deploy Preview, built on Node 24 (`.nvmrc` 24; the server ran Node v24.22.3) with the team's credits used up. A throwaway `netlify/server/index.mts`, removed before the merge, answered `GET /api/spike/stream` with yes-or-no facts and five events a second apart, opened in Pim's Chrome with `fetch` and with an `EventSource` | **Go for task 2.** The server deployed and ran on the Free plan with no credits left. The first request met a new instance (57 ms old) and got its headers in 516 ms, well inside the 20-second limit. The events arrived a second apart, as written, so nothing buffers them, and an `EventSource` under the app's CSP (`connect-src 'self'`) and team login got every event and the end; a second stream reused the instance. The server read the environment through both `Netlify.env` and `process.env`, and opened the deploy context's Blobs store through `netlify/lib/stores.mts`, so it can share the functions' code. `/api/samples`, `/api/workshop`, a function's 404, `/make`, `/g/*` and `/workshop/*` answered as before, and nothing outside the server's `path` reached it. On Node 24.23.0, `npm run check` (132 tests and the build) and `scripts/check-app.mjs` (136 of 136) pass. Not measured: a start after the instance has slept, and 429 at 32 open streams; task 2 falls back to polling on both |

## Sources

Checked on Dec 3, 2026, and for Phase 5 on Dec 5, 2026.

- The hackathon facts, Official rules and Resources files in the project.
- Netlify's OpenAPI spec, `swagger.yml` in `netlify/open-api`: the agent run, session, answers and diff
  operations, their fields (`current_task`, `preview_state`, `latest_session_deploy_url`,
  `usage.total_credits_cost`) and error codes; the upload URL endpoint is marked internal.
- Netlify docs: Agent Runners overview; Make changes with Agent Runners (run limits per plan); Manage AI
  features (AI Credit Usage Limit); Pricing for AI features (180 credits per $1); Credit-based pricing
  plans; Project visibility (previews stay private unless changed); Netlify Server (Early Access limits);
  Get started with the API (500 requests a minute); Rate limiting; Environment variables and Secrets
  Controller.
- Netlify skills through `get-netlify-coding-context`: `netlify-blobs`, `netlify-image-cdn` (user
  uploads), `netlify-functions`, `netlify-caching`, `netlify-deploy` (agent run preview URLs, automatic
  deploy deletion, `noindex` on previews).
- For Phase 5 (Dec 5): the `netlify-server` and `netlify-forms` skills through `get-netlify-coding-context`;
  Netlify docs: Server (Early Access: credit-based plans, one instance on Free and Personal, scale to
  zero), Server get started (Node.js 24 for the build, CLI 27.17 or later, a server per Deploy Preview),
  Server real-time (Server-Sent Events take one of an instance's requests), Trigger functions on events
  (`formSubmitted`), and Forms usage and billing (free and unlimited on credit-based plans).
