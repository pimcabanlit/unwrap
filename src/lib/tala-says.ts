// Tala's bubble in plain words (Pim, Dec 5: "a user might not understand gift/game.js"). The agent's
// current task is the source, as before: each line below is picked by code from what the agent really
// said it was doing, never on a timer and never by a model, and the bubble keeps the agent's own words
// one tap away. Pure: no clock, no DOM.

/** The rules in order: the first whose pattern matches the agent's task gives Tala's line. */
export const TALA_SAYS: ReadonlyArray<[RegExp, string]> = [
  [/environment ready|setup complete|ready to start/, "Bench cleared. Tools out!"],
  [/configur|setting up|preparing|environment|install/, "Tala is rolling up her sleeves and clearing the bench."],
  [/^using\b|claude|codex|gemini|antigravity/, "The AI behind Tala just clocked in."],
  [/deploy|publish|preview/, "Wrapping a test copy so you can play it."],
  // Reading comes before testing: "cat tools/check-gift.mjs" reads the checker, it doesn't run it. Only
  // what is read itself counts: "ls gift tools && cat gift/content.json" studies the gift (Dec 5, 2:37 PM).
  [/\b(cat|head|tail|less|sed|grep|ls|read(ing)?|view(ing)?|open(ing)?|look(ing)? at|inspect(ing)?)\s+(the\s+)?\S*(check|tool|rule)/, "Reading the workshop's rule book first."],
  [/check-gift|\btest(s|ing)?\b|\bcheck(s|ing)?\b|verif/, "Playing it through to test every part."],
  // Any other reading comes before what is read: "Read file `gift/game.js`" studies the game, it doesn't build it.
  [/\b(cat|head|tail|less|sed|grep|ls|read(ing)?|view(ing)?|open(ing)?|look(ing)? at|inspect(ing)?)\b/, "Studying the gift's pieces before she starts."],
  // The Agent Runner's own write-up of the run (".netlify/results.md"), not a gift file.
  [/results\.md|\bsummar(y|ise|ize|ising|izing)\b|\bwrite-?up\b/, "Jotting down what she made in the workshop log."],
  [/palettes?\b|colou?rs?\b/, "Picking the colours."],
  [/content\.json|\btitles?\b|\bcaptions?\b|\bwords?\b|\bwording\b/, "Writing the words: the title, the photo captions and your message."],
  [/\bmessages?\b|\bletters?\b|\bnote\b/, "Tucking your message into the gift."],
  [/\bsprites?\b|\bdraw(s|ing)?\b|\bcharacters?\b|\bartwork\b/, "Drawing the characters."],
  [/\bcontrols?\b|\btaps?\b|\bkeyboard\b|\btouch\b/, "Making sure a tap or a key makes it go."],
  [/game\.js|\bgames?\b|\bovens?\b|\blevels?\b|\bgameplay\b/, "Building the game, one piece at a time."],
];

/** What Tala says for the agent's current task. */
export function talaSays(task: string): string {
  const text = task.toLowerCase();
  return TALA_SAYS.find(([pattern]) => pattern.test(text))?.[1] ?? "Tala is hard at work on your gift.";
}
