# Unwrap

The gift is software: a giver answers a short memory interview, and a Netlify Agent Runner builds a one-of-a-kind microsite or mini-game about the recipient. Netlify Unwrapped hackathon, Week 1. See `CLAUDE.md` for the rules Claude follows here.

**Try it:** https://unwrap-pim.netlify.app. Open one of the two sample gifts on the home page to unwrap a finished gift at once, or make your own (no sign-in). The video walkthrough is on [Loom](https://www.loom.com/share/383d477070a843549bf9b929586ab484).

Unwrap is all rights reserved: the code is public for the hackathon's judges and visitors to read, with no open source license.

## Docs

| Doc | What it holds |
|---|---|
| [docs/concept.md](docs/concept.md) | The problem, what Unwrap does, the principles, positioning |
| [docs/build-plan.md](docs/build-plan.md) | The order of work: decisions, phases with "Done when" tests, risks, the judge's walkthrough, the submission checklist, the spike log |
| [docs/architecture.md](docs/architecture.md) | How one gift flows, the Agent Runners module, caps and the queue, the build check, privacy and takedown, deployment, the cost plan |
| [docs/data-dictionary.md](docs/data-dictionary.md) | The data contract: Blobs keys, the gift record, the interview's limits, settings, and the template's two editable files |
| [docs/netlify-setup.md](docs/netlify-setup.md) | The Netlify setup as it is, how to set it up again, lessons learned, follow-ups |
| [docs/requirements-map.md](docs/requirements-map.md) | Every Netlify Unwrapped rule and judging criterion against what is built |
| [docs/look-and-feel.md](docs/look-and-feel.md) | How Unwrap looks, sounds and moves, screen by screen, with a clickable mockup in [docs/mockup/index.html](docs/mockup/index.html) |

## Pull requests

Every pull request follows `.github/pull_request_template.md` and states its risk tier from [REVIEW.md](REVIEW.md), which also tells the AI reviewer what to report as Important.

## Claude Code setup

This repo ships Netlify's Claude Code setup: `.claude/settings.json` enables Netlify's official plugin (`netlify-skills@netlify-context-and-tools`), `.mcp.json` adds Netlify's hosted MCP server, and `CLAUDE.md` tells Claude which Netlify skill or tool to use for each job.

First run on each machine:

1. Install the Netlify CLI (`npm install -g netlify-cli`, Node 24, which this repo builds on) and run `netlify login` in your own terminal.
2. Open Claude Code in this repo. Accept the prompt to install the Netlify marketplace and plugin, and approve the `netlify` project MCP server if asked.
3. Run `/mcp`, pick `netlify`, and finish the browser sign-in. Run `/plugin` to confirm `netlify-skills` is enabled.
4. Link the folder: `netlify link` for an existing Netlify project, or `netlify init --skip-agent-setup` for a new one. Plain `netlify init` copies the skills into `.claude/skills/` again and duplicates the plugin.

## Claude Code Projects and other cloud sessions

Cloud sessions don't install plugins from this repo or sign in to `.mcp.json` servers, so they get Netlify through the claude.ai Netlify connector instead:

1. Connect Netlify once at https://claude.ai/customize/connectors.
2. Add this repo to the Claude project under its settings, then start a new thread so it clones the repo and loads `CLAUDE.md`.
3. The connector's `get-netlify-coding-context` tool serves the same content as the 16 Netlify skills; `CLAUDE.md` tells Claude how to use it.
