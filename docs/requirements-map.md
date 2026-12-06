# Requirements map

Every Netlify Unwrapped rule and judging criterion that applies to Unwrap, against what is built.
**Update a row when its status changes**, in the same PR as the change.

Source: the Netlify Unwrapped Official Rules (last updated Dec 1, 2026) and the hackathon facts page,
both in the project files, read on Dec 3, 2026. The rules are the authority; this is a working summary.
Where the rules and the landing page differ, the rules apply (Official Rules, preamble).

| Status | Meaning |
| --- | --- |
| **Not started** | Planned, no work yet |
| **In progress** | Work started, not yet shown working on a Deploy Preview |
| **Implemented** | Works on the live site (or, for submission items, done) |
| **Not planned** | Deliberately out of scope |
| **Blocked** | Waiting on something outside the work, such as a paused Netlify feature |

## Key dates

The rules use Pacific Time; Manila is 16 hours ahead.

| Milestone | Pacific | Manila |
| --- | --- | --- |
| Track 1 opens | Tue Dec 1, 12:00 AM | Tue Dec 1, 4:00 PM |
| **Track 1 closes (last production deploy that counts)** | **Mon Dec 7, 11:59 PM** | **Tue Dec 8, 3:59 PM**. Target: submit Mon Dec 7 by 10:00 PM Manila |
| Judging | Dec 15 to 17 | Dec 15 to 18 |
| Winners announced (finale livestream) | Fri Dec 18 | Dec 18 or 19, by the livestream's time |
| App must stay public, working and free until | Thu Dec 31 | Fri Jan 1, 2027 |
| Prize credits must be redeemed by | Jan 31, 2027 | |

## What to build (rules, section 3)

| Requirement | Status | How Unwrap meets it | Phase |
| --- | --- | --- | --- |
| New, created on or after Dec 1, 2026 | Implemented | Repo `pimcabanlit/unwrap` and project `unwrap-pim` created Dec 3; the commit history shows it | — |
| Fits the track's theme (Gifting or holiday games) | Implemented | A gift made for one person, opened with an unwrapping animation, often as a small holiday game ([concept.md](concept.md)). Live since Dec 5: the two sample gifts and the fresh-visitor test's gift | — |
| A featured primitive powers a core feature, not just appears in the code | Implemented | Every gift is a Netlify Agent Runner run on the template site, started by the app through the Agent Runners API; tweaks are follow-up sessions ([architecture.md](architecture.md)). The start, status and tweak routes, the build check and the module are built and tested against a fake of the API (Dec 5); on Dec 5 the two samples and a fresh-visitor gift were made by real runs on production, with tweaks (Phase 6, task 1) | 2, 3 |
| Deployed on Netlify | Implemented | `unwrap-pim` deploys from `main`; production is PR 34's merge (Dec 5, 3:05 PM Manila). The template site `unwrap-gifts-pim` serves `template/` from the Netlify Drop deploy `6b13a3f2f5bb17a916f33e4f` (Dec 5, 1:41 PM), and every gift is a run's Deploy Preview on it (Phase 6, task 3) | 1 |
| Publicly accessible through Dec 31 | Implemented | The template project's production and previews are public (Dec 4). `unwrap-pim` is public too: Netlify reports no password or team login on it, and Pim's phone opened the home page, a sample, the replay and a whole gift logged out on mobile data (Dec 5, Phase 6, task 1) ([netlify-setup.md](netlify-setup.md)) | 5 |
| Free to use, nothing for judges to pay for or install | Implemented | No sign-in, no payment; caps instead of a paywall. The tiangge's sample gifts open with one tap and start no run (built Dec 5; both samples made by real runs on Dec 5 and listed from `SAMPLE_GIFT_TOKENS`), and their links can't be taken down, so they stay up for every judge (Pim, Dec 5). "Watch a gift being made" replays the real run that made the lola sample, so a judge sees the agent at work without starting a run (Dec 5). The fresh-visitor test walked all of it logged out on a phone (Dec 5) | 4 |
| Test credentials if a login is needed | Not planned | No login | — |
| Follows Netlify's Terms of Use | In progress | Documented API surfaces only; one Netlify account | — |
| On a credit-based plan | Implemented | The team was on the credit-based Free plan (checked Dec 3) and is on **Personal** since Dec 5, 12:03 PM Manila (1,000 credits a month), with the AI Credit Usage Limit enforced at 500 credits ([netlify-setup.md](netlify-setup.md)) | — |
| A credit pause doesn't disqualify; the last production deploy before the deadline is judged | — | Noted. The pause came on Dec 5 (lesson 23): the sites stay up, production deploys and Agent Runners wait for credits. Pim moved the team to Personal the same day (Dec 5, 12:03 PM Manila), which lifted the pause, so the final production deploy lands before the deadline | 4 |
| Starter kits and AI tools allowed; the app is substantially Pim's own work | Implemented | Pim came up with the idea and design and directs and reviews the build; Claude Code writes code under review | — |
| No harmful, offensive, adult or misleading content | Implemented | A content check on the answers and tweaks before a run (the word list on every answer, again at the start, and on every tweak: built Dec 5, live since PR 34); the agent edits a fixed template; private links; one-tap takedown | 2, 3 |
| Doesn't collect personal data without saying how it's used | Implemented | The notice is the first thing on `/make`, before any question: what is stored and where, that Claude (by Anthropic, run by Netlify) reads the answers and never the photos, who can open the gift, the one-tap takedown and deleting the draft, deletion by Jan 31, 2027 at the latest, and the two cookies. It is shown again in short before "Build it, Tala!". Live since Dec 5 | 2 |
| No one else's trademarks, characters, music or content without permission | In progress | REVIEW.md rule 10 reports any; the gift prompt forbids them; songs appear as titles only; samples are fictional; the look takes only ideas from Santa Tracker, and every drawing, character (Tala) and sound is Unwrap's own, with fonts under the Open Font License ([look-and-feel.md](look-and-feel.md)) | 4 |
| No malware, nothing unlawful | In progress | The template's content security policy blocks outside scripts and network calls from the agent's game (built Dec 4, checked locally), also as a `<meta>` tag so it holds on a run's preview, where Netlify replaces the header (Dec 5, checked locally with a preview's header; live in the template's Drop deploys since Dec 5, 12:15 PM), and the build check refuses a game that reaches outside its canvas | 1, 2 |

