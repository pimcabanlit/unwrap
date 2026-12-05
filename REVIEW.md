# REVIEW.md: instructions for the AI reviewer

Unwrap is a gift app for Netlify Unwrapped, Week 1 (gifting). A giver answers a short memory
interview; the app's server code starts a Netlify Agent Runner run on a separate gift template site;
the agent fills a few slots and writes one small game; the gift lives on that run's Deploy Preview and
reaches the recipient through a private link. Read `CLAUDE.md` (the two Netlify projects, the
guardrails and the Agent Runner rules), `docs/architecture.md` (the Agent Runners module, caps, the build
check, privacy and takedown), `docs/data-dictionary.md` (Blobs keys, limits, the two editable files) and
`docs/build-plan.md` (decisions made, the order of work) first, and `docs/look-and-feel.md` for any change
to a page. Review the diff against them. Be short
and specific.

The site is public and free for anyone to use until Dec 31, and every agent run spends credits from a
team balance that also keeps the sites online. Givers type personal stories and upload photos of real
people, and that text goes into an agent's prompt. Judges read the live site and may read this repo.
Many rules below exist for those reasons.

## Report as Important

These are the failures that matter here. Any instance is **Important**, never a nit.

1. **Secrets.** The Netlify token the app uses to start runs, `NETLIFY_AUTH_TOKEN`, any other
   personal access token, an OAuth secret or any other key in code, config, `netlify.toml`, tests,
   sample gifts, prompts, docs, screenshots or workflow files; anything from `.netlify/`; `.gitignore`
   loosened for `.env*` or `.netlify/`. The token reaching the browser in any way: a `VITE_`-prefixed
   variable (Vite puts those in the client bundle), a response body, a redirect, an error message or a
   source map. The token, a full request header or a gift's private link token written to a log.
2. **Runs that spend without a limit.** A code path that starts an agent run or a follow-up session
   without the per-visitor cap, the global daily cap and the queue; a run or session started from
   browser code or by a request anyone can repeat without a check; more than one automatic fix request
   per session; a retry, poll or queue loop without a bound or back-off; a cap, the effort level or the
   model raised, or a cap removed, without the PR saying so; an agent or model name written outside
   settings; a test or CI job that calls the real Agent Runners API instead of a fake.
3. **The agent's reach.** The gift prompt (`prompts/gift.md`) or the code that fills it letting the
   agent edit files other than `gift/content.json` and `gift/game.js`, or dropping "never ask a
   question"; the build check (the diff's allowed files, the preview answering, `content.json`
   parsing with every required slot) weakened, skipped or made to pass on failure; a pending agent
   question answered with text from the giver instead of the fixed skip.
4. **Untrusted text steers the agent or the page.** Interview answers, tweak requests, agent output
   (`content.json`, `game.js`, `current_task`, a session's `result`) and anything read from a URL are
   data. Report a path where giver text goes into a prompt as instructions rather than quoted,
   delimited and length-capped data; where any of it is put into HTML with `innerHTML`,
   `dangerouslySetInnerHTML`, `eval`, `new Function` or a template string without escaping; or where a
   function fetches a URL that came from the request instead of from the Agent Runners API's own
   response.
5. **A gift's privacy.** A private link token, gift ID or photo key that can be guessed (sequential,
   short, timestamp-based or from `Math.random`) rather than from a cryptographic source; a gift,
   its answers or its photos readable without its token, or listed or enumerable; a takedown that
   leaves the photos in Blobs or the gift showing on its preview or reveal page; photos placed in the
   template's deploy, the repo or the agent's prompt; personal data (answers, names, photos, emails)
   in logs or error messages; the reveal page or a gift page without `noindex`; the privacy notice
   removed or no longer true; data kept for a purpose the notice doesn't name.
6. **Uploads and abuse.** A file accepted without a size cap and a type check on its content; a write
   to Blobs with no size or count bound; a public function that writes, starts work or sends data out
   without input validation and a rate limit; CORS that lets any origin call a function that writes or
   starts a run.
7. **Netlify config and live state.** A `netlify.toml` change that drops the `$schema` line or uses a
   key the schema doesn't list; a header change that loosens framing, content security or caching of
   private pages; a redirect or rewrite that exposes a function or a private route. A script,
   workflow or code path that runs `netlify deploy --prod`, `netlify create`, `netlify agents:create`,
   `netlify env:set` or a database reset: those need Pim's go-ahead each time (`CLAUDE.md`).
8. **Undocumented Netlify surfaces.** A call to an Agent Runners operation the OpenAPI spec marks
   internal (the upload URL endpoint is one); a call to `api.netlify.com` outside the one module that
   wraps the Agent Runners API; `curl` to `api.netlify.com` or `netlify api` in scripts or docs; a
   fact about a Netlify API, limit or config key with no source in a skill, the docs or the spec.
9. **Swallowed run errors.** A `429` (`concurrency_limit_reached`, `ai_credit_limit_reached`,
   `ai_credit_limit_exceeded`), `409` (`active_session_exists`), `403` or a run in `error`,
   `cancelled` or `await_input` that the code drops, so the giver waits on an elf that will never
   finish. More generally, a bare `catch {}` or a `.catch()` that drops an error without showing or
   logging it; a deliberate ignore needs a comment saying why.
