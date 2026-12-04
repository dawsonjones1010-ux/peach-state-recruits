// "This week" plan: week key (Monday, ET), contact / follow-up / video rules, honest basis line.
const test = require("node:test"), assert = require("node:assert");
const WP = require("../recruiting/weekly-plan.js"), P = require("../estimator/picks.js");
const prog = (i, o) => Object.assign({ id: "p" + i, name: "School " + i, level: "NCAA D2", state: "Georgia", city: "Macon", conference: "Peach Belt", record_status: "verified", grad_rate: 0.63, avg_net_price: 21234, academic_year: "2022-23" }, o);
const programs = Array.from({ length: 12 }, (_, i) => prog(i + 1));
const base = (o) => Object.assign({ today: "2026-12-04", profile: { first_name: "Sam", primary_position: "SS", grad_year: 2028, hs_state: "Georgia", video_url: "https://x.example/v", metrics: { exit_velo: 88, sixty: 7.1, if_velo: 80 } }, saved: [], programs, comms: [], drafts: [], level: null, progress: [], pick: P.pick }, o);
const lvl = { v: 1, t: "2026-11-30T15:00:00Z", level: { key: "d2", label: "NCAA D2", score: 72 }, confidence: { label: "Medium", score: 60 }, bands: ["d2", "d3"] };