## Who can enter (sections 2 and 5)

| Requirement | Status | Note |
| --- | --- | --- |
| 18 or older, eligible country, not a Netlify employee or judge's family | Implemented | Pim enters solo from the Philippines, which is not on the excluded list |
| One Netlify account per person | Implemented | Team `ephraim-cabanlit`, used for both weeks |
| One app per theme; each a separate, substantially different project | Implemented | Unwrap is the Week 1 Gifting entry. Overnight (Week 2) is a separate project with no shared code, environment variables or Netlify project |

## Submission (section 4 and the facts page)

| Field | Status | Value or plan |
| --- | --- | --- |
| Live site URL | Implemented | `https://unwrap-pim.netlify.app`, public since Dec 5; entered at submission (Dec 6) |
| Track and theme | Implemented | Track 1, Gifting |
| Featured primitive, with a line on how it's used | Implemented | Netlify Agent Runners. The form's box (Dec 6) says how: each gift is one run on the gift template site, started by the app's server code through the Agent Runners API, its current task shown live as Tala at work, tweaks as follow-up sessions and the build check's fix request as one more, with the Loom link, the replay on the home page and the showcase picture |
| How the app uses the primitive: a screenshot or Loom video (the form's field) | Implemented | The showcase picture, "Every gift is one Agent Runners run." (Dec 5, `launch-dec5/showcase/unwrap-agent-runners.png` in the project files), and a 2:19 narrated video at 1080p, Pim's voice over the replay, the change bench, Netlify's run page and a phone unwrapping the lola sample (v4, Dec 5, `launch-dec5/showcase/video/`). Pim approved v4 and put it on Loom on Dec 6: https://www.loom.com/share/383d477070a843549bf9b929586ab484 (public, 1x by default, checked logged out). Entered at submission (Dec 6) |
| Netlify team slug | Implemented | `ephraim-cabanlit` |
| Name and email; teammates | Implemented | Pim, solo (no teammate entered) |
| App name and one-line description | Implemented | Unwrap: "Answer a few questions about someone you love, and a Netlify Agent Runner builds them a small, one-of-a-kind game that you send as a private gift." |
| Code link (optional) | Implemented | https://github.com/pimcabanlit/unwrap, made public by Pim on Dec 6 before the submission (the history was checked first: no tokens, `.env` files or personal email). All rights reserved |
| Entry in English | Implemented | App, docs and submission in English |
| Submitted at netlify.com/unwrapped/submit | Implemented | Dec 6, about 4:37 PM Manila (Phase 6, task 4). Netlify confirmed "Your app is in!"; it appears on the showcase once Netlify has checked it |

## Deadlines and changes (section 6)

| Rule | Status | How Unwrap follows it |
| --- | --- | --- |
| Judged as of the last production deploy before the deadline | Implemented | The pause of Dec 5 morning (the Free allowance ran out) ended when Pim moved the team to Personal that day. The judged deploys are `unwrap-pim` from PR 34's merge (Dec 5, 3:05 PM Manila) and the template's Drop deploy `6b13a3f2f5bb17a916f33e4f`, unless a fix needs one more before Tue Dec 8, 3:59 PM (Phase 6, task 3). Each production deploy costs 15 credits |
| No production deploys after the deadline until winners are announced | Not started | Neither project deploys to production from the deadline until Dec 18. Agent runs make Deploy Previews, not production deploys, so gifts keep working. The caps are set for the launch (5 runs a day, 2 gifts a visitor, PR 34) |

## Judging (section 7)

**Stage one (pass or fail):** fits the theme, meaningfully uses a featured primitive, follows the rules.

| Criterion | Status | How Unwrap passes it |
| --- | --- | --- |
| Fits the theme | Implemented | A gift, wrapped in banig, parol or capiz paper, with a pull-the-ribbon reveal in the gift's own palette (live Dec 5), for a holiday |
| Meaningfully uses a featured primitive | Implemented | Agent Runners is the product: no run, no gift. The elf shows the run's own current task, streamed over Netlify Server. Real runs made the two samples and the fresh-visitor test's gift on Dec 5 |
| Follows the rules | In progress | The rows above |

**Stage two (equally weighted; ties broken by creativity, then use of the primitive, then polish):**

| Criterion | What the rules ask | Status | How Unwrap answers it |
| --- | --- | --- | --- |
| Creativity | How original and delightful the idea and its execution are, and how well it fits the theme | In progress | The gift is software: a game written for one person, from a memory interview, with a pull-the-ribbon reveal. The whole app is a Filipino barrio on Christmas Eve night with Tala the elf and a game at every wait ([look-and-feel.md](look-and-feel.md)). The judge's walkthrough opens on a sample gift ([build-plan.md](build-plan.md)). The recipient can write a note back that only the giver reads (Phase 5, task 4, Dec 5) |
| Use of the Netlify primitive | How meaningfully and effectively the app uses the featured primitive | Implemented | Runs started by the app through the API, not by a developer; follow-up sessions for tweaks; a build check on the diff and preview; questions skipped automatically; credits measured per session; Netlify Server streaming the elf for both Week 1 primitives (Phase 5: spike 8 passed on a Deploy Preview on Dec 5; the stream is built and tested against the fakes, task 2, with polling as the fallback). On production on Dec 5, real runs made the two samples (the lola sample: 3 credits to build, 1 per tweak, the build check passed first time) and the fresh-visitor test's gift, whose Tala bubble changed on its own over the stream from start to ready. The showcase picture and the narrated video show it to the judges |
| Polish | Design, usability, and how reliably it works | In progress | The gift template is built and checked in a browser at 375px and 1280px, with its loading, taken-down and error states, a broken game and hostile content (Dec 4). The app's frame (tokens, self-hosted fonts, top bar, behind-the-scenes drawer, the barrio home) is built, with the other pages as placeholders, checked at 375px and 1280px with reduced motion (Dec 5). The interview and the making page (Tala's bubble, the stations, the catch-the-parols game, and the queued, resting, failed and checked states) are built and checked in Chromium at 375px and 1280px against mocked answers (Dec 5). Phase 4 (Dec 5): every page in every state (34 states: home, interview, workshop, reveal, both not-found pages) is opened by `scripts/check-app.mjs` at 375px and 1280px with reduced motion off and on, with a screenshot, one `h1`, no console error or CSP violation, no sideways scroll and the skip link first; queued, resting and needs-help each have their own Tala. One style for every screen, set in [look-and-feel.md](look-and-feel.md) with a clickable mockup; reduced motion respected, sound on by default but silent until the first tap and one tap to mute (Pim, Dec 5); the template keeps every gift looking finished; empty, loading and error states; mobile first; the queue and the resting message instead of errors; sample gifts that always work. A pasted link previews as a share card from the app's own art, the same for every gift (Phase 5, task 3, Dec 5). A one-minute replay of a real run, from the recording, never invented (Phase 5, task 5, Dec 5). The fresh-visitor test walked the live site on a phone and a laptop with no problem found (Phase 6, task 1, Dec 5) |

