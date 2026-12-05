# Look and feel

How Unwrap looks, sounds and moves, and the rules that keep every screen in that style. The pages of
`unwrap-pim` and the gift template's fixed layout follow this page. **A screen that departs from it
changes this page in the same PR, or doesn't merge.**

**Status (Dec 5):** v1, set by Pim on Dec 3 from the second round of mockups. Built so far (Phase 2, task 1): the tokens, the four self-hosted fonts, the top bar, the behind-the-scenes drawer and home, with the workshop and reveal as placeholders in the same frame (the workshop, the tweak bench, the
wrapping table and the reveal are built since, Phase 2, task 4 and Phase 3). Phase 2, task 2 added the interview: the notice card, Tala's chat, the chips, the memory box filling with its nine tokens, the photo step and a review card (capiz, every answer with "Change").

**The reference** is the clickable mockup in [mockup/index.html](mockup/index.html): open it in a
browser and press the ⓘ button on any screen for what runs behind it. Where this page and the mockup
differ, this page wins. The mockup's shortcuts are listed under "Mockup only" below.

## The idea

Unwrap is a place, not a form: **a Filipino barrio on Christmas Eve night**, where a workshop of elves
builds gifts. Every screen is somewhere in that barrio, so the giver walks through a world instead of
filling in pages.

The inspiration is Google's Santa Tracker, for what keeps people there: one world to explore, a
countdown, characters at work, small games at every turn, and sound. **Only those ideas are borrowed.**
Its art, characters, names, layout and sounds are never copied, traced or imitated, and nothing from it
is in this repo (hackathon rules; `REVIEW.md`, rule 10). The look is ours: parols, capiz windows, bahay
na bato, a jeepney, banig, rice cakes, Noche Buena.

| Screen | Where it is in the barrio | What makes it a place |
| --- | --- | --- |
| Home | The plaza at night, then the tiangge, the workshop window and the jeepney route | A swaying parol, a skyline of lit capiz windows, bulb-light dividers, stalls that hold the two sample gifts |
| Interview | A chat with Tala, the workshop's head elf | Tala asks one question at a time and drops each answer into a memory box ("3 of 9 memories") |
| Making | The workshop | Tala at the bench with the agent's current task in a speech bubble, a row of stations, and a game while you wait |
| Preview and tweaks | The tweak bench | The gift on an easel; each of the two tweaks is a coin |
| Send | The wrapping table | Paper and ribbon to pick, a gift tag with the names, then the private link |
| Reveal | The box itself | Pull the ribbon, tear the paper, the lid pops |
| The gift | The template's own page | Its palette, the photo in a ring, then "Play the game" and "Open the message", each a panel over the gift |

## Rules

1. **Something always moves, nothing waits on it.** Every screen has life (a parol sways, bulbs blink,
   Tala bobs), but no animation blocks a click, and every long one can be skipped.
2. **Every signal is real.** Anything that looks like progress or state comes from real data, never a
   timer: Tala's bubble is picked by code from the run's `current_task`, with its exact words one tap away; a station lights only from a real
   signal (see Making below); the workshop sign's "benches free" and "in line" come from the queue; the
   "Checked!" stamp lists the build check's real results. If there is no signal, nothing moves forward.
3. **Every wait is play.** The making page has a game while the run works, and the gift is a game.
   Nobody stares at a spinner.
4. **Tala's lines are ours.** Tala speaks fixed lines written in the app, chosen by code, never by a
   model. She may echo the giver's answer back (as text, never markup), and that is the only giver text
   in her mouth.
5. **Filipino Christmas, our own.** Tagalog where it is warm and clear ("Salamat", "Maligayang
   Pasko!"), English for everything a judge must understand, gift tags included ("For Lola Ising";
   Pim, Dec 5: judges might not read "Para kay"). No third-party characters, brands,
   music or lyrics.