10. **Real or unsafe content.** A real person's name, photo or story in sample gifts, tests, docs or
    screenshots (samples are fictional); third-party trademarks, characters, logos or music anywhere
    in the app or the samples (hackathon rules), including art, characters, layouts or sounds copied
    from Google's Santa Tracker, which inspired the look but is not ours to copy; audio files or music
    added to the app; the content check on interview answers removed or weakened.
11. **Demo-only code paths.** A gift ID, run ID, deploy ID, site ID or name written into logic instead
    of read from settings or data; code that branches on the sample gifts; a page that works only for
    a sample. Sample gift data itself is fine. **One exception** (Pim, Dec 5): a link listed in
    `SAMPLE_GIFT_TOKENS` can't take its gift down (`takeDown` and `liveBox` in `netlify/lib/links.mts`
    read `deps.sampleTokens`), because every visitor holds it. Report any other branch on samples, or
    this one reading anything but that setting.
12. **Docs that lie.** `CLAUDE.md`, `README.md`, `REVIEW.md` or a file in `docs/` stating commands,
    files, endpoints, keys, caps, slots, decisions, statuses or checklist items that the diff makes
    untrue; a task the diff finishes whose status in `docs/build-plan.md` isn't updated; a spike
    answered without its row in the spike log; a Blobs key, field, limit or slot changed without
    `docs/data-dictionary.md`; a rule's status changed without its row in `docs/requirements-map.md`.
13. **Fake signals.** Progress or state the page shows that doesn't come from real data: a workshop
    station, progress bar, "Checked!" result, queue place or "benches free" count driven by a timer,
    a random number or a fixed script instead of the run's state, its `current_task`, the build check
    or the queue; Tala's lines written by a model; sound that plays before the visitor turns it on; an
    animation with no reduced-motion version (`docs/look-and-feel.md`). The mockup fakes these on
    purpose; the app must not.
14. **Dependencies and license.** Changes to `package.json` or a lockfile not asked for in the PR; a new
    framework, external service, model provider or paid plan not flagged; code copied in from
    elsewhere, including from Pim's other projects (Overnight, Qorren, Kako); a license file added or
    changed.

## How to report

- Every finding gives `file:line` evidence and one sentence on the input or sequence that makes it
  fail. Don't infer a bug from a name.
- At most **3 nits** per review. Skip formatting and style that a linter or formatter already
  enforces.
- Never repeat a finding already posted on this PR. A mistake made in several places is **one**
  finding listing every location.
- A bug that exists on the base branch and is not made worse by the diff is labelled
  **Pre-existing**. Report it, but it does not block the PR.
- Agent runs can't be tested in CI: they cost credits and take minutes. If the diff changes
  `prompts/gift.md`, the template's editable files or their contract, the build check, or the code
  that starts runs, check the PR pastes a measured run (its agent and model, credits used, time to
  `done`, and whether the build check passed). If not, that is Important.
- Don't restate what the diff does; the author knows.

## Skip

Lock and generated files (`package-lock.json`, `node_modules/`, `dist/`, `build/`, `.netlify/`,
`coverage/`) and recorded API fakes. Read sample gifts only to check them for secrets, real people and
third-party content (rules 1 and 10) and for IDs that logic depends on (rule 11).

## Risk tiers

The tier is set by what the change touches, not by who wrote it. The **highest tier touched wins**.
When unsure, go **one tier up**. Every PR states its tier and the file that set it. Most paths below
don't exist yet; the tier follows what the code does, wherever it lands.

| Tier | What the change touches | Pim before merging |
|---|---|---|
| **High** | Code that starts, continues, polls, answers or stops agent runs, and the module that wraps the Agent Runners API; the caps and the queue; `prompts/gift.md` and the template's editable-file contract; the build check; the token and anything that reads it; private link tokens, takedown and the privacy notice; uploads and photo serving; `netlify.toml`, headers, redirects and edge functions; `package.json` and lockfiles; `.github/`; `.claude/`, `.mcp.json`; `.gitignore`, `.env.example` | Read the whole diff and the pasted evidence, and run `/security-review`. A prompt, template contract, build check or run-starting change also needs a measured run (with Pim's go-ahead, since it spends credits), with the result in the PR. |
| **Medium** | `CLAUDE.md`, `REVIEW.md`, `README.md`, `docs/`, the template's fixed layout, the app's pages and components, read-only functions, sample gifts, tests | Read the summary, the evidence and the review findings. A screen change needs a screenshot at 375px and 1280px from the Deploy Preview. |
| **Low** | Wording-only doc fixes (typos, links), comments, new tests that touch no code under test | Merge once the Deploy Preview builds. |

`CLAUDE.md` and `REVIEW.md` are never below Medium. Removing a cap or loosening the build check is
High, wherever it lands.

## Summary

Start the summary with the risk tier, the file that set it and the count, for example
`High (netlify/functions/start-gift.ts) · 2 Important, 1 nit`, then the findings. If there are none,
write exactly `No issues found.` after the tier.
If the PR states a lower tier than the table gives, say so first, with the file that sets it.
