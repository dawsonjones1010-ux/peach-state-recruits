const test = require("node:test"), assert = require("node:assert");
const E = require("../recruiting/evidence.js");
const data = require("../data/school-evidence-v1.json");

test("class parsing", () => {
  assert.equal(E.classNum("R-So."), 2); assert.equal(E.classNum("Gr."), 5); assert.equal(E.classNum("5th"), 5);
  assert.equal(E.classNum("SR"), 4); assert.equal(E.classNum("Rs"), 1); assert.equal(E.classNum("?"), 0);
});
test("position groups count two-way players in each group", () => {
  assert.deepEqual(E.groupsOf("C/OF").sort(), ["C", "OF"]);
  assert.deepEqual(E.groupsOf("INF/RHP").sort(), ["INF", "P"]);
  assert.deepEqual(E.groupsOf("UTL"), []);
});
test("outlook: seniors on the roster right before arrival are the projected departures", () => {
  const src = E.parseSource("#season 2027\n#url https://x.edu/roster\n#coaches A|Head Coach;B|Assistant Coach/Recruiting Coordinator\nRHP Sr\nRHP Jr\nLHP Fr\nRHP Gr\nC So\n");
  const rec = E.summarize(src);
  const o = E.outlook(rec, 2027, "P");
  assert.equal(o.status, "ok"); assert.equal(o.onRoster, 4); assert.equal(o.leaving, 2); assert.equal(o.lhp, 1);
  assert.equal(E.contactLine(o).name, "B");
  assert.match(E.emailFact(o), /lists 4 pitchers, with 2 in their final season/);
  const o2 = E.outlook(rec, 2028, "P"); assert.equal(o2.leaving, 3);           // Jr finishes 2028
  assert.equal(E.outlook(rec, 2026, "P").status, "roster_current");
  assert.equal(E.outlook(rec, 2032, "P").status, "too_early");
  assert.equal(E.outlook(rec, null, "P").status, "need_input");
  assert.doesNotMatch(E.emailFact(o2), /final season/);                        // two years out: count only
});
test("compiled data: every school has a source, season and date", () => {
  const s = Object.entries(data.schools);
  assert.ok(s.length >= 20);
  for (const [slug, r] of s) {
    assert.match(r.url, /^https:\/\//, slug); assert.ok(r.season >= 2026, slug); assert.match(r.checked, /^\d{4}-\d{2}-\d{2}$/, slug);
    assert.ok(r.groups.P.total > 0, slug);
  }
});
