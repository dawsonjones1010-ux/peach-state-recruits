// v1.3: NextCommit October 2026 ranges take priority for position players; one-number snapshot.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const L = require("../estimator/logic.js");
const F = require("../estimator/position.js");
const R = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8"));
const base = L.withFills(R("level-benchmarks-v1.0.json"), R("level-benchmarks-v1.2-fills.json"));
const data = L.withUpdates(base, R("level-benchmarks-v1.3-nc2026.json"));
const run = (d, pos, metrics) => { const i = { primary: pos, throws: "R", metrics, meta: {}, methods: {} }; return F.evaluate(L.positionRead(d, i, pos), i); };
const thr = (pos, cat, tool) => L.positionRead(data, { primary: pos, metrics: {}, meta: {}, methods: {} }, pos).categories.find(c => c.key === cat).tools[tool].threshold;

test("update targets are used ahead of the March 2026 rows", () => {
  assert.equal(thr("1B", "p4", "hitting"), 98);
  assert.equal(thr("SS", "p4", "hitting"), 95);
  assert.equal(thr("SS", "mid", "running"), 6.9);
  assert.equal(thr("CF", "p4", "throwing"), 90);
  assert.equal(thr("C", "d2", "throwing"), 2.05);
  assert.equal(thr("SS", "juco", "hitting"), 80);
});

test("borderline corner bats are no longer Power 4", () => {
  assert.equal(run(base, "1B", { maxEv: 95, sixty: 7.3, ifVelo: 82 }).primary, "p4");
  assert.notEqual(run(data, "1B", { maxEv: 95, sixty: 7.3, ifVelo: 82 }).primary, "p4");
  assert.notEqual(run(data, "LF", { maxEv: 94, sixty: 6.9, ofVelo: 86 }).primary, "p4");
  assert.equal(run(data, "SS", { maxEv: 100, sixty: 6.6, ifVelo: 91 }).primary, "p4");
});

test("JUCO is never harder than D3/NAIA for position players", () => {
  const f = run(data, "SS", { maxEv: 80, sixty: 7.4, ifVelo: 75 });
  const s = (k) => f.levels.find(l => l.key === k).score;
  assert.ok(s("juco") >= s("naia"));
});

test("one measurement gives a snapshot, never a level", () => {
  const f = run(data, "1B", { maxEv: 95 });
  assert.equal(f.enough, false);
  assert.equal(f.snapshot.top, "mid");
  assert.equal(f.snapshot.next, "p4");
  assert.equal(f.snapshot.nextTarget, "98 mph");
  const g = run(data, "CF", { maxEv: 70 });
  assert.equal(g.snapshot.top, null);
  assert.equal(g.snapshot.next, "d3");
  assert.equal(run(data, "SS", { maxEv: 92, sixty: 7 }).snapshot, undefined);
});
