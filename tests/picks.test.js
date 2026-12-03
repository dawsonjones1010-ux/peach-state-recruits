const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../estimator/picks.js");
const L = require("../recruiting/logic.js");
const progs = [
  { slug: "a", name: "Alpha U", level: "NCAA D1", conference: "Sun Belt", state: "Georgia" },
  { slug: "b", name: "Beta U", level: "NCAA D1", conference: "Southeastern", state: "Georgia" },
  { slug: "c", name: "Gamma U", level: "NCAA D1", conference: "Sun Belt", state: "Florida" },
  { slug: "d", name: "Delta U", level: "NCAA D1", conference: "Sun Belt", state: "California" },
  { slug: "e", name: "Eps College", level: "NCAA D2", conference: "Peach Belt", state: "Georgia" },
  { slug: "h", name: "Hidden U", level: "NCAA D1", conference: "Sun Belt", state: "Georgia", record_status: "hidden" }
].map(p => Object.assign({ band: L.bandOf(p) }, p));

test("home state first, target level before the next one down, then bordering states", () => {
  const r = P.pick(progs, ["p4", "mid"], "Georgia");
  assert.deepEqual(r.list.map(p => p.slug), ["b", "a", "c"]);
});
test("skips hidden listings, other levels and far-away states", () => {
  const slugs = P.pick(progs, ["p4", "mid"], "Georgia").list.map(p => p.slug);
  assert.ok(!slugs.includes("h") && !slugs.includes("e") && !slugs.includes("d"));
});
test("no level means no list; no home state lists nationwide at that level", () => {
  assert.equal(P.pick(progs, [], "Georgia").list.length, 0);
  const nation = P.pick(progs, ["p4", "mid"], "");
  assert.deepEqual(nation.list.map(p => p.slug).sort(), ["a", "b", "c", "d"]);
});
test("every bordering state is a real state", () => {
  for (const s of L.STATE_NAMES) for (const n of P.nearNames(s)) assert.ok(L.STATE_NAMES.includes(n), s + " -> " + n);
});

test("default list is longer than the old six, still home-first", () => {
  assert.equal(P.COUNT, 15);
  assert.equal(P.COUNT_MAX, 25);
  const r = P.pick(progs, ["p4", "mid"], "Georgia");
  assert.deepEqual(r.list.map(p => p.slug), ["b", "a", "c"]);
});
test("region filter includes far states in that region and skips others", () => {
  const west = { slug: "w", name: "West U", level: "NCAA D1", conference: "Pac-12", state: "California", avg_net_price: 18000, undergrad_enrollment: 20000 };
  const all = progs.concat([Object.assign({ band: L.bandOf(west) }, west)]);
  const r = P.pick(all, ["p4", "mid"], "Georgia", 15, { region: "West" });
  assert.deepEqual(r.list.map(p => p.slug).sort(), ["d", "w"]);
});
test("max net price drops schools with no Scorecard price and those over the cap", () => {
  const priced = [
    { slug: "cheap", name: "Cheap U", level: "NCAA D1", conference: "Sun Belt", state: "Georgia", avg_net_price: 12000 },
    { slug: "dear", name: "Dear U", level: "NCAA D1", conference: "Sun Belt", state: "Georgia", avg_net_price: 28000 },
    { slug: "unknown", name: "Unknown U", level: "NCAA D1", conference: "Sun Belt", state: "Georgia" }
  ].map(p => Object.assign({ band: L.bandOf(p) }, p));
  const r = P.pick(priced, ["p4", "mid"], "Georgia", 15, { maxNet: 20000 });
  assert.deepEqual(r.list.map(p => p.slug), ["cheap"]);
});
test("division and size filters use listed values only; missing enrollment is not a size", () => {
  assert.equal(P.sizeBucket(null), null);
  assert.equal(P.sizeBucket(4999), "small");
  assert.equal(P.sizeBucket(5000), "medium");
  assert.equal(P.sizeBucket(15000), "large");
  const rows = [
    { slug: "s", name: "Small D2", level: "NCAA D2", conference: "Peach Belt", state: "Georgia", undergrad_enrollment: 2100 },
    { slug: "l", name: "Large D2", level: "NCAA D2", conference: "Peach Belt", state: "Georgia", undergrad_enrollment: 22000 },
    { slug: "x", name: "D2 no size", level: "NCAA D2", conference: "Peach Belt", state: "Georgia" },
    { slug: "d1", name: "Small D1", level: "NCAA D1", conference: "Sun Belt", state: "Georgia", undergrad_enrollment: 2100 }
  ].map(p => Object.assign({ band: L.bandOf(p) }, p));
  const r = P.pick(rows, ["p4", "mid", "d2", "lowd1"], "Georgia", 15, { division: "NCAA D2", size: "small" });
  assert.deepEqual(r.list.map(p => p.slug), ["s"]);
});
test("state filter is that state only, not bordering", () => {
  const r = P.pick(progs, ["p4", "mid"], "Georgia", 15, { state: "Georgia" });
  assert.deepEqual(r.list.map(p => p.slug), ["b", "a"]);
});
test("every region state is a real state", () => {
  for (const region of P.REGION_NAMES) for (const n of P.regionNames(region)) assert.ok(L.STATE_NAMES.includes(n), region + " -> " + n);
});
