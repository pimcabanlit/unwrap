// The wrap, the private link, the reveal and the takedown (netlify/lib/links.mts), against in-memory
// stores and a fake of the Agent Runners API: no token, no run and no credits.

import { test } from "node:test";
import assert from "node:assert/strict";
import { AgentRunners } from "../../netlify/lib/agent-runners.mts";
import { createDraft, giftLive, type Deps } from "../../netlify/lib/drafts.mts";
import { readGift, writeGift, type GiftRecord } from "../../netlify/lib/gift-record.mts";
import { LINK_MESSAGES, listSamples, makeLink, revealGift, SAMPLES_MAX, sampleTokens, takeDown, tokenHash, TOKEN, type LinkDeps } from "../../netlify/lib/links.mts";
import { tweaksLeft } from "../../netlify/lib/status.mts";
import { TWEAK_PROMPT } from "../../prompts/prompts.generated.mts";
import { tweakGift } from "../../netlify/lib/tweak.mts";
import { FakeAgentRunners, fakeSession, RUN_ID, type FakeRequest } from "./support/fake-agent-runners.mts";
import { fakeJpeg, MemoryJsonStore, memoryDeps } from "./support/memory-stores.mts";

const SITE = "https://unwrap-pim.netlify.app";
const PREVIEW = "https://6b13d2e4f5a6b7c8d9e0f1a1--unwrap-gifts-pim.netlify.app/";
const BUILD_DEPLOY = "6b13d2e4f5a6b7c8d9e0f1a1";
const TWEAK_DEPLOY = "6b13d2e4f5a6b7c8d9e0f1a2";
const EARLIER_RUN = "6b13a0c1d2e3f4a5b6c7d8aa";
const EARLIER_DEPLOY = "6b13d2e4f5a6b7c8d9e0f1a0";
const lola = {
  recipientName: "Lola Ising", giverName: "Mara", relationship: "lola",
  insideJoke: "Every Christmas she burns the rice cake and says it's the smoky kind on purpose.",
  place: "", songTitle: "", feel: "funny", message: "",
};

type World = ReturnType<typeof memoryDeps> & { links: MemoryJsonStore; fake: FakeAgentRunners; link: LinkDeps };

function world(withRunner = true): World {
  const base = memoryDeps();
  const fake = new FakeAgentRunners();
  const links = new MemoryJsonStore();
  const runner = withRunner
    ? new AgentRunners({ token: "test-token-not-a-real-one", siteId: "template-site-id", deployId: "template-deploy-id", agent: "claude", model: "claude-haiku-5-5", effort: "low" }, fake.env())
    : null;
  const link: LinkDeps = { gifts: base.gifts, answers: base.answers, photos: base.photos, links, caps: base.caps, notes: new MemoryJsonStore(), now: base.now, runner, sampleTokens: [] };
  return Object.assign(base, { links, fake, link });
}

/** A ready gift on PREVIEW, with a build and a tweak session and two photos. */
async function readyGift(w: World, changes: Partial<GiftRecord> = {}) {
  const res = await createDraft(new Request(`${SITE}/api/gifts`, {
    method: "POST", body: JSON.stringify(lola), headers: { "content-type": "application/json", origin: SITE },
  }), w as Deps);
  const { giftId } = (await res.json()) as { giftId: string };
  const edit = w.jar.set.splice(0).find((c) => c.name === `unwrap_edit_${giftId}`)!;
  const gift = (await readGift(w.gifts, giftId))!;
  const session = (id: string, kind: "build" | "tweak", deployId: string) => ({
    id, kind, startedAt: "2026-12-05T09:30:01.000Z", state: "done", creditsUsed: 4, deployId, deployUrl: `https://${deployId}--unwrap-gifts-pim.netlify.app`,
  });
  await writeGift(w.gifts, {
    ...gift, state: "ready", runId: RUN_ID, palette: "noche-buena", preview: PREVIEW,
    sessions: [session("6b13a0c1d2e3f4a5b6c7d8f0", "build", BUILD_DEPLOY), session("6b13a0c1d2e3f4a5b6c7d8f1", "tweak", TWEAK_DEPLOY)],
    updatedAt: "2026-12-05T09:35:00.000Z", ...changes,
  });
  for (const n of [1, 2]) await w.photos.put(`${giftId}/${n}`, fakeJpeg(800, 600, {}), { contentType: "image/jpeg", width: 800, height: 600, uploadedAt: "2026-12-05T09:29:00.000Z" });
  return { giftId, cookie: `${edit.name}=${edit.value}` };
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}${path}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: SITE, ...headers } });

