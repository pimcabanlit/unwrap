// The "Behind the scenes" drawer: for the screen you are on, what runs behind it and which Netlify
// primitive does the work (docs/look-and-feel.md, The top bar). Each note's `status` says what is
// built today, so the drawer never claims more than the app does. Update it as each task lands.

import type { ScreenName } from "./routes.ts";

export type Note = {
  title: string;
  what: string;
  behind: string[];
  primitives: Array<[name: string, job: string]>;
  status: string | null;
};

export const NOTES: Record<ScreenName, Note> = {
  home: {
    title: "The barrio: the home page as a place",
    what:
      "One night street instead of a landing page: a swaying parol, a skyline of lit capiz windows, a countdown to Noche Buena, and stalls that hold two finished gifts to unwrap at once.",
    behind: [
      "The page is a React app built by Vite and served from Netlify's CDN.",
      "The sample gifts are ordinary gifts made earlier by real runs. Opening one starts no run and spends no credits.",
      "Gifts are never listed. The stalls only ever show the fictional samples, whose links are a setting on the site.",
      "The workshop sign reads the real line and whether the elves are resting after a credit refusal. It never shows a number it doesn't have.",
    ],
    primitives: [["CDN", "serves the app"], ["Functions", "the API"], ["Blobs", "gift records"]],
    status: "Working: each stall opens its sample's reveal. A stall says \"Opening soon\" until its sample has been made by a real run.",
  },
  make: {
    title: "Tell Tala: an interview that feels like a chat",
    what:
      "Tala asks a few questions one at a time and drops each answer into the memory box. Her lines are fixed lines written for Unwrap, never written by an AI, so the interview costs nothing.",
    behind: [
      "The privacy notice comes first, before any question.",
      "Answers are saved as a draft in Netlify Blobs, under a random gift ID. Only this browser's edit cookie can read or change it.",
      "Photos are resized to JPEG in your browser, then stored in Unwrap's Blobs with their location data removed. The agent never sees them; the gift loads them by its ID through the Image CDN.",
      "A short word list checks each answer as it comes in, and again before the workshop starts.",
    ],
    primitives: [["Functions", "save answers"], ["Blobs", "answers and photos"], ["Image CDN", "resized photos"]],
    status: "Working: the interview saves a draft and its photos, and \"Build it, Tala!\" asks the workshop to start. The workshop opens once Unwrap's Netlify token is set.",
  },
  workshop: {
    title: "The workshop: the agent's real current task",
    what:
      "Tala's bubble shows the Agent Runner's own current task, streamed to the page as it changes. A station lights only when its real signal arrives, never on a timer.",
    behind: [
      "Server code fills the gift prompt with the answers as quoted data and starts an Agent Runner run on the gift template site through the Agent Runners API.",
      "The agent may edit only two files: gift/content.json and gift/game.js.",
      "Netlify Server holds a stream open for this page and sends each change as it happens. If the stream drops, the page asks every few seconds instead, so nothing depends on it.",
      "The build check, not the agent, says when a gift is ready.",
      "When the team's run limit is reached, a gift waits in line instead of failing.",
      "If the agent stops to ask a question, the workshop answers \"decide yourself\", never with the giver's words, so the run doesn't hold the bench.",
    ],
    primitives: [["Agent Runners", "builds every gift"], ["Netlify Server", "streams the elf's progress"], ["Functions", "start the run, and follow it if the stream drops"], ["Blobs", "the gift record"]],
    status: "Built and tested against a stand-in for the Agent Runners API. No real gift has been on the bench yet, so nothing here moves forward until the first run.",
  },
  reveal: {
    title: "Unwrap: the recipient pulls the ribbon",
    what:
      "No sign-in. The recipient pulls the ribbon, tears the paper and the lid pops; then the tab opens the gift itself, which lives on its agent run's Deploy Preview.",
    behind: [
      "A function finds the gift from the private link's hash and serves the reveal page, marked noindex.",
      "With reduced motion on, it opens with one button and a fade.",
      "A wrong link and a taken-down gift show the same plain page.",
      "\"Take this gift down\" sits under the box and deletes the photos and answers. A sample gift's link can't take it down, since every visitor holds it.",
    ],
    primitives: [["Functions", "the reveal page"], ["Deploy Previews", "where the gift lives"], ["Blobs", "the link's hash"]],
    status: "Built and tested against stand-ins. No real gift has been wrapped yet, so no link opens one until the first run.",
  },
  notFound: {
    title: "A wrong turn in the barrio",
    what: "This path isn't one of Unwrap's pages.",
    behind: ["Netlify serves only the app's own routes; any other path gets a plain not-found page."],
    primitives: [["CDN", "redirect rules"]],
    status: null,
  },
};
