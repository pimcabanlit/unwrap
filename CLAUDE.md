# Unwrap

Netlify Unwrapped hackathon, Week 1 (gifting and games). Due Tuesday, December 8, 2026, 3:59 PM Manila time (UTC+8), which is Monday, December 7, 11:59 PM PT. After that, no production deploys until winners are announced on December 18, and the site stays live and free through December 31. Unwrap has its own repos and Netlify projects; do not share code, env vars or a Netlify project with Overnight (Pim's Week 2 entry).

The concept comes from Pim's use-case recommendation of December 3. Unwrap is the bold pick: highest ceiling on creativity and primitive use, weakest on real pain, and its polish depends on slow, credit-billed runs behaving. The guardrails below exist to contain that risk.

## Key documents (read before changing behaviour)

The docs in `docs/` are the source of truth, and code follows them. If code and a doc disagree, raise it, and update the doc in the same PR once agreed.

- `docs/concept.md`: the problem, what Unwrap does, the principles, the parts, positioning.
- `docs/build-plan.md`: decisions made and still open, phases with a "Done when" test for each task, stretch goals, risks, the judge's walkthrough, the submission checklist and the spike log.
- `docs/architecture.md`: how one gift flows, the Agent Runners module (operations, states, errors), caps and the queue, the build check, the template's fence, privacy and takedown, controls, deployment, the cost plan.
- `docs/data-dictionary.md`: the data contract. Every Blobs store and key, the gift record and its states, the interview's limits, the settings, and the template's two editable files (`gift/content.json` slots and the `gift/game.js` API). A change to a key, field, limit or slot updates it in the same PR.
- `docs/netlify-setup.md`: the Netlify setup as it is, how to set it up again, what was verified, lessons learned, observed cost, follow-ups. No secrets.
- `docs/requirements-map.md`: every Netlify Unwrapped rule and judging criterion against what is built. Update a row when its status changes.
- `docs/look-and-feel.md`: how Unwrap looks, sounds and moves (the night barrio, Tala the elf, colour tokens, type, motion, sound, each screen's must-haves), with the clickable mockup in `docs/mockup/index.html` as the reference. Every page of `unwrap-pim` and the template's fixed layout follow it; a screen that departs from it updates it in the same PR.

## The concept in brief

The gift is software: an Agent Runner builds a one-of-a-kind microsite or mini-game about the recipient while the giver watches. The giver answers a short memory interview, the app's server code starts a run on the gift template site through the Agent Runners API, the page shows the agent's current task as an elf at work, the giver tweaks the result in plain words (follow-up sessions), and sends a private link that opens with an unwrapping animation. Photos stay in Unwrap's Blobs; the gift loads them by its ID, so the agent never handles them. The full version is `docs/concept.md`.

The whole app is one world, a Filipino barrio on Christmas Eve night: Tala the head elf runs the interview as a chat and works in the workshop while the giver plays a small game, the giver wraps the gift, and the recipient pulls the ribbon to open it. Everything that looks like progress comes from the run's real state, never a timer (`docs/look-and-feel.md`).

Demo moment: the giver types "she always burns the rice cake" and a few minutes later opens a tiny game where lola rescues rice cakes from the oven, with her photo on the title screen.

## Two Netlify projects

| Project | What it is | Status |
|---|---|---|
| `unwrap-pim` (https://unwrap-pim.netlify.app, admin at https://app.netlify.com/projects/unwrap-pim) | The Unwrap app: interview, run control, elf view, reveal page. Vite and React in `src/`, functions in `netlify/functions/`, shared server code in `netlify/lib/`. Deploys from `main` of this repo and builds Deploy Previews for pull requests | Exists; the app skeleton since Phase 2, task 1 |
| Gift template site (`unwrap-gifts-pim`, https://app.netlify.com/projects/unwrap-gifts-pim) | A separate Netlify project, with its source in this repo's `template/` folder, deployed by Netlify Drop with no Git (spike 2: agent runs can't start from a `netlify deploy`). The agent may edit only `gift/content.json` and `gift/game.js`. Every gift is one agent run, so it lives on that run's Deploy Preview URL (the API can't publish a run to production) | Exists since Dec 4; production and previews public since Dec 4 |

Both sit on Pim's team `ephraim-cabanlit`. Use `--project <name>` with `netlify agents:*` when a folder is not linked. Their current state and how to set them up again are in `docs/netlify-setup.md`.

## What powers each part

| Part of the app | Netlify primitive | Skill or source |
|---|---|---|
| Building each gift (the core feature) | Agent Runners, started by the app's server code through the Agent Runners API on the gift template site | `netlify-agent-runner` covers the CLI only; for the API use the Agent Runners docs and Netlify's OpenAPI spec (`swagger.yml` in `netlify/open-api`) |
| Elf progress view | A function that polls the run's state, current task and preview state. Optional bonus: hold the polling loop on Netlify Server and stream progress over SSE, so the entry uses both Week 1 primitives | `netlify-functions`, `netlify-server` |
| Plain-words tweaks | Follow-up sessions on the same run | Agent Runners API |
| Build check | After each session, check the diff touches only the two editable files, the preview loads and `content.json` fills every slot; if not, send one automatic fix request as a follow-up | `netlify-functions` |
| Interview answers, photos, gift records, per-visitor caps | Netlify Blobs, Image CDN for photos | `netlify-blobs`, `netlify-image-cdn` |
| Private link and unwrapping reveal | Edge Functions or Functions | `netlify-edge-functions`, `netlify-functions` |
| Thank-you notes from the recipient (Phase 5, task 4) | A function and Netlify Blobs, not Netlify Forms (Pim, Dec 5: one copy of each note, deleted by the takedown) | `netlify-functions`, `netlify-blobs` |

The API details come from Netlify's OpenAPI spec (checked December 3; the operations, fields and error codes the app uses are listed in `docs/architecture.md`), not from a skill. The spec marks the upload URL endpoint internal, so don't depend on it. Check each endpoint against the spec again before writing code that calls it.

## Guardrails

- **Constrain the agent.** The template limits the agent to filling slots and one bounded component, so output stays consistent.
- **Cap and queue.** Cap runs per visitor (for example one gift and two tweaks). When the team's concurrent run limit is hit, show "your elf is next in line" instead of an error.
- **Sample gifts.** Keep two ready-made sample gifts so judges can unwrap one at once without starting a run.
- **Protect the credits.** Credits are shared by every project on the team, Overnight included, and an empty balance takes every site offline. Set an AI Credit Usage Limit below the balance: it stops new agent runs but leaves the sites up, so the sample gifts still work.
- **Public previews.** Gift previews must open without a login, with `noindex`. Recipients and judges never sign in to Netlify.
- **Privacy.** Tell givers how interview answers and photos are used: only in that gift, with a one-tap takedown for the recipient. The rules forbid collecting personal data without saying how it's used.

## Account state to fix before launch (checked December 3)

The team is on the **Personal** plan since Dec 5 (3 active agent runs, 1,000 credits a month, auto recharge off; the AI Credit Usage Limit is enforced at 500 credits; every production deploy, so every merge to `main`, costs 15 credits), and **team login protects `unwrap-pim`'s deploys**, production included (`unwrap-gifts-pim` is public since Dec 4, so gift previews open logged out). Pim makes `unwrap-pim` public before launch. Both are tracked, with the rest of the setup, in `docs/netlify-setup.md` (Current state and Follow-ups).

## Agent Runner rules for this repo

- There are two kinds of runs. **Build runs** are ones Claude starts while developing (`netlify create`, `netlify agents:create`). **Gift runs** are ones the app starts for givers at runtime. Both cost credits, so ask Pim before starting either, including test runs, and say which agent and model you will use.
- The "documented CLI surfaces only" rule below covers Claude's own work in this repo. The app's server code calling the public Agent Runners API is the product, so it is allowed. The app authenticates with a Netlify token stored only as a secret environment variable on `unwrap-pim`, which Pim sets. Never put it in the repo, client code or logs.
- Measure first. Before building the interview, run the gift prompt on two or three models at low effort, read the credits from each run's detail view, and keep the cheapest model that passes the build check. Set the per-visitor cap from that number.
- On a project connected to Git, a run works from what is pushed to GitHub, not the local working tree. Push first, then start the run with `-b <branch>` if it should not start from `main`. A project deployed without Git starts runs from a deploy (`deploy_id`).
- A run never changes production. Its work gets a Deploy Preview (and, on a Git-connected project, a new branch). There are no callbacks, so poll (`netlify agents:show <id>` from the CLI, or the run endpoint from the app) until the status is `done`, `error` or `cancelled`.
- Every Agent Runners API call, and the deploy deletion a takedown needs, goes through one server-side module, so caps, back-off, error handling and the token live in one place. Never call `api.netlify.com` from anywhere else, and never from the browser.
- Keep the prompts in `prompts/`: the build prompts sent to Agent Runners and the gift template prompt the app fills in, so the submission can show how Unwrap and each gift are built.

## Commands

Run from the repo's root, with Node 24 or later (`.nvmrc`; Netlify Server needs it to build, spike 8). Keep this list current.

```
npm ci                                       # install exact versions from package-lock.json
UNWRAP_HASH_KEY=$(openssl rand -hex 32) npm run dev   # the app at http://localhost:5173/ with Functions and Blobs emulated (local Blobs, never production's); drafts need the key. The Vite plugin doesn't run Netlify Server, so the making page polls (netlify dev runs both)
npm run check                                # types (tsc), every test, then the production build, as the Deploy Preview builds it
npm test                                     # node --test: the template's content rules, palettes, CSP tag, gift, fix and tweak prompts, and the app's routes, countdown, stores, gift record, interview rules, word list, draft and photo routes, the Agent Runners module, the start, status and tweak routes and the build check with its fix request, the wrap and its link, the reveal and the takedown, the thank-you notes, the sample gifts and the workshop sign, the live elf's stream and its read claim (against fakes of the API and of a preview, no credits), the share cards' tags and pictures, the workshop's stations, the replay of the lola run, held to docs/data-dictionary.md
node scripts/serve-template.mjs              # the template at http://127.0.0.1:8788/, Unwrap's two routes faked (--sample lola-rice-cake, --photos 0-3, --state live|gone|trouble, --preview: a run preview's CSP header)
node scripts/check-template.mjs --shots <dir>   # every browser check of the template in Chromium (Playwright), with screenshots
npm run build && node scripts/check-app.mjs --shots <dir>   # every page of the app in every state (mocked API) at 375px and 1280px, reduced motion off and on, with screenshots (--only <name>)
npm run build && node scripts/make-share-cards.mjs   # after changing the art or the cards' words: redraws public/share/home.jpg and gift.jpg (1200x630, under 300 KB); commit them
node scripts/art-lab.mjs <out.png>             # after changing src/art/art.tsx: Tala, the memory box and the gift boxes on one sheet (plus <out>-gifts.png at 2x), to check a drawing by eye
node scripts/fill-gift-prompt.mjs prompts/examples/lola-rice-cake.json   # prompts/gift.md filled with one gift's answers
npm run embed:prompt                         # after changing a prompt in prompts/ (gift.md, fix.md, tweak.md): rewrites prompts/prompts.generated.mts, which the functions send (a test fails while they differ)
node template/tools/check-gift.mjs --gift-id <id> --photos <n>          # the agent's own check of template/gift/ (the agent runs it as tools/check-gift.mjs)
```

The template (`template/`) is plain HTML, CSS and JavaScript with no build step. Its fixed files are the
fence around the agent ([architecture.md](docs/architecture.md), The template's fence); a change to any of
them, to `prompts/gift.md` or to `template/assets/content-rules.js` is High tier and needs a measured run.

## Working with Pim

Pim's standing instructions (Dec 5):

- **Use Pim's Chrome when blocked or researching.** When a website is blocked from the session (cloud
  sessions can't reach `*.netlify.app`, `open-api.netlify.com` or `www.netlify.com`), and to research the
  latest techniques, docs or optimization strategies while executing, use `/anthropic-skills:chrome-browser`
  (Claude in Chrome, tools `mcp__claude-in-chrome__*`) instead of stopping.
- **Check and configure websites yourself.** When a task needs a website (configuring a Netlify setting,
  testing a page, checking a deploy or a Deploy Preview), do it in Pim's Chrome with
  `/anthropic-skills:chrome-browser` instead of asking Pim to. Use the sessions already signed in there:
  never type a password or a one-time code. If a site asks for one, ask Pim to sign in, then carry on.
  Steps that change live state or spend credits still need Pim's go-ahead (Agent Runner rules, and the
  Netlify rules below).
- **Build-plan tasks.** When executing a task in `docs/build-plan.md`, include this reminder in the plan
  and the checklist: "plan very carefully, understand deeply, absorb thoroughly and review/test
  accordingly".
- **Instruct one step at a time.** When Pim has to do something, give one step, wait for Pim to say it is
  done, then give the next, rather than every step in one go.

## Order of work

`docs/build-plan.md` is the order of work: decisions made and still open, phases by day with a "Done when" test for each task, risks and fallbacks, the judge's walkthrough, the submission checklist and the spike log. Update a task's status there in the same PR that finishes it, and record each spike's answer in its log.

## Pull requests and review

- Every PR fills in `.github/pull_request_template.md` and states its risk tier from `REVIEW.md` and the file that set it. The highest tier touched wins; when unsure, go one tier up.
- `REVIEW.md` tells Claude Code Review what to report as Important here (secrets, runs that spend without a limit, the agent's reach, untrusted text, a gift's privacy, and more). Code Review reads it from `main`, never from the PR that changes it, so merge a `REVIEW.md` change before relying on it. The local `/code-review` command reads `CLAUDE.md`, not `REVIEW.md`.
- For a High-tier PR, run `/security-review` before asking Pim to merge, and answer every finding in the PR.
- A change to the gift prompt, the template's editable files, the build check or the code that starts runs needs a measured run pasted in the PR (agent, model, credits, time, build check). Ask Pim before the run.
- Ship in small PRs, one build-plan task or less each.

## Netlify AI development toolkit (use it, don't work from memory)

Where Netlify's tools come from depends on where Claude Code runs:

- **Cloud sessions** (Claude Code Projects threads, Claude Code on the web): Pim's claude.ai **Netlify connector** provides the Netlify MCP tools, prefixed `mcp__Netlify__`. Cloud sessions do not install plugins from this repo or sign in to servers in `.mcp.json`. The 16 Netlify skills are not installed there, so get each skill's content from the connector's `get-netlify-coding-context` tool: pass the skill name below as `creationType` (for example `netlify-functions`), and a file such as `references/migrations.md` as `reference` for deeper detail.
- **Local Claude Code** (terminal on Pim's computer): `.claude/settings.json` enables Netlify's official plugin (`netlify-skills@netlify-context-and-tools`), which installs the 16 skills, and the root `.mcp.json` adds Netlify's hosted MCP server as `netlify` (tools prefixed `mcp__netlify__`).

Either way the content is the same. Use it throughout development:

| Need | Use |
|---|---|
| Any Netlify platform fact: APIs, config keys, limits, CLI flags, pricing behaviour | The matching skill below first (in cloud sessions, `get-netlify-coding-context` with that skill name). Fall back to the docs as Markdown (append `.md` to any docs.netlify.com URL; index at https://docs.netlify.com/llms.txt) only if the skill lacks coverage |
| API endpoints, server-side logic, background, scheduled or streaming work | `netlify-functions` skill |
| Middleware, geolocation, request rewriting at the edge | `netlify-edge-functions` skill |
| Long-lived Node server, WebSockets, SSE, work that outlives a request | `netlify-server` skill (Netlify Server is Early Access) |
| Any dynamic or relational data | `netlify-database` skill, plus `netlify database` CLI commands |
| Files, images, user uploads | `netlify-blobs` skill, `netlify-image-cdn` skill (`references/user-uploads.md` for the full pipeline) |
| Calling AI models from app code | `netlify-ai-gateway` skill |
| `netlify.toml`, redirects, headers, deploy contexts, environment variables | `netlify-config` skill, and validate against https://open-api.netlify.com/netlify.schema.json |
| Framework adapter, `netlify dev`, the Netlify Vite plugin | `netlify-frameworks` skill |
| CDN cache headers, cache tags, purge | `netlify-caching` skill |
| HTML forms and submissions | `netlify-forms` skill |
| Sign-ups, logins, roles for app users | `netlify-identity` skill |
| Who can reach the site or previews (password, team login, SSO) | `netlify-access-control` skill |
| CLI install and auth, linking, deploys, failed deploys | `netlify-deploy` skill, then the MCP server's deploy and observability reader tools, or `netlify logs` |
| Running Netlify Agent Runner tasks (`netlify agents:*`, `netlify create`) | `netlify-agent-runner` skill |
| Exposing this app to AI agents as an MCP server | `netlify-mcp-servers` skill |
| Live account state: projects, deploys, env vars, extensions, forms, request logs | Netlify MCP reader tools (`*-services-reader`, `netlify-open-deployments`). Changes go through the `*-services-updater` tools, which always ask first |
| Writing Netlify code when the skills are not loaded | `get-netlify-coding-context`, which serves the same skill content |
| Turning a Claude Design into a Netlify site | The connector's `import-claude-design-from-url` and `get-design-import-job-status` tools (cloud only) |

Locally, plugin skills are namespaced, so invoke one by name as `/netlify-skills:netlify-functions` (and so on) when it does not load on its own.

Rules:

- Check the current skill or doc for any Netlify API, `netlify.toml` key, environment variable or CLI flag before writing it. Run `netlify <command> --help` before using a flag you have not used in this repo. Keep `"$schema" = "https://open-api.netlify.com/netlify.schema.json"` at the top of `netlify.toml` and check every change to the file against it.
- If neither the skills nor the Netlify MCP tools are available in a session, say so before writing Netlify code instead of guessing. In a cloud session that means the claude.ai Netlify connector is off: Pim reconnects it at https://claude.ai/customize/connectors and starts a new thread. Locally, reinstall with `/plugin install netlify-skills@netlify-context-and-tools` and check with `/mcp` and `/plugin`.
- Use only documented Netlify CLI surfaces in your own work: no `curl` to `api.netlify.com`, no raw `psql` against Netlify Database (use `netlify database connect --query "..."`), and `netlify api` only when Pim asks. The app's own runtime calls to the Agent Runners API are the exception described above. When a documented command or deploy fails, report the exact error, the deploy log URL and the branch, then stop. Do not invent a workaround.
- The Netlify CLI signs in with `netlify login` (opens a browser) or a `NETLIFY_AUTH_TOKEN` environment variable set in Pim's shell or in CI. Check with `netlify status`. Never ask for, print, or pass a token on the command line (no `--auth`), never read the CLI's `config.json`, and never print secret env values (`env:list --plain/--json`, `database status --show-credentials`). `.claude/settings.json` denies these.
- The Netlify MCP server signs in per person with OAuth on first use, so `.mcp.json` holds only its URL and no secret. Claude Code asks once per machine to approve project MCP servers; approve `netlify`, then run `/mcp` and authenticate. If OAuth keeps failing, add a personal access token only in your local config with `claude mcp add` (local scope), never in this repo.
- Link this folder with `netlify link`, or `netlify init --skip-agent-setup` for a new project. Plain `netlify init` also copies the skills into `.claude/skills/` and adds the MCP server again, which duplicates what the plugin already provides.
- Draft deploys (`netlify deploy`) are fine for checks. Production deploys (`netlify deploy --prod`), env var changes, database resets or migrations, and anything that starts an Agent Runner run (`netlify create`, `netlify agents:create`) cost credits or change live state, so they need Pim's go-ahead.
- Known quirks (December 2026): the docs page's skill table still says `netlify-db` and `netlify-cli-and-deploy`; the real skill names are `netlify-database` and `netlify-deploy`. The `netlify-agent-runner` skill lists `claude`, `codex`, `gemini` as agents, but CLI 27.22 accepts `claude`, `codex`, `antigravity`; trust `--help`. The old MCP URL `netlify-mcp.netlify.app` still works but new setups use `https://mcp.netlify.com/mcp`.
- Inside a Netlify Agent Runner, Netlify applies its skills automatically and the agent works on a new branch with its own Deploy Preview and database branch. The plugin and MCP setup here only matter for local Claude Code.
- Commit as Pim (`Pim <81425200+pimcabanlit@users.noreply.github.com>`), keeping the Claude co-author trailer; Pim chose this on December 3. On this plan Netlify blocks builds of private repos from commit authors who aren't verified team members ("Build blocked: Unrecognized Git contributor"), and the Free plan allows only one contributor. Pim's GitHub account `pimcabanlit` is linked under Team settings > Members > Git contributors (done December 3), so commits authored as Pim build; a commit authored as Claude gets no Deploy Preview.
- Netlify needs Node 22.13 or later for the CLI and Node 24 for Netlify Server and agent setup; this repo builds on 24. Keep `.netlify/` and `.env*` out of git.
