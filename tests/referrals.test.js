// Referrals need a Peach State account: source checks that keep the rules in place.
// The phone-width browser test is tests/refer.ui.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

test("/refer/ builds a link only from a signed-in account's username, and signs people up on the page", () => {
  const html = read("refer/index.html");
  assert.match(html, /function show\(u, how\) \{\n  if \(!session \|\| !u\) return only\("signedOut"\);/);
  assert.match(html, /id="createForm"/);
  assert.match(html, /id="signinForm"/);
  assert.match(html, /action: "signup", email, username: ur\.handle, password: pw, consent: true/);
  assert.match(html, /sb\.auth\.setSession\(r\.session\)/);
  assert.doesNotMatch(html, /my-recruiting\.html#create|Then come back to this page/);
  assert.doesNotMatch(html, /data-track-detail="signup_click"/);
  // The username is required to sign up here (it is the referral code).
  assert.match(html, /<input id="cUser"[^>]*required/);
});

test("a ?ref= code is kept only after the database confirms it is a real account", () => {
  const js = read("shared.js");
  assert.match(js, /rpc\/referral_code_ok/);
  assert.match(js, /refCodeOk\(r\.handle\)\.then\(ok => \{\n\s*if \(ok !== true\) return;/);
  assert.match(js, /v\.ok !== true/);
  assert.match(js, /We can't find that username/);
});

test("paid orders carry the referral code so the database can record the referrer's account", () => {
  const { DETAIL_KEYS } = require("../upload/intake-flow.js");
  if (DETAIL_KEYS) assert.ok(DETAIL_KEYS.includes("ref_username"));
  else assert.match(read("upload/intake-flow.js"), /"ref_username"/);
  assert.match(read("recruiting/order-details.js"), /ref_username: \(P\.buyStep && P\.buyStep\.currentRef\(null\)\) \|\| null/);
  assert.match(read("upload/upload.js"), /ref_username: \(window\.PSR && window\.PSR\.buyStep && window\.PSR\.buyStep\.currentRef\(null\)\) \|\| null/);
});

test("the database refuses referral codes that aren't accounts and records the account on orders and payouts", () => {
  const sql = read("supabase/migrations/20261220_referrals_require_account.sql");
  assert.match(sql, /create or replace function public\.referral_code_ok/);
  assert.match(sql, /is not a Peach State account username/);
  assert.match(sql, /create trigger order_intake_resolve_ref/);
  assert.match(sql, /create trigger buy_clicks_resolve_ref/);
  assert.match(sql, /create trigger order_intake_referral_on_done/);
  const fn = read("supabase/functions/stripe-payment-alert/index.ts");
  assert.match(fn, /usernames\?select=user_id&username=eq\./);
  assert.match(fn, /referrer_user_id/);
});

test("the owner dashboard lists referrals and shows who referred each order", () => {
  const html = read("admin.html");
  assert.match(html, /id="referrals"/);
  assert.match(html, /href="#referrals"/);
  assert.match(html, /row\("Referred by"/);
  assert.match(html, /from\("referrals"\)\.update\(\{ status, paid_at/);
});
