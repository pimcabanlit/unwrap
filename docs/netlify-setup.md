# Netlify setup

The log of Unwrap's Netlify setup: what exists, how to set it up again, what was checked, what went wrong
and how it was fixed, and what is still to do. **No secrets here:** tokens are named, never shown, and
real values live only in Netlify environment variables marked secret, or in Pim's own shell.

New to Netlify? Terms used throughout:

- **A team** is the account that owns projects, members and the credit balance. Unwrap's is
  `ephraim-cabanlit`.
- **A project** (also called a site) is one deployable website with its own URL, settings, environment
  variables and Blobs stores.
- **A deploy** is one atomic snapshot of a project. The **production** deploy is what the main URL serves;
  a **Deploy Preview** is a deploy for a pull request or an agent run, at its own URL.
- **An agent run** is a Netlify Agent Runner job on a project. It has one or more **sessions** (the first
  prompt, then follow-ups), and each session that changes files makes a Deploy Preview.
- **Credits** pay for agent runs and other usage. One balance serves every project on the team.

## Current state (Dec 3)

| Item | Value |
| --- | --- |
| Team | `ephraim-cabanlit`, created Dec 3. Pim is the only member and the Owner. Plan: **Personal** since Dec 5, 12:03 PM Manila ($9 a month; 1,000 credits a month, 3 active agent runs). Pim subscribed in Pim's Chrome; the first 1,000 credits were granted Dec 5 and expire Jan 5, 2027. Auto recharge is **off**. Before that it was Free (300 credits a month, 1 active run): **the allowance ran out on Dec 5** (283 credits: about 250 on production deploys, 27 on the Dec 4 spike runs), Netlify paused production deploys and Agent Runners, and the move to Personal lifted the pause (lesson 23). Every production deploy costs 15 credits |
| App project | `unwrap-pim`, https://unwrap-pim.netlify.app, admin at https://app.netlify.com/projects/unwrap-pim. Linked to `pimcabanlit/unwrap` (private) through the Netlify GitHub App; production from `main`, a Deploy Preview for every PR. Build settings in `netlify.toml` since Phase 2, task 1: `npm run build`, publish `dist`, Node 22 from `.nvmrc`; rewrites for the app's four page paths, headers, and one function (`GET /api/health`) |
| Regions | Functions `cmh` (US East), site-wide Blobs `us-east-2`, both Netlify's defaults (from the Dec 3 production deploy) |
| Gift template project | `unwrap-gifts-pim`, https://unwrap-gifts-pim.netlify.app, admin at https://app.netlify.com/projects/unwrap-gifts-pim, site ID `cae4187c-0d2f-4389-b6f8-1bdac78dfc29` (created Dec 4). No Git. Production is the Netlify Drop deploy `6b13a3f2f5bb17a916f33e4f` of `template/` at commit `92ec754`, the gift's two panels (Dec 5, 1:41 PM Manila, Pim's go-ahead; 4 files changed). Before it, `6b138fe2a4fb14942465df44` at `34a7045`, with the CSP `<meta>` tag (Dec 5, 12:15 PM Manila; Pim dragged in the folder from a zip made with `git archive`, LF endings, no `.netlify/`). It answers `200` with `X-Robots-Tag: noindex, nofollow` and the template's CSP; its starter page says "The gift didn't open this time", since it is no gift. The first was `6b124a7b0af53c6fed3728d4` at `06ead92` (Dec 4). Production and Deploy Preview visibility **public** (Dec 4). No Netlify Drawer setting: the Collaboration tools section shows only on a project linked to Git (lesson 17). Automatic deploy deletion: 90 days, fixed on Free. Netlify adds its Free-plan badge script (`/.netlify/scripts/hud`) to production, and replaces the template's content security policy on agent run previews (lesson 16) |
| Other projects on the team | `overnight-pim` (Pim's Week 2 entry). It shares the team's credits and run limit but nothing else: no code, environment variables or project |
| Access control | `unwrap-pim` is **public**: Netlify reports no password and no team login on it (checked Dec 5, 3:10 PM Manila), and the fresh-visitor test opened it logged out on a phone. `unwrap-gifts-pim` is public since Dec 4 |
| Git contributors | Pim's GitHub account `pimcabanlit` is linked under Team settings > Members > Git contributors (Dec 3), so commits authored as Pim build |
| Environment variables | `UNWRAP_HASH_KEY` (Dec 5, Pim's go-ahead; added in Pim's Chrome): marked **Contains secret values**, a different random 32-byte hex value for Production, Deploy Previews and Branch deploys, generated in the Netlify page so it never passed through a chat or a log; none for local development. On the Free plan the scopes can't be chosen ("Upgrade to unlock"), so a secret gets Builds, Functions and Runtime. Without it `POST /api/gifts` answers `503`. `UNWRAP_NETLIFY_TOKEN` (Dec 5, Pim's go-ahead, typed in by Pim): a personal access token named "unwrap-pim gift runs" that expires after Dec 31, marked secret, with a value **in Production only**, so Deploy Previews can't start a run. The first token went into the Key box by mistake and showed as a variable name, so it was deleted and revoked and a new one made (lesson 24). `TEMPLATE_SITE_ID` (`cae4187c-0d2f-4389-b6f8-1bdac78dfc29`), `TEMPLATE_DEPLOY_ID` (`6b13a3f2f5bb17a916f33e4f` since Dec 5, 1:45 PM Manila, in every context including Preview Server & Agent Runners; before it `6b138fe2a4fb14942465df44`) and `CAP_RUNS_PER_DAY` (`3`, Pim's choice: about 11 credits a gift, so a full day is about 33 of the 500 AI credits) were imported Dec 5 in Pim's Chrome, not secret, the same in every context. For the sample runs on Dec 5 (Pim: "just raise the limits today") `CAP_RUNS_PER_DAY` was `5` and `CAP_GIFTS_PER_VISITOR_PER_DAY` `3` from 2:17 PM to 3:05 PM Manila, then set for launch at 3:10 PM by Pim's choice: `CAP_RUNS_PER_DAY` `5` and `CAP_GIFTS_PER_VISITOR_PER_DAY` `2`, so a judge who wraps by mistake can make a second gift (about 5 credits a gift, so at most about 25 a day; [architecture.md](architecture.md), Cost plan). `SAMPLE_GIFT_TOKENS` (Dec 5, 3:05 PM Manila): the lola and barkada samples' link tokens, not secret (Netlify warns that the name looks sensitive; the samples are public by design and these links can't take them down). Each change reaches the functions with the next production deploy (lesson 22). The other optional settings keep their defaults |
| AI Credit Usage Limit | **Enforced at 500 credits** (Pim's choice, Dec 5, set in Pim's Chrome under Team settings > General > AI Credit Usage Limit). Agent Runner requests are blocked once runs have used 500 AI inference credits in the billing period, leaving the other 500 for production deploys, the sites and Overnight. It doesn't cap AI Gateway |
| Forms | Not enabled, and not planned: thank-you notes go through the app's own route into Blobs (Pim, Dec 5) |
| Netlify Server | Early Access, free while it lasts. Works on this team (spike 8, Dec 5, on a Deploy Preview with the credits used up); the app builds on Node 24 for it. Phase 5, task 2 adds the one server, `netlify/server/index.mts`: the live elf's stream at `GET /api/gifts/{id}/stream`, with polling as its fallback |
| Claude Code toolkit | `.claude/settings.json` enables `netlify-skills@netlify-context-and-tools`; `.mcp.json` adds `https://mcp.netlify.com/mcp`. Cloud sessions use the claude.ai Netlify connector instead (README) |

