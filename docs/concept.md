# Unwrap concept

Track and theme: Netlify Unwrapped, Track 1 (Week 1), **Gifting**. Featured primitive: **Netlify Agent
Runners**.

Who it is for: **givers**, anyone who wants a meaningful gift for someone they know well (a lola abroad,
a barkada, a partner) a week before Christmas, on a small budget and with no coding or prompting skill.
**Recipients** open what they were given on a phone, with no account. **Judges** open the live site.

The idea and why it was picked come from Pim's use-case recommendation of Dec 3. This page is the
settled version that the other docs build on.

## The problem

Bought gifts often miss. Finder forecast that 53% of US adults would get at least one unwanted gift in
2024. Research from Wharton found that experience gifts make recipients feel more connected to the
giver than material ones. The gifts that land are the ones that show you were paying attention: the
inside joke, the place you both remember, the thing she always burns.

A small website or game made about one person would show that, but making one takes skill and days.
The tools that exist don't close the gap:

- Love-page templates are fixed and made for couples only.
- General AI site builders need prompting skill, and what they make looks like a website, not a gift.
- AI image and card generators make something pretty about no one in particular.

We found no Philippine data on unwanted gifts, so the pain is the thinnest part of this pick. Unwrap's
case rests on delight (creativity) and on a visible, live use of Agent Runners, which are two of the
three things the judges score.

## What Unwrap does

The gift is software. An agent builds a one-of-a-kind microsite or mini-game about the recipient while
the giver watches.

1. **Interview.** Tala, the workshop's head elf, asks a few short questions in a chat (their name and
   who they are to you, an inside joke, a place, a song title, what the gift should feel like, a
   closing message), and the giver adds up to three photos. No prompt writing.
2. **Build.** Unwrap's server code fills a fixed gift prompt with the answers, as quoted data, and starts
   a Netlify Agent Runner run on a separate gift template site through the Agent Runners API. The agent
   fills a few slots and writes one small game. Photos never go to the agent: the gift loads them from
   Unwrap by the gift's ID.
3. **Watch.** While the run works, Tala's speech bubble says in plain words what the agent is really
   doing right now (its exact words one tap away), and the giver plays a small game while they wait.
4. **Tweak.** The giver opens the result and asks for changes in plain words ("make it snow", "call her
   Lola Ising"). Each one is a follow-up session on the same run.
5. **Send.** The giver picks the wrapping paper and ribbon and copies a private link. The recipient
   pulls the ribbon, tears the paper, and the gift opens. They can take it down in one tap.

The whole app is one world: a Filipino barrio on Christmas Eve night, with a countdown to Noche Buena,
sound you can turn on, and something to play at every wait. How it looks, sounds and moves, and the
rules that keep it honest, are in [look-and-feel.md](look-and-feel.md).

### Example

> The giver types "she always burns the rice cake" and adds a photo of her grandmother. A few minutes
> later they open a tiny game where Lola rescues rice cakes from the oven, with her photo on the title
> screen and the giver's message at the end.

The worked example in [data-dictionary.md](data-dictionary.md) follows this gift from the answers to
the files the agent writes. The samples on the live site are fictional people.

## Principles

1. **The agent writes inside a fence.** It may change two files, `gift/content.json` and `gift/game.js`.
   The layout, fonts, photo frames, footer, headers and security policy are fixed in the template, and a
   build check rejects any other change. Variety comes from the game and the words, not from the page
   falling apart.
2. **Code judges the agent, not the agent itself.** Whether a gift is ready comes from the build check
   (the diff's files, the preview answering, `content.json` filling every required slot), never from the
   agent's own summary.
3. **The giver's words are data.** Answers and tweak requests go into the prompt quoted, delimited and
   length-capped, and everything the agent writes is shown as text, never run as HTML in Unwrap.
4. **Private by default.** A gift is reachable only through its unguessable link, it is `noindex`, its
   photos stay in Unwrap's storage, and the recipient can take it down. The interview says plainly what
   is stored, who sees it (an AI agent builds the gift) and how to delete it.
5. **Spending has a ceiling.** Every run spends credits from a team balance that also keeps the sites
   online. Runs are capped per visitor and per day, queued when the team's run limit is reached, and
   stopped by an AI Credit Usage Limit before the balance runs out. Sample gifts need no run.
6. **Review before sending.** The giver sees and can change the gift before anyone else does.
7. **Delight never fakes a signal.** The festive world is decoration around real state: Tala's bubble is
   the run's own current task, the workshop's queue sign is the real queue, and nothing moves forward
   on a timer.

## The parts

1. **The Unwrap app** (`unwrap-pim`): the home page with sample gifts, Tala's interview, the workshop
   where the gift is made, the preview and tweaks, the wrapping and private link, and the reveal. Its
   functions hold the only Netlify token and are the only code that calls the Agent Runners API.
2. **The gift template site**: a separate Netlify project with no build step. It has fixed slots, one
   bounded game component and a strict content security policy. Every gift is one agent run on it, and
   lives on that run's Deploy Preview, because the API can't publish a run to production.
3. **The agent run**: a Netlify Agent Runner session that reads the gift prompt and writes the two files,
   plus follow-up sessions for tweaks and at most one automatic fix request.

How they fit together, and what each Netlify primitive does, is in [architecture.md](architecture.md).

## Positioning

> A card says you remembered. Unwrap makes something only they would get.

- **Against love-page templates:** any relationship, and a game written for this gift, not a fixed page
  with the names swapped.
- **Against AI site builders:** a guided interview instead of a prompt box, a template that keeps the
  result looking like a gift, and a private link with a reveal instead of a website to host.
- **For Netlify:** Agent Runners as an end-user feature. The visitor never sees a repo, a branch or a
  prompt. We found no hackathon entry that uses Agent Runners this way.

## What Unwrap is not

- Not a site builder. Givers can't change the layout or ask for a different kind of site.
- Not a gift shop or a wishlist. Nothing is bought or shipped.
- Not a social network. Gifts are never listed, searched or shown to anyone but the link holder.
- Not a store of memories. A gift's answers and photos are kept for that gift only, and go when it is
  taken down.