async function wrap(w: World, d: { giftId: string; cookie: string }, body: unknown = { paper: "parol", ribbon: "gold" }, headers: Record<string, string> = {}) {
  const res = await makeLink(post(`/api/gifts/${d.giftId}/link`, body, { cookie: d.cookie, ...headers }), w.link, d.giftId);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

async function reveal(w: World, token: unknown, headers: Record<string, string> = {}) {
  const res = await revealGift(post("/api/reveal", { token }, headers), w.link);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

async function down(w: World, token: unknown, headers: Record<string, string> = {}) {
  const res = await takeDown(post("/api/reveal/takedown", { token }, headers), w.link);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

const tokenOf = (link: string) => link.replace(/^\/g\//, "");
const ops = (w: World) => w.fake.requests.map((r) => `${r.method} ${new URL(r.url).pathname.replace("/api/v1", "")}`);
const GONE = { status: 404, body: { live: false, message: LINK_MESSAGES.gone } };

test("wrapping a ready gift makes its link once: a 32-byte token whose SHA-256 alone is stored", async () => {
  const w = world();
  const d = await readyGift(w);
  const made = await wrap(w, d);
  assert.equal(made.status, 201);
  assert.deepEqual(made.body.wrap, { paper: "parol", ribbon: "gold" });
  assert.match(made.body.link, /^\/g\/[A-Za-z0-9_-]{43}$/);
  const token = tokenOf(made.body.link);
  assert.ok(TOKEN.test(token));
  assert.equal(Buffer.from(token, "base64url").length, 32);

  const hash = await tokenHash(token);
  assert.deepEqual([...w.links.data.keys()], [hash], "only the hash is a key");
  assert.deepEqual(await w.links.get(hash, { type: "json" }), { giftId: d.giftId, createdAt: w.link.now.toISOString() });
  const stored = JSON.stringify([...w.gifts.data.values(), ...w.links.data.values(), ...w.caps.data.values()]);
  assert.ok(!stored.includes(token), "the token itself is stored nowhere");

  const gift = (await readGift(w.gifts, d.giftId))!;
  assert.deepEqual([gift.state, gift.wrap, gift.linkCreatedAt], ["ready", { paper: "parol", ribbon: "gold" }, w.link.now.toISOString()]);
  assert.equal(tweaksLeft(gift, 2), 0, "a wrapped gift takes no more changes");
  assert.deepEqual([...w.caps.data.keys()].filter((k) => k.includes("/start/")), [], "the lock is released");

  const again = await wrap(w, d, { paper: "capiz", ribbon: "red" });
  assert.deepEqual(again, { status: 409, body: { error: { code: "wrapped", message: LINK_MESSAGES.wrapped } } });
  assert.equal(w.links.data.size, 1, "never a second link");

  const tweaked = await tweakGift(post(`/api/gifts/${d.giftId}/tweak`, { tweak: "make it snow" }, { cookie: d.cookie }),
    { ...w.link, tweakPrompt: TWEAK_PROMPT, tweaksPerGift: 2 }, d.giftId);
  assert.equal(tweaked.status, 409);
  assert.equal(((await tweaked.json()) as any).error.code, "wrapped");
  assert.equal(w.fake.requests.length, 0, "no session for a wrapped gift");
});

test("a wrap is refused for another browser, another site, a gift that isn't ready, and a paper or ribbon not on the list", async () => {
  const w = world();
  const d = await readyGift(w);
  const other = await readyGift(w);
  const refused = async (res: Promise<{ status: number; body: Record<string, any> }>, status: number, code?: string) => {
    const r = await res;
    assert.equal(r.status, status);
    if (code) assert.equal(r.body.error.code, code);
  };
  await refused(wrap(w, { giftId: d.giftId, cookie: other.cookie }), 403);
  await refused(wrap(w, { giftId: d.giftId, cookie: "" }), 403);
  await refused(wrap(w, d, undefined, { origin: "https://evil.example" }), 403);
  await refused(wrap(w, d, { paper: "newspaper", ribbon: "gold" }), 400, "bad_wrap");
  await refused(wrap(w, d, { paper: "parol", ribbon: "<b>" }), 400, "bad_wrap");
  await refused(wrap(w, d, "parol"), 400, "bad_wrap");
  await refused(wrap(w, { giftId: "not-a-gift", cookie: d.cookie }), 404);

  const building = await readyGift(w, { state: "building" });
  await refused(wrap(w, building), 409, "not_ready");
  const unchecked = await readyGift(w, { preview: null });
  await refused(wrap(w, unchecked), 409, "not_ready");
  assert.equal(w.links.data.size, 0);
  assert.equal((await readGift(w.gifts, d.giftId))!.linkCreatedAt, null);
});

test("a wrap and a tweak can't cross: the gift's one lock refuses the second", async () => {
  const w = world();
  const d = await readyGift(w);
  const gift = (await readGift(w.gifts, d.giftId))!;
  await w.caps.setJSON(`gift/${d.giftId}/start/${gift.updatedAt}`, { at: w.link.now.toISOString() });
  const busy = await wrap(w, d);
  assert.deepEqual([busy.status, busy.body.error.code], [409, "busy"]);
  assert.equal(w.links.data.size, 0);
});

test("the reveal answers a live gift's box, and every miss alike: unknown, malformed, missing, taken down", async () => {
  const w = world();
  const d = await readyGift(w);
  const token = tokenOf((await wrap(w, d)).body.link);
  const live = await reveal(w, token);
  assert.deepEqual(live, {
    status: 200,
    body: { live: true, palette: "noche-buena", wrap: { paper: "parol", ribbon: "gold" }, to: "Lola Ising", from: "Mara", preview: PREVIEW, sample: false },
  });
  assert.ok(!JSON.stringify(live.body).includes("rice cake"), "the reveal sends the tag, never the interview's answers");

  const forged = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
  for (const bad of [forged, "", "x".repeat(43), `${token}=`, 42, null, { token }, "../" + token.slice(3)]) {
    assert.deepEqual(await reveal(w, bad), GONE, String(bad));
  }
  assert.equal((await reveal(w, token, { origin: "https://evil.example" })).status, 403);

  // A wrapped gift with no checked preview (a record from before Dec 5) is not live either.
  const old = await readyGift(w);
  const oldToken = tokenOf((await wrap(w, old)).body.link);
  const record = (await readGift(w.gifts, old.giftId))!;
  await writeGift(w.gifts, { ...record, preview: null });
  assert.deepEqual(await reveal(w, oldToken), GONE);

  // After the retention date nothing opens.
  w.link.now = new Date("2027-02-01T00:00:00.000Z");
  assert.deepEqual(await reveal(w, token), GONE);
});

test("one tap takes a gift down: hidden at once, photos, answers and link deleted, runs archived and every deploy deleted", async () => {
  const w = world();
  const d = await readyGift(w, { earlierRuns: [EARLIER_RUN] });
  const token = tokenOf((await wrap(w, d)).body.link);
  const listed: Record<string, Record<string, unknown>[]> = {
    [EARLIER_RUN]: [fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8a0", agent_runner_id: EARLIER_RUN, state: "error", deploy_id: EARLIER_DEPLOY })],
    [RUN_ID]: [fakeSession({ state: "done", deploy_id: BUILD_DEPLOY }), fakeSession({ id: "6b13a0c1d2e3f4a5b6c7d8f1", state: "done", deploy_id: TWEAK_DEPLOY })],
  };
  w.fake.route = (req: FakeRequest) => {
    const run = Object.keys(listed).find((id) => new URL(req.url).pathname.endsWith(`/agent_runners/${id}/sessions`));
    if (run) return { status: 200, body: listed[run] };
    if (req.url.endsWith("/archive")) return { status: 202 };
    if (req.method === "DELETE") return { status: 204 };
    return undefined;
  };

  assert.deepEqual(await down(w, token), { status: 200, body: { takenDown: true } });
  const gift = (await readGift(w.gifts, d.giftId))!;
  assert.deepEqual([gift.state, gift.takenDownAt, gift.preview, gift.error], ["taken_down", w.link.now.toISOString(), null, null]);
  assert.deepEqual(await w.photos.keys(`${d.giftId}/`), []);
  assert.equal(await w.answers.get(d.giftId, { type: "json" }), null);
  assert.equal(w.links.data.size, 0);
  assert.deepEqual(ops(w), [
    `GET /agent_runners/${EARLIER_RUN}/sessions`,
    `POST /agent_runners/${EARLIER_RUN}/archive`,
    `GET /agent_runners/${RUN_ID}/sessions`,
    `POST /agent_runners/${RUN_ID}/archive`,
    `DELETE /sites/template-site-id/deploys/${BUILD_DEPLOY}`,
    `DELETE /sites/template-site-id/deploys/${TWEAK_DEPLOY}`,
    `DELETE /sites/template-site-id/deploys/${EARLIER_DEPLOY}`,
  ]);
  assert.ok(w.fake.requests.every((r) => r.headers.authorization === "Bearer test-token-not-a-real-one"));
  assert.ok(!w.fake.logs.join("\n").includes(token), "the token is never logged");

  // The gift is gone everywhere: the reveal, the template's live check, another tap.
  assert.deepEqual(await reveal(w, token), GONE);
  const liveCheck = await giftLive(new Request(`${SITE}/api/gifts/${d.giftId}/live`, { headers: { origin: PREVIEW.slice(0, -1) } }), w as Deps, d.giftId);
  assert.equal(liveCheck.status, 404);
  const requests = w.fake.requests.length;
  assert.deepEqual(await down(w, token), GONE);
  assert.equal(w.fake.requests.length, requests);
  const wrapAfter = await wrap(w, d);
  assert.equal(wrapAfter.status, 404, "the giver's page can't bring it back");
});

test("a takedown that Netlify can't finish still hides and deletes the gift, and records what is left", async () => {
  const w = world();
  const d = await readyGift(w);
  const token = tokenOf((await wrap(w, d)).body.link);
  w.fake.route = (req: FakeRequest) => {
    if (new URL(req.url).pathname.endsWith("/sessions")) return { status: 503, body: {} };
    if (req.url.endsWith("/archive")) return { status: 202 };
    if (req.method === "DELETE" && req.url.endsWith(TWEAK_DEPLOY)) return { status: 401, body: { error_code: "unauthorized" } };
    if (req.method === "DELETE") return { status: 404, body: {} };
    return undefined;
  };
  assert.deepEqual(await down(w, token), { status: 200, body: { takenDown: true } });
  const gift = (await readGift(w.gifts, d.giftId))!;
  assert.equal(gift.state, "taken_down");
  assert.equal(gift.error?.code, "takedown_incomplete");
  assert.match(gift.error!.message, new RegExp(`the session list of run ${RUN_ID}.*deploy ${TWEAK_DEPLOY} \\(unauthorized\\)`));
  assert.ok(!gift.error!.message.includes(BUILD_DEPLOY), "a deploy already gone (404) counts as deleted");
  assert.deepEqual(await w.photos.keys(`${d.giftId}/`), []);
  assert.equal(w.links.data.size, 0);
});

test("with no token a takedown still hides and deletes, and says the runs are left", async () => {
  const w = world(false);
  const d = await readyGift(w);
  const token = tokenOf((await wrap(w, d)).body.link);
  assert.deepEqual(await down(w, token), { status: 200, body: { takenDown: true } });
  const gift = (await readGift(w.gifts, d.giftId))!;
  assert.deepEqual([gift.state, gift.error?.code], ["taken_down", "takedown_incomplete"]);
  assert.deepEqual(await w.photos.keys(`${d.giftId}/`), []);
});

test("a takedown that stops part way can be tapped again with the same link, and finishes", async () => {
  const w = world();
  const d = await readyGift(w);
  const token = tokenOf((await wrap(w, d)).body.link);
  w.fake.route = (req: FakeRequest) => new URL(req.url).pathname.endsWith("/sessions") ? { status: 200, body: [] } : req.url.endsWith("/archive") ? { status: 202 } : { status: 204 };
  const photos = w.photos;
  const realDelete = photos.delete.bind(photos);
  let fail = true;
  photos.delete = async (key: string) => {
    if (fail) throw new Error("blobs unavailable");
    return realDelete(key);
  };
  const first = await down(w, token);
  assert.equal(first.status, 500);
  assert.equal((await readGift(w.gifts, d.giftId))!.state, "taken_down", "hidden before anything is deleted");
  assert.deepEqual(await reveal(w, token), GONE);
  assert.equal(w.links.data.size, 1, "the link is kept until the end, so the tap can be tried again");

  fail = false;
  assert.deepEqual(await down(w, token), { status: 200, body: { takenDown: true } });
  assert.deepEqual(await w.photos.keys(`${d.giftId}/`), []);
  assert.equal(w.links.data.size, 0);
  const gift = (await readGift(w.gifts, d.giftId))!;
  assert.equal(gift.takenDownAt, "2026-12-05T09:30:00.000Z", "taken down at the first tap");
});

test("the module never deletes the template's own deploy, and refuses a malformed deploy ID", async () => {
  const fake = new FakeAgentRunners();
  const runner = new AgentRunners({ token: "t", siteId: "template-site-id", deployId: "6b13d2e4f5a6b7c8d9e0f1ff", agent: "claude", model: "m", effort: "low" }, fake.env());
  assert.deepEqual(await runner.deleteDeploy("g", "6b13d2e4f5a6b7c8d9e0f1ff"), { ok: false, failure: { kind: "config", status: 0, code: "template_deploy" } });
  assert.deepEqual(await runner.deleteDeploy("g", "../sites/other"), { ok: false, failure: { kind: "config", status: 0, code: "bad_deploy_id" } });
  assert.deepEqual(await runner.archiveRun("g", "a/b"), { ok: false, failure: { kind: "config", status: 0, code: "bad_run_id" } });
  assert.equal(fake.requests.length, 0);
});

// The sample gifts (Phase 4, task 3): ordinary gifts whose links are listed in SAMPLE_GIFT_TOKENS.

test("SAMPLE_GIFT_TOKENS is read as well-formed tokens only, no repeats, at most four", () => {
  const a = "A".repeat(43);
  const b = "b".repeat(42) + "_";
  assert.deepEqual(sampleTokens(undefined), []);
  assert.deepEqual(sampleTokens(""), []);
  assert.deepEqual(sampleTokens(` ${a} ,${b},${a}`), [a, b]);
  assert.deepEqual(sampleTokens(`${a}=,/g/${b},short,${"x".repeat(44)}, ${b}`), [b], "a padded, prefixed, short or long token is left out");
  const many = Array.from({ length: 6 }, (_, i) => String(i).repeat(43)).join(",");
  assert.equal(sampleTokens(many).length, SAMPLES_MAX);
});

test("the tiangge lists each live sample with its link and box, in the setting's order, and leaves out the rest", async () => {
  const w = world();
  const lolaGift = await readyGift(w);
  const lolaToken = tokenOf((await wrap(w, lolaGift, { paper: "banig", ribbon: "leaf" })).body.link);
  const barkada = await readyGift(w, { palette: "parol" });
  const barkadaToken = tokenOf((await wrap(w, barkada)).body.link);
  const never = "Z".repeat(43);
  w.link.sampleTokens = [barkadaToken, never, lolaToken];

  const list = async () => {
    const res = await listSamples(w.link);
    assert.equal(res.headers.get("cache-control"), "no-store");
    return (await res.json()) as { samples: Array<Record<string, unknown>> };
  };
  const { samples } = await list();
  assert.deepEqual(samples.map((s) => s.link), [`/g/${barkadaToken}`, `/g/${lolaToken}`], "a token that opens nothing is left out");
  assert.deepEqual(samples[1], {
    live: true, palette: "noche-buena", wrap: { paper: "banig", ribbon: "leaf" }, to: "Lola Ising", from: "Mara", preview: PREVIEW, sample: true, link: `/g/${lolaToken}`,
  });
  assert.ok(!JSON.stringify(samples).includes("rice cake"), "the stalls get the tag, never the interview's answers");

  // A sample past the retention date closes its stall like any gift.
  w.link.now = new Date("2027-02-01T00:00:00.000Z");
  assert.deepEqual((await list()).samples, []);
  w.link.now = new Date("2026-12-05T09:30:00.000Z");
  w.link.sampleTokens = [];
  assert.deepEqual((await list()).samples, [], "with no setting the stalls stay closed");
});

test("a sample's link opens it like any gift but can't take it down; other links still can", async () => {
  const w = world();
  const sample = await readyGift(w);
  const sampleToken = tokenOf((await wrap(w, sample)).body.link);
  const other = await readyGift(w);
  const otherToken = tokenOf((await wrap(w, other)).body.link);
  w.link.sampleTokens = [sampleToken];

  assert.equal((await reveal(w, sampleToken)).body.sample, true);
  assert.equal((await reveal(w, otherToken)).body.sample, false);
  assert.deepEqual(await down(w, sampleToken), { status: 403, body: { error: { code: "sample", message: LINK_MESSAGES.sample } } });
  assert.equal((await readGift(w.gifts, sample.giftId))!.state, "ready", "the sample is untouched");
  assert.equal((await w.photos.keys(`${sample.giftId}/`)).length, 2);
  assert.equal(w.fake.requests.length, 0, "nothing was archived or deleted at Netlify");
  assert.equal((await reveal(w, sampleToken)).status, 200);

  assert.deepEqual(await down(w, otherToken), { status: 200, body: { takenDown: true } });
});
