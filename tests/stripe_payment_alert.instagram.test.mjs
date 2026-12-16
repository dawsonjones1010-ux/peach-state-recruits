// Run: node --experimental-strip-types --test tests/stripe_payment_alert.instagram.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInstagram, instagramFromSession, encodeIgRef, instagramFromClientRef } from "../supabase/functions/stripe-payment-alert/instagram.ts";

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

test("client_reference_id from the site step wins, dots round-trip", () => {
  assert.equal(encodeIgRef("jake.m_11"), "ig_jake-m_11");
  assert.equal(instagramFromClientRef("ig_jake-m_11"), "jake.m_11");
  assert.equal(instagramFromSession({ client_reference_id: "ig_peachstate", custom_fields: [field("@other")] }), "peachstate");
  assert.equal(instagramFromSession({ client_reference_id: encodeIgRef("a.b.c") }), "a.b.c");
});
test("falls back to the custom field when client_reference_id is missing or not ours", () => {
  assert.equal(instagramFromSession({ client_reference_id: null, custom_fields: [field("@Fallback")] }), "fallback");
  assert.equal(instagramFromSession({ client_reference_id: "order-123", custom_fields: [field("@Fallback")] }), "fallback");
  assert.equal(instagramFromSession({ client_reference_id: "order-123" }), null);
  assert.equal(instagramFromClientRef("ig_"), null);
  assert.equal(instagramFromClientRef(7), null);
});

import { referrerFromClientRef } from "../supabase/functions/stripe-payment-alert/instagram.ts";
test("referral tail: buyer before --ref-, referrer after, dots round-trip", () => {
  assert.equal(instagramFromClientRef("ig_x"), "x");
  assert.equal(referrerFromClientRef("ig_x"), null);
  assert.equal(instagramFromClientRef("ig_a-b--ref-c-d"), "a.b");
  assert.equal(referrerFromClientRef("ig_a-b--ref-c-d"), "c.d");
  assert.equal(instagramFromSession({ client_reference_id: "ig_jake-m_11--ref-peach_fam" }), "jake.m_11");
  assert.equal(referrerFromClientRef("ig_jake-m_11--ref-peach_fam"), "peach_fam");
});
test("self-referral gives no referrer", () => {
  assert.equal(referrerFromClientRef("ig_a-b--ref-a-b"), null);
  assert.equal(instagramFromClientRef("ig_a-b--ref-a-b"), "a.b");
});
test("garbage referral tails are rejected, never throw", () => {
  for (const v of ["ig_a--ref-", "ig_a--ref-b c", "ig_a--ref-b--ref-c", "ig_a--x-b", "ref-b", "", null, 42, "ig_a--ref-" + "b".repeat(31)])
    assert.equal(referrerFromClientRef(v), null);
  assert.equal(instagramFromClientRef("ig_a--ref-b--ref-c"), null);
});
