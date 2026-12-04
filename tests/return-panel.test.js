// Unit tests for recruiting/return-panel.js. Run: node --test tests/return-panel.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const RP = require("../recruiting/return-panel.js");
const L = require("../recruiting/logic.js");

const today = "2026-12-01";
const programs = [
  { id: "a", slug: "valdosta-state", name: "Valdosta State", level: "NCAA D2", state: "Georgia", city: "Valdosta" },
  { id: "b", slug: "georgia-college", name: "Georgia College", level: "NCAA D2", state: "Georgia", city: "Milledgeville" }
];
const camps = [
  { id: "c1", title: "Valdosta State Prospect Camp", start_date: "2027-01-17", end_date: "2027-01-17", city: "Valdosta", state: "Georgia", level: "NCAA D2", band: "d2", program_name: "Valdosta State", record_status: "verified" },
  { id: "c2", title: "Texas D1 Camp", start_date: "2027-02-01", end_date: "2027-02-01", city: "Austin", state: "Texas", level: "NCAA D1", band: "mid", record_status: "verified" },
  { id: "c3", title: "Past Georgia Camp", start_date: "2026-11-01", end_date: "2026-11-01", city: "Macon", state: "Georgia", level: "NCAA D2", band: "d2", record_status: "verified" }
];
const level = { t: "2026-11-20T12:00:00.000Z", level: { key: "d2", label: "High D2", score: 72, primary: true }, bands: ["d2", "d3"] };
const user = { id: "u1", email: "tyler@example.com" };
const profile = { first_name: "Tyler", last_name: "Test", grad_year: 2029, hs_state: "Georgia", find_my_level: { t: level.t, key: "d2", label: "High D2", score: 72, bands: ["d2", "d3"] } };

function model(over, opts) {
  return RP.build(Object.assign({
    user, profile, level, saved: [{ program_id: "a", stage: "researching" }, { program_id: "b", stage: "contacted" }],
    programs, camps, comms: [], drafts: [], today
  }, over), opts);
}

test("hides the panel when signed out", () => {
  const m = model({ user: null });
  assert.equal(m.show, false);
  assert.equal(RP.html(m), "");
});

test("skips player logins with the login.peachstaterecruits.com email", () => {
  const m = model({ user: { id: "p", email: "judwitt@login.peachstaterecruits.com" } });
  assert.equal(m.show, false);
  assert.equal(RP.html(m), "");
});

test("skips must_change_password even when allowPlayerLogin is set", () => {
  const m = model({ user: { id: "p", email: "a@b.com", mustChangePassword: true } }, { allowPlayerLogin: true });
  assert.equal(m.show, false);
});

test("shows a full panel for a signed-in free account", () => {
  const m = model();
  assert.equal(m.show, true);
  assert.equal(m.empty, false);
  assert.equal(m.name, "Tyler");
  assert.equal(m.level.label, "High D2");
  assert.equal(m.schools.length, 2);
  assert.equal(m.schools[0].name, "Valdosta State");
  assert.equal(m.emailSchool.href, "email-coach.html?school=valdosta-state");
  assert.equal(m.camp.title, "Valdosta State Prospect Camp");
  assert.match(m.camp.href, /camps\.html\?/);
  assert.equal(m.roadmap.stage, "sophomore");
  assert.equal(m.roadmap.gradeLabel, "10th grade");
  const html = RP.html(m);
  assert.match(html, /<p class="rp-k">My Recruiting<\/p>/);
  assert.match(html, /Welcome back, Tyler/);
  assert.match(html, /High D2/);
  assert.match(html, /Email a coach about Valdosta State/);
  assert.match(html, /Valdosta State Prospect Camp/);
  assert.match(html, /data-track="return_panel_click"/);
  assert.doesNotMatch(html, /numbers/i);
});

test("hides the camp section when state or level is missing", () => {
  const noState = model({ profile: Object.assign({}, profile, { hs_state: null }) });
  assert.equal(noState.camp, null);
  const noLevel = model({ level: null, profile: Object.assign({}, profile, { find_my_level: null }) });
  assert.equal(noLevel.camp, null);
  assert.ok(noLevel.schools.length);
});

test("hides a camp that does not match both level and state", () => {
  const m = model({ profile: Object.assign({}, profile, { hs_state: "Texas" }) });
  assert.equal(m.camp, null);
});

test("does not suggest a past camp", () => {
  const onlyPast = model({
    camps: [camps[2]],
    profile: Object.assign({}, profile, { hs_state: "Georgia" })
  });
  assert.equal(onlyPast.camp, null);
});

test("picks an une-emailed school for Email a Coach", () => {
  const m = model({ comms: [{ direction: "sent", program_id: "a" }] });
  assert.equal(m.emailSchool.name, "Georgia College");
  assert.equal(m.emailSchool.href, "email-coach.html?school=georgia-college");
});

test("skips already-covered roadmap steps and uses the next one for that grade", () => {
  const m = model(); // sophomore with level + schools, no emails
  assert.equal(m.roadmap.kind, "film"); // Find level and school list are done; film is next
  const emailed = model({ comms: [{ direction: "sent", program_id: "a" }], savedCamps: [{ id: "s1", camp_id: "c1" }] });
  // film still not marked done, so still film
  assert.equal(emailed.roadmap.kind, "film");
});

test("empty state still renders the panel with starter links and no invented data", () => {
  const m = model({ profile: { first_name: "Ava" }, level: null, saved: [], camps: [], programs: [] });
  assert.equal(m.show, true);
  assert.equal(m.empty, true);
  assert.equal(m.level, null);
  assert.equal(m.schools.length, 0);
  assert.equal(m.camp, null);
  assert.equal(m.roadmap, null);
  const html = RP.html(m);
  assert.match(html, /<p class="rp-k">My Recruiting<\/p>/);
  assert.match(html, /Welcome back, Ava/);
  assert.match(html, /haven't saved a level/);
  assert.match(html, /empty_level/);
  assert.doesNotMatch(html, /High D2/);
  assert.doesNotMatch(html, /numbers/i);
});

test("allowPlayerLogin shows the panel on My Recruiting for a featured login that already set a password", () => {
  const m = model({ user: { id: "p", email: "judwitt@login.peachstaterecruits.com" } }, { allowPlayerLogin: true });
  assert.equal(m.show, true);
  assert.equal(m.level.label, "High D2");
});

test("banner copy uses metrics-free language and tracks the open click", () => {
  const html = RP.bannerHtml(model());
  assert.match(html, /<p class="rp-k">My Recruiting<\/p>/);
  assert.match(html, /Welcome back, Tyler/);
  assert.match(html, /High D2/);
  assert.match(html, /2 saved schools/);
  assert.match(html, /return_banner_click/);
  assert.match(html, /my-recruiting\.html/);
  assert.doesNotMatch(html, /numbers/i);
});

test("stageFromGrad maps class of 2029 in Dec 2026 to sophomore", () => {
  assert.equal(RP.stageFromGrad(2029, today), "sophomore");
  assert.equal(RP.stageFromGrad(2027, today), "senior");
  assert.equal(RP.stageFromGrad(2025, today), "senior"); // graduated uses the 12th-grade plan
  assert.equal(RP.stageFromGrad(2031, today), "middle");
  assert.equal(RP.stageFromGrad(null, today), null);
});

test("filterCamps helper still requires upcoming + state + band (sanity)", () => {
  const hit = L.filterCamps(camps, { states: ["Georgia"], bands: ["d2"] }, today);
  assert.equal(hit.length, 1);
  assert.equal(hit[0].id, "c1");
});