test("week starts on Monday (ET calendar date)", () => {
  assert.strictEqual(WP.weekStart("2026-12-04"), "2026-11-30");   // Friday
  assert.strictEqual(WP.weekStart("2026-11-30"), "2026-11-30");   // Monday
  assert.strictEqual(WP.weekStart("2026-12-06"), "2026-11-30");   // Sunday
  assert.strictEqual(WP.weekStart("2026-12-07"), "2026-12-07");
});
test("contact: saved schools not yet emailed come first, capped at five", () => {
  const saved = programs.slice(0, 8).map(p => ({ program_id: p.id }));
  const comms = [{ id: "c1", program_id: "p1", direction: "sent", occurred_on: "2026-11-01", created_at: "2026-11-01" }];
  const m = WP.build(base({ saved, comms, level: lvl }));
  assert.strictEqual(m.source, "saved");
  assert.deepStrictEqual(m.contact.map(i => i.programId), ["p2", "p3", "p4", "p5", "p6"]);
  assert.ok(m.contact[0].why.includes("NCAA D2") && m.contact[0].why.includes("Macon, Georgia (your state)") && m.contact[0].why.includes("In your Find My Level range") && m.contact[0].why.includes("63% graduate"));
  assert.ok(m.contact[0].href.startsWith("#emails?kind=introduction&program=p2"));
});
test("contact: falls back to Find My Level matches when no saved school is left to email", () => {
  const m = WP.build(base({ level: lvl }));
  assert.strictEqual(m.source, "matches");
  assert.strictEqual(m.contact.length, 5);
  assert.ok(m.contact.every(i => !i.saved));
});
test("contact: a school emailed this week stays on the card as done; one emailed earlier is not suggested", () => {
  const saved = programs.slice(0, 3).map(p => ({ program_id: p.id }));
  const comms = [{ id: "c1", program_id: "p1", direction: "sent", occurred_on: "2026-12-02", created_at: "2026-12-02" }, { id: "c2", program_id: "p2", direction: "sent", occurred_on: "2026-11-10", created_at: "2026-11-10" }];
  const m = WP.build(base({ saved, comms }));
  const byId = Object.fromEntries(m.contact.map(i => [i.programId, i]));
  assert.ok(byId.p1 && byId.p1.done && byId.p1.auto.startsWith("Emailed"));
  assert.ok(!byId.p2 && byId.p3 && !byId.p3.done);
});
test("follow-ups: sent 10+ days ago with no reply logged, oldest first, max three", () => {
  const mk = (id, pid, day, dir) => ({ id, program_id: pid, direction: dir || "sent", occurred_on: day, created_at: day });
  const comms = [mk("a", "p1", "2026-11-20"), mk("b", "p2", "2026-11-24"), mk("c", "p3", "2026-11-25"), mk("d", "p4", "2026-11-10"), mk("e", "p5", "2026-11-10"), mk("f", "p5", "2026-11-18", "received"), mk("g", "p6", "2026-11-27")];
  const m = WP.build(base({ comms }));
  assert.deepStrictEqual(m.follow.map(i => i.programId), ["p4", "p1", "p2"]);   // p5 replied, p3 is 9 days, p6 is 7
  assert.ok(m.follow[0].why.includes("no reply logged") && m.follow[0].why.includes("24 days ago"));
  assert.ok(m.follow[0].href.startsWith("#emails?kind=follow_up&program=p4"));
});
test("follow-ups: a logged reply removes the school and checked items stay visible all week", () => {
  const comms = [{ id: "a", program_id: "p1", direction: "sent", occurred_on: "2026-11-10", created_at: "1" }, { id: "b", program_id: "p1", direction: "received", occurred_on: "2026-12-04", created_at: "2" }];
  const m = WP.build(base({ comms, progress: [{ week_start: "2026-11-30", item_key: "followup:p1" }, { week_start: "2026-11-23", item_key: "followup:p2" }] }));
  assert.deepStrictEqual(m.follow.map(i => [i.programId, i.done]), [["p1", true]]);
});
test("progress is per week: last week's check-offs do not carry over", () => {
  const m = WP.build(base({ progress: [{ week_start: "2026-11-23", item_key: "video:update" }] }));
  assert.strictEqual(m.video.done, false);
  const m2 = WP.build(base({ progress: [{ week_start: "2026-11-30", item_key: "video:update" }] }));
  assert.strictEqual(m2.video.done, true);
  assert.strictEqual(m2.doneCount, 1);
});
test("video tip is rule-based on position, missing metrics and profile completeness", () => {
  const v = (p) => WP.videoTip(p).key;
  assert.strictEqual(v({ primary_position: "SS", metrics: {} }), "no_video");
  assert.strictEqual(v({ primary_position: "RHP", video_url: "x", metrics: {} }), "missing_fb_velo");
  assert.strictEqual(v({ primary_position: "C", video_url: "x", metrics: { fb_velo: 1 } }), "missing_pop");
  assert.strictEqual(v({ primary_position: "SS", video_url: "x", metrics: {} }), "missing_if_velo");
  assert.strictEqual(v({ primary_position: "CF", video_url: "x", metrics: {} }), "missing_of_velo");
  assert.strictEqual(v({ primary_position: "SS", video_url: "x", metrics: { if_velo: 80 } }), "missing_exit_velo");
  assert.strictEqual(v({ primary_position: "SS", video_url: "x", metrics: { if_velo: 80, exit_velo: 85 } }), "missing_sixty");
  assert.strictEqual(v({ video_url: "x", metrics: { exit_velo: 1, sixty: 7 } }), "label_clip");
  assert.strictEqual(v({ primary_position: "SS", grad_year: 2028, video_url: "x", metrics: { if_velo: 80, exit_velo: 85, sixty: 7 } }), "refresh_clips");
  assert.ok(!/analy[sz]ed your video|we watched/i.test(JSON.stringify(WP.videoTip({ video_url: "x" }))));
});
test("basis line shows the date, benchmark fit and confidence, and is honest when confidence was not saved", () => {
  const m = WP.build(base({ level: lvl }));
  assert.strictEqual(m.basis, "Based on your Find My Level result from Nov 30: Benchmark fit 72/100 for NCAA D2, confidence medium.");
  const old = Object.assign({}, lvl, { confidence: undefined });
  assert.ok(/confidence not saved/.test(WP.build(base({ level: old })).basis));
  assert.strictEqual(WP.build(base()).basis, "");
});
test("empty states point to Find My Level or to saving a school", () => {
  const none = WP.html(WP.build(base()));
  assert.ok(none.includes('href="find-my-level.html"') && none.includes('href="colleges.html"') && /No Find My Level result yet/.test(none));
  assert.ok(!/Contact these/.test(none));
  const saved = WP.html(WP.build(base({ saved: [{ program_id: "p1" }] })));
  assert.ok(saved.includes("Contact this program") && saved.includes("Contact 1 program"));
});
test("html: estimates are not offers, How this works names the data source and year, nothing says numbers", () => {
  const h = WP.html(WP.build(base({ saved: [{ program_id: "p1" }], level: lvl })));
  assert.ok(/not offers/.test(h) && />How this works</.test(h) && h.includes("College Scorecard data for 2022-23"));
  assert.ok(!/\bnumbers\b/i.test(h));
  assert.ok(h.includes('data-track="weekly_plan_item_click"'));
});
test("html escapes school names", () => {
  const h = WP.html(WP.build(base({ saved: [{ program_id: "x" }], programs: [prog(99, { id: "x", name: "A <b>&\"B\"" })] })));
  assert.ok(!h.includes("<b>&\"B\"") && h.includes("A &lt;b&gt;&amp;&quot;B&quot;"));
});