6. **Phone first.** Designed at 375px, checked at 1280px. No sideways scroll at any width.

## Colour

Dark night, warm light. One meaning per colour. Tokens are CSS custom properties on `:root`.

| Token | Hex | Meaning |
| --- | --- | --- |
| `--night` | `#130D33` | The page background: the night sky |
| `--night-2` | `#1F1656` | Raised panels on the night |
| `--plum` | `#36206B` | Cards, the chat, the workshop frame |
| `--ink` | `#FFF5E6` | Text on the night |
| `--dim` | `#C2B8E6` | Secondary text on the night |
| `--gold` | `#FFC83D` | The main action and the giver's own words (their chat bubbles, the countdown) |
| `--magenta` | `#FF4D8D` | The headline action ("Make a gift", "Build it, Tala!") and celebrations |
| `--teal` | `#22CDB8` | Passed and done: the build check's ticks, finished stations |
| `--red` | `#E8392F` | Festive red: stall awnings, ribbons, the jeepney. Never an error on its own |
| `--leaf` | `#2DA45E` | Christmas green: elves, ribbons, wreaths |
| `--capiz` | `#F5EEDB` | Paper surfaces: Tala's bubble, the privacy promise, gift tags |
| `--wood` | `#8A5A2B` | Benches, easels, the workshop window |

Errors use a capiz card with red text and say what to do next. Text meets WCAG AA contrast on its
background; `--dim` is for text of 15px or more.

**The gift has its own palette.** The template's palettes (`parol`, `noche-buena`, `snowfall`, `sunny`,
`midnight`; [data-dictionary.md](data-dictionary.md)) belong to the gift, not to Unwrap. The reveal and
the gift switch to the gift's palette (the reveal reads it from the gift record), so the recipient's
screen feels like their gift, not like the app. The palettes, fixed in `template/assets/palettes.js`:

| Palette | Feels | `background` | `primary` (title, buttons) | `accent` | `text` |
| --- | --- | --- | --- | --- | --- |
| `noche-buena` | Deep red and gold | `#3A1013` | `#F2C14E` | `#2F6B47` | `#FFF4E0` |
| `parol` | Indigo and gold | `#241052` | `#FFC83D` | `#FF4D8D` | `#FFF5E6` |
| `snowfall` | Light blue | `#E8F1F8` | `#1D4E7A` | `#C8352C` | `#14233A` |
| `sunny` | Warm yellow | `#FFF1C9` | `#A63A0B` | `#2A8A50` | `#3B2412` |
| `midnight` | Navy and light blue | `#0B1530` | `#9FD3FF` | `#FFC83D` | `#EEF3FF` |

In each, `text` on `background` meets AA (4.5:1), `primary` on `background` meets the large-text level
(3:1), and the letter's swapped colours (background-coloured ink on a text-coloured card) meet AA;
`tests/palettes.test.mjs` checks all three. The gift uses Unwrap's four fonts, self-hosted in the
template (`template/assets/fonts/`, each with its OFL licence), so it loads nothing from outside.

## Type

| Role | Font | Used for |
| --- | --- | --- |
| Display | Bagel Fat One | Headlines, the logo, scene titles, the "Checked!" stamp |
| Body | Nunito (600, 800, 900) | Everything people read |
| Mono | Space Mono | Small labels in capitals, the countdown, the agent's own words behind "Peek at Tala's techy notes" |
| Hand | Caveat | Gift tags, signatures, "Opening soon" stickers |

All four are under the SIL Open Font License. The app **self-hosts** them; it doesn't load them from
Google Fonts at run time. The template self-hosts its own fixed fonts too: its content security policy
blocks outside fonts, and the agent never picks a font.

## Shapes

- Chunky and rounded: 16 to 24px corners on cards, fully round buttons.
- Hard offset shadows instead of soft ones: a button sits on a darker copy of itself, 4px down
  (`box-shadow: 0 4px 0 <darker>`), and presses down when tapped.
