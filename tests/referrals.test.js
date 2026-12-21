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
  // "Who referred you?" on the order sheet after payment: prefilled from a saved link, checked, sent with the order.
  const od = read("recruiting/order-details.js"), up = read("upload/upload.js");
  assert.match(od, /P\.buyStep\.refField\(\$\("odRef"\)\)/);
  assert.match(od, /checkRefField\(v\("ref_username"\), v\("player_instagram"\)\)/);
  assert.match(od, /ref_username: refR\.handle \|\| null/);
  assert.match(up, /buyStep\.refField\(\$\("upRef"\)\)/);
  assert.match(up, /checkRefField\(v\("ref_username"\), ig\)/);
  assert.match(up, /ref_username: refR\.handle \|\| null/);
  for (const f of ["order-details.html", "upload/index.html", "upload/pro/index.html"]) {
    assert.match(read(f), /Who referred you\? \(optional\)<input name="ref_username"[^>]*data-not-typed/, f);
  }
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

test("Referral Program Terms page covers each rule and is linked where people refer", () => {
  const html = read("refer/terms/index.html");
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(text, /You don't have to buy anything to join or to earn/);
  assert.match(text, /13 to 17: a parent or guardian must enroll you/);
  assert.match(text, /Under 13: you can't join on your own/);
  assert.match(text, /say that you get \$5 if they order through it/);
  assert.match(text, /Spam/); assert.match(text, /fraudulent purchases/); assert.match(text, /Referring yourself/);
  assert.match(text, /Refunded or disputed orders/);
  assert.match(text, /within 7 days after your friend's feature is delivered/);
  assert.match(text, /eligibility rules that apply to you/);
  assert.match(text, /don't guarantee scholarships, offers/);
  assert.match(text, /Your friend pays the normal price/);
  assert.doesNotMatch(html, /__PAYOUT__/);
  const refer = read("refer/index.html");
  assert.match(refer, /<label class="check">[\s\S]*?href="\/refer\/terms\/"[\s\S]*?<\/label>/, "the sign-up box links the referral terms");
  assert.match(refer, /\(I get \$5 if you order through my link\.\)/, "the ready-to-send message discloses the $5");
  assert.match(refer, /text = "Check out Peach State Recruits\. Get yours here: "/, "the message is true for any referrer");
  assert.doesNotMatch(refer, /I got featured by Peach State Recruits/);
  assert.match(read("account.html"), /href="refer\/terms\/"/);
  assert.match(read("terms.html"), /href="\/refer\/terms\/"/);
});

test("referrals are logged from the order sheet: waiting on submit, payable when the order is done", () => {
  const sql = read("supabase/migrations/20261221_referrals_logged_from_order_sheet.sql");
  assert.match(sql, /create trigger order_intake_referral_logged after insert on public\.order_intake/);
  assert.match(sql, /'pending',\s*'Logged from the order sheet/);
  assert.match(sql, /update public\.referrals set status = 'approved'/);
  assert.match(sql, /new\.referrer_user_id = auth\.uid\(\)/, "a signed-in buyer can't name their own account");
  const admin = read("admin.html");
  assert.match(admin, /\["pending", "Waiting for delivery"\]/);
  assert.match(admin, /set its referral to Void/);
  const shared = read("shared.js");
  assert.match(shared, /async function checkRefField\(raw, buyer\)/);
  assert.match(shared, /if \(ok === true\) saveRef\(rr\.handle\);/, "a referrer typed at checkout carries to the order form");
});
