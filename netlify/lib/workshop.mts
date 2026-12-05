// GET /api/workshop: the home page's workshop sign (docs/look-and-feel.md, Home). Every figure on it comes
// from real state: whether Tala's bench is open (the settings a start needs are set), whether the elves are
// resting (the `resting` claim after a credit refusal) and how many gifts wait in line (the queue). Read-only
// and public: it holds no gift IDs, names or tokens, only counts.

import { countInLine, isResting, type ClaimStore, type ListStore } from "./caps.mts";
import { json, problem } from "./http.mts";

export type SignDeps = {
  caps: ClaimStore;
  queue: ListStore;
  now: Date;
  /** The token, the template and CAP_RUNS_PER_DAY are set, so a start can run. */
  open: boolean;
};

/** What the sign says: `open` false is "opening soon"; `resting` is the credit pause; `inLine` the waiting gifts. */
export type WorkshopSign = { open: boolean; resting: boolean; inLine: number };

export async function workshopSign(deps: SignDeps): Promise<Response> {
  try {
    const sign: WorkshopSign = {
      open: deps.open,
      resting: deps.open && (await isResting(deps.caps, deps.now)),
      inLine: deps.open ? await countInLine(deps.queue, deps.now) : 0,
    };
    return json(200, sign);
  } catch (err) {
    console.error(`workshop sign: ${err instanceof Error ? err.message : "failed"}`);
    return problem(500, "server", "The workshop's sign can't be read right now.");
  }
}