## Prizes

Grand prizes ($3,000, $1,500, $1,000) are picked from both tracks, then each track's top three. Each
person can win only one prize. There are no separate bonus prizes to enter.

## Beyond the brief

Things the judges did not ask for, built because they make a gift safe to send:

| Item | Status | Where |
| --- | --- | --- |
| The agent edits two files only, enforced by a build check on the diff | Implemented: the diff rule and the content and game checks are written and tested (`template/assets/content-rules.js`), and the build check that runs them after each session, with one fix request, is built and tested against fakes of the API and the preview (Phase 3, task 2, Dec 5). Shown on real runs on Dec 5: the lola sample's run passed it first time | [architecture.md](architecture.md), The build check |
| A content security policy the agent can't edit, so a gift can't load outside code or send data out | Implemented: written in `template/_headers`, checked locally (a fetch to another origin is blocked) and served on production; on a run's preview Netlify replaces it (Dec 4), so it also goes in the page as a `<meta>` tag (Pim, Dec 4; Phase 2, task 3 in [build-plan.md](build-plan.md)), live in the template's Drop deploys since Dec 5, 12:15 PM Manila | [architecture.md](architecture.md), The template's fence |
| Photos never sent to the agent or put in a deploy | Implemented: photos stay in Unwrap's Blobs; the gift prompt gives the agent only their number, and the template loads them from Unwrap by the gift's ID. The lola sample's drawing loads this way on its live preview (Dec 5) | [architecture.md](architecture.md), Privacy and takedown |
| Unguessable private links, stored only as hashes | Built (Dec 5): 32 random bytes as base64url, shown once; only the SHA-256 is stored, in `links`, and the token travels in request bodies, never in a function's URL or a log (Phase 3, task 3). Tested against in-memory stores | [data-dictionary.md](data-dictionary.md), Conventions |
| One-tap takedown that deletes photos and answers and hides the preview | In progress: built and tested against fakes (Dec 5): one tap (with a confirm) on the reveal page hides the gift at once, deletes the photos, answers, thank-you note and link, archives every run and deletes each session deploy. Spike 7, which checks on a real gift that the preview stops serving, has not run yet; it can use a gift that already exists, so it needs no new run | [architecture.md](architecture.md), Privacy and takedown |
| Caps, a queue and a credit guard, so the site stays up for everyone | Implemented: built and tested against a fake of the API (Dec 5): the visitor's gift, the day's runs, two retries per gift, the queue with its place (moved by the making page's asks, and a second gift starting on its own once the team's slot frees: Phase 4, task 1), the 10-minute pause after a credit refusal with the samples offered, the run time limit, and at most two skipped questions. The home page's workshop sign shows the real line and the pause. Set for the launch on Dec 5: 5 runs a day and 2 gifts a visitor (PR 34), and the AI Credit Usage Limit enforced at 500 credits | [architecture.md](architecture.md), Caps and the queue |
| Credits measured per gift and shown in the cost plan | Implemented (Dec 5): the lola sample's run cost 3 credits to build and 1 per tweak, so about 5 a gift; the launch caps follow from it | [architecture.md](architecture.md), Cost plan |

## Gaps to close

In order of risk to the submission:

1. **Credits and the deadline.** Closed Dec 5: Pim moved the team to Personal at 12:03 PM Manila, the
   AI Credit Usage Limit is enforced at 500 credits, and the template's redeploy, the settings, the two
   sample runs and the final production deploys followed the same day.
2. **Public access.** Closed Dec 5: production and the template's previews open logged out, with
   `noindex` on gifts (Phase 6, task 1).
3. **The core loop has never run for real.** Closed Dec 5: the fresh-visitor test made a gift on a
   logged-out phone (the live bubble, a tweak, the wrap), unwrapped it on a laptop and read the
   recipient's note on the giver's page.
4. **Takedown on a Deploy Preview.** Spike 7 must show that a gift's preview can be made to stop serving.
   If not, the template hides a taken-down gift itself, and the privacy notice says the preview link
   may still load an empty page.
5. **The submission.** Closed Dec 6: Pim submitted the form at netlify.com/unwrapped/submit at about
   4:37 PM Manila, a day ahead of the target, with the Loom video in the primitive's field and the repo
   public as the code link.