- Strings of bulb lights divide the home page's districts.
- Illustrations are flat SVG drawn for Unwrap: no stock art, no photos except the giver's own.
- Drawn the way the thing is built (Pim, Dec 5). Tala's pictures go back to front: her bob, pointed
  ears tucked under her face, the face, then her green hat over it, its gold band on her forehead and its
  tip flopping to one side with the star. Her sleeves end in hands: one grips the mallet's handle with
  the thumb over it, one holds the ticket, one waves open. A gift's ribbon has an edge shade and a sheen,
  passes under the lid's shadow, and ends in a bow with two loops, a knot and two notched tails; the
  reveal's "pull" is the ribbon's loose end, and the tag hangs on a string from the bow.

## Motion

- Ease with a little overshoot for things that arrive (a stamp thumps in, a token drops into the box).
- Confetti only for real wins: the gift built and checked, the box opened, the game won. Once each.
- **Reduced motion** (`prefers-reduced-motion: reduce`): every animation has a still version. Parols
  stop swaying, the jeepney parks, confetti is off, and the reveal is one "Open" button with a fade.
  The waiting game and the gift's game get `api.reducedMotion` and slow down.

## Sound

- **On by default** (Pim, Dec 5). Browsers let a page play sound only after the visitor's first tap or
  key press, so the music starts on that first touch anywhere on the page; the sound button in the top
  bar mutes it (and turning sound on again counts as the tap). The choice lives in memory only, never in
  storage, so the privacy notice's two cookies stay the only things kept.
- Short sounds made in the browser with the Web Audio API: a chime, a pop, a blip, a rip, a fanfare.
  No audio files and no third-party sounds or music. The gift's song is a title only.
- On the home page and in Tala's chat (the interview), a quiet Christmas loop of our own plays with the maracas kept in
  (Pim, Dec 5: "christmas-y and festive ... with the maracas essence", not game-like): sleigh bells on
  every eighth note, maracas on the offbeats with a roll every second bar, warm pad chords, a soft bass
  and a glockenspiel tune in G major, in a little reverb, made with Web Audio (`LOOP` in
  `src/lib/sound.ts`). It fades in, carries on without a break from the home page into the chat, and stops when the visitor
  mutes or leaves both.
- Sound adds to a moment, never carries it: everything works muted.

## The top bar

On every screen of `unwrap-pim`, fixed at the top:

- **The logo**, back to home.
- **A countdown to Noche Buena**: days, hours, minutes and seconds to midnight starting Dec 25, Manila
  time, whatever the visitor's time zone. From then until Dec 31 it reads "Maligayang Pasko!".
- **Sound** on and off.
- **ⓘ Behind the scenes**: a drawer that says, for the screen you are on, what runs behind it and which
  Netlify primitive does the work. It is for judges and the curious, and it is the plain-words answer
  to "use of the primitive".

## Screen by screen

