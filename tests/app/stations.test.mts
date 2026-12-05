// The workshop's stations light only from real signals (docs/look-and-feel.md, Making).
import { test } from "node:test";
import assert from "node:assert/strict";
import { lightStations, STATION_ORDER, stationsIn, type StationId } from "../../src/lib/stations.ts";

const building = (line: string | null, runState = "running") => ({ state: "building", runState, line });

test("nothing lights before the run has started", () => {
  assert.deepEqual(lightStations([], { state: "queued", runState: null, line: null }), { lit: [], current: null });
  assert.deepEqual(lightStations([], building(null, "new")), { lit: [], current: null });
  // A line from a run still `new` lights nothing either.
  assert.deepEqual(lightStations([], building("Choosing the palette", "new")), { lit: [], current: null });
});

test("Brief lights once the run is running", () => {
  assert.deepEqual(lightStations([], building(null)), { lit: ["brief"], current: null });
  assert.deepEqual(lightStations([], building("Reading prompts/gift.md")), { lit: ["brief"], current: null });
  assert.deepEqual(lightStations([], building(null, "await_input")).lit, ["brief"]);
});

test("each station lights when the current task names its work", () => {
  const cases: Array<[string, StationId]> = [
    ["Choosing a palette for the gift", "palette"],
    ["Picking warm colours", "palette"],
    ["Writing gift/content.json", "words"],
    ["Filling the title and captions", "words"],
    ["Writing the closing message", "message"],
    ["Building the game in gift/game.js", "oven"],
    ["Adding a second level", "oven"],
    ["Drawing the lola sprite", "sprite"],
    ["Making the player character", "sprite"],
    ["Adding tap and keyboard controls", "controls"],
  ];
  for (const [line, id] of cases) {
    assert.ok(stationsIn(line).includes(id), `${line} → ${id}`);
    assert.equal(lightStations([], building(line)).current, stationsIn(line).at(-1));
  }
});

test("matching is on whole words, so other words don't light a station", () => {
  assert.deepEqual(stationsIn("Reading the context of the template"), []);
  assert.deepEqual(stationsIn("Checking the keys of the JSON"), []);
  assert.deepEqual(stationsIn("Running tools/check-gift.mjs"), []);
  assert.deepEqual(stationsIn(""), []);
  assert.deepEqual(stationsIn(null), []);
});

test("a station never goes back out, and the current one follows the line", () => {
  let belt = lightStations([], building("Choosing a palette"));
  assert.deepEqual(belt, { lit: ["brief", "palette"], current: "palette" });
  belt = lightStations(belt.lit, building("Writing the game in gift/game.js"));
  assert.deepEqual(belt, { lit: ["brief", "palette", "oven"], current: "oven" });
  belt = lightStations(belt.lit, building("Thinking"));
  assert.deepEqual(belt, { lit: ["brief", "palette", "oven"], current: null });
  // Unknown ids from storage are dropped.
  assert.deepEqual(lightStations(["nope" as StationId, "words"], building(null)).lit, ["brief", "words"]);
});

test("Check is current while the gift is checked or fixed, and done once it is ready", () => {
  assert.deepEqual(lightStations(["brief", "oven"], { state: "checking", runState: "done", line: null }), { lit: ["brief", "oven", "check"], current: "check" });
  assert.deepEqual(lightStations(["brief"], { state: "fixing", runState: "running", line: "Fixing the palette" }), { lit: ["brief", "palette", "check"], current: "check" });
  assert.deepEqual(lightStations(["brief", "check"], { state: "ready", runState: "done", line: null }), { lit: ["brief", "check"], current: null });
});

test("a failed gift keeps what was lit and lights nothing new", () => {
  assert.deepEqual(lightStations(["brief", "palette"], { state: "failed", runState: "error", line: "Drawing" }), { lit: ["brief", "palette"], current: null });
  assert.equal(STATION_ORDER.length, 8);
});