## Network access (cloud sessions)

Claude Code cloud sessions reach the web through the environment's network policy. What Unwrap's work
needed on Dec 3:

- `docs.netlify.com` for the docs as Markdown (append `.md` to a page's URL), and
  `raw.githubusercontent.com` for Netlify's OpenAPI spec (`netlify/open-api`, `swagger.yml`).
- `mcp.netlify.com` is reached by the claude.ai connector, not by the session.
- Claude's own work never calls `api.netlify.com` (CLAUDE.md). Only the app's functions do, at runtime.

The Netlify CLI is not installed in cloud sessions; install it with `npm install -g netlify-cli` when a
task needs it, and sign it in only on Pim's own machine.

## Set it up again

### 1. Netlify account and team

A Netlify account and a team on a **credit-based plan** (the rules require one; Free qualifies). Personal
adds 3 active agent runs and 1,000 credits, with auto recharge. Only Pim changes the plan.

### 2. Netlify CLI

Node 22.13 or later (Netlify recommends Node 24 for agent setup), then `npm install -g netlify-cli`, then
`netlify login` in Pim's own terminal. Check with `netlify status`. Never pass a token on the command line
(`--auth`) and never read the CLI's `config.json`.

### 3. Claude Code and the Netlify toolkit

Locally: open Claude Code in the repo, accept the Netlify marketplace and plugin, approve the `netlify`
MCP server, then `/mcp` and sign in. In the cloud: connect Netlify once at
https://claude.ai/customize/connectors and start a new thread. Details in the README.

### 4. The app project (done Dec 3)

1. Create `unwrap-pim` on the team and connect it to `pimcabanlit/unwrap` through the **Netlify GitHub
   App** (install it on the repo when Netlify asks).
2. Link Pim's GitHub account under Team settings > Members > **Git contributors**. On this plan Netlify
   builds private-repo commits only from linked contributors, so commits are authored as Pim (CLAUDE.md).
3. Locally, `netlify link` in the repo. `.netlify/` is already in `.gitignore`.

### 5. The gift template project (Phase 1, task 3)

Each step that creates a project or deploys to production needs Pim's go-ahead. Run them signed in to
the Netlify CLI on Pim's machine, from the repo's root. Flags checked with `--help` on CLI 27.23.

1. Check the template first: `node --test tests/*.test.mjs` and `node scripts/check-template.mjs`.
2. Create the project on the team, without linking a folder:
   `netlify sites:create --name unwrap-gifts-pim --account-slug ephraim-cabanlit --disable-linking`.
   Note the site ID it prints, and use the ID (not the name) with later commands: a deploy by name
   right after creating it failed with "Failed retrieving site data… Not Found".
3. Deploy `template/` to production **by Netlify Drop**, never with `netlify deploy`: a CLI deploy
   uploads a `netlify.toml` it writes itself, with the local machine's absolute paths, and agent runs
   can't build from it (Lessons learned, 12). Take `template/` from a checkout with LF line endings,
   with no `.netlify/` folder in it (the CLI writes one), and drag the folder onto the project's Deploys
   page. The template has no build step (`publish = "."`). Only `template/` is uploaded, never the repo.
4. The **Netlify Drawer** needs no step: its setting (Project configuration > Developer settings >
   Continuous deployment > Collaboration tools) shows only on a project linked to Git, and an agent run's
   preview gets Netlify's own annotation script instead (lessons 16 and 17).
5. Check **Automatic deploy deletion** (Project configuration > Developer settings): 90 days on Free,
   which can't be changed without an upgrade (seen Dec 4). It bounds how long a gift's preview lives.
6. Check the production URL: it serves the starter gift, which says "This gift isn't here any more." until
   Unwrap has a live route for it, and `curl -sI` shows the template's `Content-Security-Policy` and
   `X-Robots-Tag: noindex, nofollow`.
7. Note the project's site ID and the production deploy's ID for the settings below.
8. Make production and Deploy Previews public: Project configuration > General > Visitor access > Project
   visibility > Edit visibility, Public, for production and previews (done Dec 4). Agent runs on it need AI features
   on, which they are by default on credit-based plans.

The template runs and checks locally with no Netlify account:

```
node scripts/serve-template.mjs                          # http://127.0.0.1:8788/, the starter gift
node scripts/serve-template.mjs --sample lola-rice-cake   # a sample gift (--photos 0-3, --state live|gone|trouble)
node scripts/check-template.mjs --shots <dir>            # every browser check, with screenshots
node scripts/fill-gift-prompt.mjs prompts/examples/lola-rice-cake.json   # the filled gift prompt
```

### 6. Settings and the token (Phase 1, task 4, and Phase 2)

Pim sets each variable on `unwrap-pim` with the **Functions** scope, in the Netlify UI or with
`netlify env:set`, and marks the token and the HMAC key **Contains secret values**. Secret values are
write-only, must name their deploy contexts and scopes, and Netlify's secret scanning fails a build that
contains one. The list is in [data-dictionary.md](data-dictionary.md), Settings.

- The token is a Netlify personal access token from Pim's user settings, with an expiry after Dec 31.
  Set it for the **production** context; set it for Deploy Previews only while testing runs on a PR.
- Values are fixed per deploy: redeploy after a change.
- Rotate the token after Dec 31, or at once if it may have leaked.

### 7. Before launch (Phase 6)

1. **Credits:** set the AI Credit Usage Limit below the balance (Netlify docs: Manage AI features). It
   stops new agent runs, not the sites. **Done Dec 5: 500 of 1,000 credits.**
2. **Access:** make `unwrap-pim`'s production public, using the `netlify-access-control` skill (the
   template project's production and previews are public since Dec 4). Check that a gift preview opens
   logged out and sends `X-Robots-Tag: noindex`.
3. **Final production deploy** of both projects, with Pim's go-ahead, before Tue Dec 8, 3:59 PM Manila.
   Then none until Dec 18. Production deploys were paused on Dec 5 when the Free allowance ran out
   (lesson 23) and run again since the move to Personal the same day.

## Verified

| Date | What | How |
| --- | --- | --- |
| Dec 3 | Team plan, members and access control | Netlify MCP team and project readers |
| Dec 3 | `unwrap-pim` builds Deploy Previews and production from `main` after the contributor fix | PR #1's preview built after the fix (`deploy-preview-1--unwrap-pim.netlify.app`); PR #3's merge deployed to production (ready, 6 seconds) |
| Dec 3 | The Agent Runners operations, fields and error codes the app uses | Netlify's OpenAPI spec, `swagger.yml`, read Dec 3 ([architecture.md](architecture.md) lists them) |
| Dec 3 | Run limits and credits per plan; the AI Credit Usage Limit; 180 credits per $1 | Netlify docs: Make changes with Agent Runners, Manage AI features, Pricing for AI features |
| Dec 3 | Blobs consistency, limits and the shared site-wide stores; Image CDN; Functions limits; caching and purge | `get-netlify-coding-context` for `netlify-blobs`, `netlify-image-cdn` (with `references/user-uploads.md`), `netlify-functions`, `netlify-caching`, `netlify-deploy` |
| Dec 3 | API rate limit (500 requests a minute); function `rateLimit` windows (at most 180 seconds); Secrets Controller | Netlify docs: Get started with the API, Rate limiting, Secrets Controller |
| Dec 4 | `unwrap-gifts-pim` public: production, a run's preview (`agent-6b124ac8b929b18fe0424f8d--`) and its session deploy permalink answer `200` logged out | Project visibility set in the Netlify UI, then each URL opened in Chrome and its headers read |
| Dec 5 | Netlify Server on `unwrap-pim`: a Deploy Preview's server on Node 24 streams server-sent events one by one under the CSP and team login, starts a new instance in about half a second, and reads the environment and Blobs as the functions do | Spike 8 on PR 20's Deploy Preview, in Pim's Chrome ([build-plan.md](build-plan.md), Spike log) |
| Dec 4 | Production serves the template's `_headers` as written. A run's preview serves every header but the content security policy, which Netlify replaces (lesson 16) | Response headers read in Chrome on production, the `agent-<run id>--` preview and the session deploy permalink |

## Spikes

Phase 1, task 4 asks seven questions (cost per run, starting point, questions, from a function, photos,
previews, takedown). Their answers go in the Spike log in [build-plan.md](build-plan.md), and anything
they change about the setup goes here.

## Lessons learned

| # | Symptom | Cause | Fix |
| --- | --- | --- | --- |
| 1 | PR #1's Deploy Preview failed: "Build blocked: Unrecognized Git contributor. This plan allows only verified account members to push to private repos." | The commit was authored by Claude. On this plan Netlify builds private-repo commits only from verified team members, and Free allows one contributor | Commits are authored as Pim with the Claude co-author trailer (Pim's choice, Dec 3) |
| 2 | Still blocked after the commit was re-authored as Pim | Pim's GitHub account wasn't linked to the Netlify team, and the Netlify GitHub App wasn't installed on the repo | Pim installed the Netlify GitHub App and linked `pimcabanlit` under Git contributors, then retried the preview. Don't use "Trigger deploy" or "Publish deploy" to work around a block |
| 3 | `/security-review` failed in a cloud session: no `origin/HEAD` | A fresh cloud clone has no remote default branch ref | `git remote set-head origin main`, then run it again |
| 4 | The Netlify docs' skill table names `netlify-db` and `netlify-cli-and-deploy` | Out of date (Dec 2026) | The real skill names are `netlify-database` and `netlify-deploy` |
| 5 | The `netlify-agent-runner` skill lists `claude`, `codex`, `gemini` as agents | The skill lags the CLI | CLI 27.22 accepts `claude`, `codex`, `antigravity`; trust `--help` |
| 6 | Netlify's user-upload example serves images with `Cache-Control: immutable` | Fine for public images, wrong for a gift that can be taken down | Photos are served by a function that checks the gift is live; spike 5 measures how long a transformed photo stays cached |
| 7 | Blobs looked like the place for the caps | Netlify's guidance: last write wins, no counters or read-modify-write on a key | Caps are create-only claim keys (`onlyIfNew`), one key per use ([architecture.md](architecture.md)) |
| 8 | Spike 1 can't set effort or a `deploy_id` from the CLI, and can't read credits | `netlify agents:create` (CLI 27.23) has no effort or `deploy_id` flag; a project without Git starts from its latest production deploy. `agents:show --json` has no `usage` | Spike 1 runs at the agent's default effort and reads credits from the run's detail view in the UI; spike 4's function sets `effort: "low"` through the API |
| 9 | `netlify deploy` has a hidden `--upload-source-zip` flag | Undocumented (not in `--help`); agent runs need a deploy's source zip | Not used. If a run from a plain CLI deploy answers `deploy_zip_unavailable`, connect the template to GitHub (the open decision's fallback) and record it here |
| 10 | `open-api.netlify.com` and `www.netlify.com` answer 403 in cloud sessions | The environment's network policy | Read them in a browser on Pim's machine, or `docs.netlify.com` as Markdown |
| 11 | A CSP `frame-ancestors` source can't be `https://*--unwrap-pim.netlify.app` | Wildcards are allowed only as a host's leftmost label | Moot since lesson 16: no page frames a gift. `frame-ancestors` in `_headers` still names production `unwrap-pim` |
| 12 | The first agent run's preview failed: "`netlify.toml` sets [build] publish and base to a Windows scratch path… resolves that under /opt/build/repo" (Dec 4) | `netlify deploy` uploads a `netlify.toml` generated from the resolved config (`hashConfig` in the CLI's `hash-config.js`), with absolute local paths, in place of the project's own. A run starts from the deploy's files | Deploy the template by Netlify Drop, which uploads the files as they are. A run from the Drop deploy built its preview |
| 13 | Three tests failed on Pim's Windows clone | `core.autocrlf=true` checked files out with CRLF, and the tests read lines split on `\n` | `.gitattributes` asks for LF on every machine |
| 14 | Without Git, `netlify agents:create` stopped at "Which branch would you like to work on? (main)" | The CLI asks when the project has no linked repo | Pass `--branch main` |
| 15 | Claude Code on Pim's laptop, in auto mode, refused `netlify deploy --prod` approved through a card relayed from the project thread | Its permission check wants the person's own words for a step that changes live state | Pim types the go-ahead in the thread, which reaches the session on the laptop |
| 16 | On a run's preview (both the `agent-<run id>--` alias and the session deploy permalink) the response carries `Content-Security-Policy: frame-ancestors https://*.netlify.com` instead of the template's policy, and the HTML gets `<script src="/.netlify/scripts/ar" data-agent-runner-id=…>` (Dec 4) | Netlify serves agent run previews so the dashboard can frame them and annotate them (the script draws "Add note"); it replaces the CSP header there. The template's other headers (`X-Robots-Tag`, `Referrer-Policy`, `Permissions-Policy`, `nosniff`) still arrive. Production keeps the template's CSP | No page frames a gift: the reveal opens the preview as its own page, and the template carries its CSP as a `<meta>` tag too (Pim, Dec 4; [architecture.md](architecture.md), The template's fence) |
| 17 | No Netlify Drawer setting on `unwrap-gifts-pim` | The Collaboration tools section (Developer settings > Continuous deployment) shows only on a project linked to Git | Nothing to turn off. No Drawer appeared on a run's preview; the injected script is lesson 16's |
| 18 | `vite build` failed with "Cannot read properties of undefined (reading 'Intrinsic')" from `ts-api-utils` (Dec 5) | TypeScript 7 is the native compiler and has no JavaScript API; the Netlify Vite plugin's function tooling loads `typescript` through `@typescript-eslint` | Pin TypeScript 6.0.3 until the plugin supports 7 |
| 19 | `npm run dev` served a blank page: the local CSP blocked Vite's inline dev scripts, and the local rewrites served the built `dist/index.html` | The Netlify Vite plugin applies `netlify.toml`'s headers, redirects and static files in dev | `vite.config.ts` turns those three off locally; functions and Blobs stay emulated. Headers and rewrites are checked on the Deploy Preview |
| 20 | A grey empty box at the bottom of every page on PR #11's Deploy Preview | Netlify adds the Drawer to previews: a same-origin script (`/.netlify/scripts/cdp`) that opens a frame from `app.netlify.com/cdp/`, which the app's CSP blocked (`frame-src` fell back to `default-src 'self'`) | `frame-src https://app.netlify.com` in `netlify.toml`'s CSP. The scripts Netlify injects (`cdp`, `hud`) are same-origin, so `script-src 'self'` allows them |
| 21 | Locally (`npm run dev`), a photo upload arrived as a few garbled bytes, and a response that set two cookies arrived with only the last one (Dec 5) | Netlify's Vite plugin (3.1.0) treats a binary request body as base64 text and decodes it, and keeps one `Set-Cookie` per response | Photos are sent as base64 text, which costs the same third in transit as a binary body. `POST /api/gifts` sets the edit cookie last, so locally it is the one kept; both reach the browser on a Deploy Preview |
| 22 | After `UNWRAP_HASH_KEY` was saved, production still answered `POST /api/gifts` with `503 not_ready` while PR 12's new Deploy Preview saved drafts (Dec 5) | A function sees an environment variable only from deploys built after it is set, and production had been built a few minutes before the key was saved | Set a variable before the deploy that needs it, or let the next merge build production again. Triggering a production deploy by hand needs Pim's go-ahead (auto mode refused it from a project thread). Checked on PR 13's Deploy Preview instead |
| 23 | Netlify emailed on Dec 5 that the team had used its full credit allowance, and paused production deploys and Agent Runners, although no agent run had started since the Dec 4 spikes | On the credit-based Free plan **every production deploy costs 15 credits** (a failed deploy or a rollback costs nothing; Deploy Previews are free). `unwrap-pim` builds production on every merge to `main`, so about 17 merges came to about 250 of the 283 credits used; the spike runs were 27 | Say what a merge costs before asking Pim to merge. Batch small PRs where it helps, and check work on its free Deploy Preview. Until the allowance resets, merges to `main` don't deploy production. Pim chose to stay on Free until Jan 2, so what judges see is the last production deploy before the pause |
| 24 | Adding `UNWRAP_NETLIFY_TOKEN` on Dec 5, the token was pasted into the variable's **Key** box, so the list showed it as a variable name with no value | Netlify treats variable names as plain text: the secret flag hides values, never keys | Say "Key: type the name; the token goes only in the Production value box" when guiding the step. If a secret lands anywhere it shows, delete it and revoke it at once, then make a new one |

## Observed cost

Filled in from spike 1 and then from real gifts. Credits are each session's `usage.total_credits_cost`.

| Date | Run | Agent and model | Effort | Credits | Minutes to `done` | Build check |
| --- | --- | --- | --- | --- | --- | --- |
| Dec 4 | Spike 1, from the CLI deploy (preview failed, lesson 12) | Claude, `claude-haiku-5-5` | Default | 5 | 1.9 | Two files changed, agent's checker OK; no preview |
| Dec 4 | Spike 1, from the Drop deploy | Claude, `claude-haiku-5-5` | Default | 4 | 1.9 (1m 43s on the card) | Two files, checker OK, preview ready |
| Dec 4 | Spike 1, from the Drop deploy | Codex, `gpt-6-luna` | Default | 2 | 1.6 (1m 28s on the card) | Two files, checker OK, preview ready; game misses the joke |

## Follow-ups

In the order they block work:

1. **Plan and credits (Pim):** done Dec 5. The Free allowance ran out that morning (lesson 23); Pim moved
   the team to **Personal** at 12:03 PM Manila (ahead of the Mon Dec 7 target), and the AI Credit Usage
   Limit is enforced at 500 credits. The launch
   after the move, each step with Pim's go-ahead: the template's Drop redeploy (with the CSP `<meta>`
   tag), the settings in follow-up 4, a production deploy of `unwrap-pim`, the two sample gifts made
   through the app (about 8 credits), `SAMPLE_GIFT_TOKENS`, and the final production deploy that reads it.
   Each production deploy costs 15 credits.
2. **Go-ahead for the spike runs (Pim),** with the agents and models named.
3. **Create the template project** and deploy it (Pim's go-ahead; steps in "The gift template project"
   above). Done Dec 4, public, with no Drawer setting and 90-day deletion; then set `TEMPLATE_SITE_ID`
   and `TEMPLATE_DEPLOY_ID`.
4. **The token and the start's settings (Pim),** each with Pim's go-ahead. **Set Dec 5** (Current state,
   Environment variables); `SAMPLE_GIFT_TOKENS` set Dec 5, 3:05 PM, once the two sample gifts were made.
   Until all of these are set, "Build it, Tala!" answers "Tala's bench opens very soon" and nothing is
   claimed or spent ([data-dictionary.md](data-dictionary.md), Settings):
   - `UNWRAP_NETLIFY_TOKEN`, secret, Production only (Deploy Previews only while Pim tests a run on a PR).
   - `TEMPLATE_SITE_ID` (`cae4187c-0d2f-4389-b6f8-1bdac78dfc29`) and `TEMPLATE_DEPLOY_ID`: the Drop deploy
     of `template/` with the CSP `<meta>` tag (Phase 2, task 3), not `6b124a7b0af53c6fed3728d4`, which
     predates it.
   - `CAP_RUNS_PER_DAY`, from the cost plan. It has no default, so no run starts without it.
   - Optional: `GIFT_AGENT`, `GIFT_MODEL`, `GIFT_EFFORT` (default `claude`, `claude-haiku-5-5`, `low`),
     `CAP_GIFTS_PER_VISITOR_PER_DAY` (1), `CAP_QUEUE_LENGTH` (10).
   - `SAMPLE_GIFT_TOKENS`: the two sample gifts' link tokens, once they are made (Phase 4, task 3). Not
     secret: the samples are public, and these links can't take them down.
5. **Claude Code Review:** add the repo in claude.ai so pull requests get the reviewer that reads
   `REVIEW.md`. Branch protection on `main` needs GitHub Pro for a private repo, so for now merging after
   review is a habit, not a rule GitHub enforces.
6. **Make `unwrap-pim` public** before launch (Phase 6, task 2): done, found public on Dec 5; the template project is public since Dec 4.
7. **After Dec 31:** rotate or delete the token, and decide when to delete the gifts (the privacy notice
   says when).