**Home.** The headline "Give a gift built for someone you love" (no full stop; Pim, Dec 5) with "Make a gift" (no arrow, so it doesn't seem to point at its neighbour) and "See a gift made", which
opens the replay, then a text link "Or unwrap a finished sample" to the tiangge (Pim, Dec 5), and
a little below them one parol hanging from a string of bulb lights strung across the street, like the
bulbs that divide the page, swaying from its ring
(Pim, Dec 5: no kicker or lead line above or below the headline, no small parols at the sides, and the wire as a
string of bulbs on a thin soft-gold wire, not a dark one; the headline says "someone you love", since
"them" sounded transactional). The night around it moves slowly: a crescent moon that glows (not on a phone, where it would crowd the headline), four-point
sparkles that twinkle at the sides, a shooting star now and then, fireflies drifting up from the street,
and two layers of stars drifting at different speeds; a sparse starfield drifts behind the rest of the
page too. None of it moves with reduced motion. The route's three stops put each title beside its
number, with the line under both. Below: the tiangge with the two sample gifts as stalls (one tap unwraps one, no run), the workshop window
with its real sign, the jeepney route with the three stops (tell Tala, watch it get built, wrap and
send), and the privacy promise on capiz. Built Dec 5: a stall with a live sample behind it is a link with
"For {recipient}", "from {giver}" and "Unwrap it", in the sample's own paper and ribbon; one with none
says "Opening soon" with what it will hold, and while the list loads it says "Setting out the gift…". The
sign says "The bench opens soon" until a start could run, "The elves are resting" during the credit pause,
or how many gifts are in line, from `GET /api/workshop`; it never shows a "benches free" count, since
Netlify gives none.

**Interview.** The privacy notice comes first, as a capiz card at the top of the chat, before Tala asks
anything (what is stored, that an AI agent builds the gift from the answers, that photos stay in Unwrap,
how long it is kept, and the one-tap takedown). Then Tala's chat, one question per bubble, the composer
below with the cap shown as you type (`12 / 300`). Lists are tap-to-pick chips. The photo step says
plainly that photos stay in Unwrap. The memory box fills as answers come in; on a wide screen it sits level with the middle of the chat. Before the build, the notice
is shown again in short, then "Build it, Tala!". The chat's header names Tala as "Head elf", and "Start
over" is a quiet outlined pill, not an underlined link (Pim, Dec 5). The memory box is open at the top:
each answer drops in as a token that settles into tissue paper inside it, its lower half hidden by the
box's front, the first in front and later ones further back (`MemoryBox` in `src/art/art.tsx`). A refusal that waiting fixes (the elves resting, a full line, today's
caps, the bench not open yet) is shown in Tala's words with "Unwrap a sample gift meanwhile" beside it.
Once this browser's gift is wrapped or taken down, "Make a gift" starts a new interview, and the notice
links the wrapped one ("Your last gift is wrapped. See it, and any note back"; Pim, Dec 5).

**Making.** Tala hammers at the bench, her mallet swinging out and down to her right, never back over her head (Pim, Dec 5). Her bubble, labelled "Tala's current task", says what she is doing
in plain, playful words ("Writing the words: the title, the photo captions and your message.", "Building
the game, one piece at a time."), never a file name or a command (Pim, Dec 5: a giver won't know what
`gift/game.js` is). Code picks the line from the run's real `current_task` by a fixed list of rules
(`src/lib/tala-says.ts`), never a timer and never a model, and the exact words (cut to 140 characters, as
text) stay one tap away under "Peek at Tala's techy notes". During the last check the label is "The last
check". The bubble also shows how long the run has gone and how long a gift usually takes. The bubble changes as the run does,
over Netlify Server's stream, and looks the same when the page falls back to polling. Below her, eight stations: Brief,
Palette, Words, Message, Oven, the game's sprite, Controls, Check. A station lights when its signal
arrives:

| Station | Lights when |
| --- | --- |
| Brief | The run has started (`running`) |
| Palette to Controls | The `current_task` text mentions that station's work (a fixed keyword list in code). A station never goes back out, and the bubble stays the source of truth |
| Check | The build check runs; its three ticks are its real rules |

A small Tala walks along the conveyor under the stations to the one a real signal lit, and stands by
the last one lit between tasks (Pim, Dec 5: she should move, not only hammer). The waiting game (catch
the falling parols) sits under the stations in a gold-edged card headed "Play while you wait", a few
parols already falling and "Tap the parols!" on it until the first catch; a pink "Play while you wait ↓"
in Tala's bubble takes the giver to it, so it is seen. The queued ("Tala's next in line",
with the real place), resting (the elves are resting, with the samples) and needs-help states each get
their own Tala picture and one clear button. Built Dec 5 (`TalaWaiting` in `src/art/art.tsx`): queued, Tala holds up a ticket with
the real place; resting, she sleeps on a pillow under a drifting Zzz, with "Try again" and the sample
stalls; needs-help, she waves for a hand with a worried face, with "Try again". The Zzz and the wave move
only when motion is allowed. Queued shows the sample stalls too, to fill the wait.

