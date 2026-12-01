// Run: node --experimental-strip-types --test tests/stripe_payment_alert.instagram.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInstagram, instagramFromSession } from "../supabase/functions/stripe-payment-alert/instagram.ts";

const session = (fields) => ({ id: "cs_test", payment_status: "paid", amount_subtotal: 2500, custom_fields: fields });
const field = (value, key = "instagram") => ({ key, label: { custom: "Your Instagram @", type: "custom" }, optional: false, type: "text", text: { value } });

test("normalizes: trim, strip leading @, lowercase", () => {
  assert.equal(normalizeInstagram("  @Landon_Schmeelk_11 "), "landon_schmeelk_11");
  assert.equal(normalizeInstagram("@@Jake.M"), "jake.m");
  assert.equal(normalizeInstagram("Plain"), "plain");
});
test("empty / non-string gives null", () => {
  for (const v of ["", "   ", "@", null, undefined, 5, {}]) assert.equal(normalizeInstagram(v), null);
});
test("reads the instagram custom field", () => {
  assert.equal(instagramFromSession(session([field("@PeachState")])), "peachstate");
  assert.equal(instagramFromSession(session([field("x", "other"), field(" @Hand ")])), "hand");
});
test("missing field never throws", () => {
  assert.equal(instagramFromSession(session([])), null);
  assert.equal(instagramFromSession(session(null)), null);
  assert.equal(instagramFromSession({}), null);
  assert.equal(instagramFromSession(null), null);
  assert.equal(instagramFromSession(session([{ key: "instagram" }])), null);
  assert.equal(instagramFromSession(session([{ key: "instagram", text: null }])), null);
});