**Replay ("Watch a gift being made", `/workshop/replay`).** For a judge who won't start a run: the lola
sample's whole trip in about a minute, opened by the home page's "See a gift made" and from the workshop
band. Three acts, named at the top (the current one gold, the others the same quiet shade, done or not): Tala's chat with the sample's fictional answers (her own fixed lines
from `src/lib/talk.ts`, the drawn photo as a polaroid), the workshop, and "Checked and ready" (saying the giver then asked for two small changes and wrapped it, as
happened) with "Pull the ribbon" on the real sample and "Make your own", both inside Tala's bubble so they are seen at once (Pim, Dec 5). The workshop act is the real run's status answers, recorded on production on
Dec 5 (asked every 3 seconds), in order and at their real spacing played 3 times faster; the bubble, the
stations (by the live rules) and a log of each recorded step with its real time (Tala's plain line, the
recorded words under it) all come from the recording, so the "never a timer" rule holds: the timer only plays back what happened, and the page says
so: the lead says every step is one Tala really took, and during the workshop the bubble reads "0:35 into
the real run · playing 3× faster" (no kicker over the title; Pim, Dec 5). "Skip to the workshop", "Skip to
the end", "See entire trace" (beside it during the workshop: the end, scrolled to the run's whole log) and
"Watch again" are text buttons. With reduced motion everything shows at once. Built Dec 5 (`src/pages/Replay.tsx`,
`src/lib/replay.ts`).

**Preview and tweaks.** The gift on the easel, a picture of its Deploy Preview (a preview can't be framed;
"Play the whole gift" opens it). Two coins for the two
tweaks; spending one starts a follow-up session and Tala goes back to work. Ideas to tap ("make it snow",
"use her nickname"). "Play the whole gift" and "Wrap it up". Built Dec 5 (`src/components/TweakBench.tsx`)
as the workshop's ready screen: until the gift's picture exists the easel shows the "Checked!" stamp, a
spent coin dims instead of flying off, and a change that didn't make it shows its message on a capiz
note in place of the box. "Wrap it up" opens the wrapping table (Phase 3, task 3). Pim, Dec 5: the
heading is just "Change anything" (no kicker, no "Only you can see this", no "Your change" label), the
"Checked!" stamp sits clear of its ticks, and "Play the whole gift" first shows a capiz popup: the gift
opens in a new tab to play through, then come back to this tab and press "Wrap it up", which makes the
private link. "Wrap it up" stays shut ("Play the whole gift first. Then you can wrap it.") until this
version of the gift has been opened; a tweak makes a new version, so it asks again. The wrapped page has
"Make another gift".

**Send.** Pick the paper (banig, parol, capiz) and the ribbon (leaf green, gold, red), stored as the
gift's `wrap`; the tag shows the recipient's and giver's names from the answers. "Wrap it and get the
link" shows the link once, with Copy and "Open it as they will". Built Dec 5
(`src/components/WrapTable.tsx`): the tag reads "For {recipient}" and "from {giver}" and isn't
edited (the mockup's tag fields became the answers' names), a line under the buttons says a wrapped gift
takes no more changes, the link card takes the focus so it is in view and read out, and a wrapped gift's
workshop page says its link was shown once.

**Reveal.** The gift's palette, the box in the chosen paper and ribbon, the tag ("For Lola Ising,
from Mara", on a string tied to the bow), and the hint "Pull the ribbon". Drag the ribbon (or tap, or Enter) to untie it, tap the
paper to tear it, and the lid pops, then the tab opens the gift. "Take this gift down" sits under the box (a sample gift shows "Everyone can open it, so it stays up for
the next visitor" there instead; Pim, Dec 5). No sign-in,
`noindex`. A link pasted into a chat previews as the share card: the box in parol paper and a gold
ribbon under the night sky, "A gift for you" and "Pull the ribbon to open it", the same for every gift
(`public/share/gift.jpg`; the home page's card says "Give a gift built for someone you love"). Built Dec 5 (`src/pages/Reveal.tsx`): three taps tear the paper, the scene and the hint take
the gift's palette, confetti flies when the lid pops, and with reduced motion the box shows with one
"Open" button and the page fades. "Take this gift down" opens a confirm ("Take this gift down?", "Keep
it", "Take it down") in place; after it, and for an unknown link, the page is the plain grey "This gift
was taken down." or "This gift isn't here any more."
Above the takedown, "Write back to Mara" (a button in the gift's colour) opens a cream card like the
confirm: "A note for Mara", a box for up to 500 characters with its count, "Only Mara reads this. Writing
again replaces it.", "Not now" and a green "Send". Sent, the card becomes one line, "Sent. Mara will see
it on the page where they made this gift.", with "Write it again". A sample gift has neither button. The
giver's "Your gift is wrapped" page shows the note under "Play the whole gift" as a capiz card: "A note
back" and the day in small caps, then the words in Caveat (Phase 5, task 4).

**The gift.** The template's fixed layout, sized to fit a phone's screen without much scrolling (Pim,
Dec 5): the title and subtitle, the photo in a ring with its caption, then two big buttons, "Play the
game" and "Open the message", then the song title. There is no "For … · from …" line. Each button opens
a panel over the gift with "← Back" at its top (Escape works too), and the gift behind it is inert. The
game's panel has the game's title, its how-to-play line, the game, and "Open the message" under it; the
message's panel has "A message from {giver}", the letter unfolding, and "Play the game". Neither locks
the other, so no one is kept from the letter by a game they can't win. The game starts the first time
its panel opens. The game draws no control hints in a corner: the how-to-play line above it says them.
Before it opens, the gift shows a wrapped box while it asks Unwrap whether it is live; a gift that was
taken down says "This gift isn't here any more.", and one Unwrap can't answer for says so with a retry.
Winning throws a little confetti (none with reduced motion), shows the win line under the game and
makes its "Open the message" glow. The layout is one
column up to 560px wide, from 375px phones to desktops.

## Accessibility

- Every interaction has a keyboard path: the chips, the ribbon (Enter or Space), the tear, both games.
- Focus is always visible (a gold ring).
- Buttons are at least 44px tall on phones.
- Live text (Tala's bubble, the memory count) is announced politely to screen readers.
- Nothing depends on colour alone: stations get a tick, not just a colour.
- Every page and state has one `h1` (a visually hidden one where the design shows none: the interview,
  the workshop's bench) and the first Tab reaches "Skip to the page". `scripts/check-app.mjs` checks
  both on every state, at 375px and 1280px, with reduced motion off and on.

## Mockup only

The mockup fakes what needs a server. The real app doesn't:

- Its stations advance on a timer, and "Skip ahead" jumps to the end. The real ones follow the table
  above.
- Its answers are pre-filled with Mara's, and Tala's chat starts over on a tap.
- The state buttons under the workshop, the "whole journey" menu and the "Now you're Lola" toast exist
  to tour the mockup.
- The second sample stall says "Opening soon"; the real home has both samples.
- The gift is drawn inside the page instead of opened from a Deploy Preview, and its takedown button is
  inside the gift. In the real app the takedown belongs to the reveal page, under the box
  ([architecture.md](architecture.md)), because the template can't change a gift.
- Its interview shows the full privacy notice only before the build. The real one shows it before the
  first question, because the answers are saved as they come in.
- It loads its fonts from Google Fonts.
- Its drawings are HTML strings set with `innerHTML`. The app draws the same art as React elements
  (`src/art/art.tsx`), so no string ever becomes markup.
