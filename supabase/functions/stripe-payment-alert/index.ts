// Peach State Recruits: instant phone push (ntfy) when someone pays through Stripe.
// Stripe Payment Links create a Checkout Session, so we listen for checkout.session.completed.
// Auth = Stripe signature (STRIPE_WEBHOOK_SECRET env, or private_settings 'stripe_webhook_secret'); deploy with verify_jwt=false.
// The push contains only the package and amount: no names, emails or card details.
// ntfy topic: NTFY_TOPIC env, or private_settings 'ntfy_topic' (the same one the order-form alert uses).
import { instagramFromSession, referrerFromClientRef } from "./instagram.ts";
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const TOLERANCE_SECONDS = 300;
const PACKAGES: Record<number, string> = { 2500: "Basic", 4999: "Pro", 9999: "Elite" };

const text = (status: number, body: string) => new Response(body, { status });

async function setting(key: string): Promise<string> {
  const r = await fetch(`${SB}/rest/v1/private_settings?select=value&key=eq.${key}`, { headers: admin });
  if (!r.ok) return "";
  const rows = await r.json().catch(() => []);
  return rows?.[0]?.value || "";
}

function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function verify(raw: string, header: string, secret: string) {
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find((p) => p[0] === "t")?.[1];
  const sigs = parts.filter((p) => p[0] === "v1").map((p) => p[1]);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SECONDS) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`)));
  return sigs.some((s) => safeEqual(s, expected));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return text(405, "POST only");
  const raw = await req.text();
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") || (await setting("stripe_webhook_secret"));
  if (!secret) return text(503, "Webhook secret not set");
  if (!(await verify(raw, req.headers.get("stripe-signature") || "", secret))) return text(400, "Bad signature");

  let event: any;
  try { event = JSON.parse(raw); } catch { return text(400, "Bad JSON"); }
  if (event.type !== "checkout.session.completed") return text(200, "ignored");
  const s = event.data?.object || {};
  if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") return text(200, "not paid");

  const handle = instagramFromSession(s); // null when the field is missing: skipped gracefully
  // Package from the pre-tax subtotal (automatic tax is on), falling back to the total.
  const cents = Number(s.amount_subtotal ?? s.amount_total ?? 0);
  const amount = `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
  const pkg = PACKAGES[cents];
  const test = event.livemode === false;
  const who = handle ? `, @${handle}` : "";
  const title = `${test ? "TEST " : ""}PSR payment: ${pkg ? `${pkg} ${amount}` : amount}${who}`;
  // Once per event: Stripe retries and double-delivers.
  const dedupe = await fetch(`${SB}/rest/v1/stripe_alert_events`, {
    method: "POST", headers: { ...admin, Prefer: "return=minimal" }, body: JSON.stringify({ event_id: event.id, instagram: handle }),
  });
  if (dedupe.status === 409) return text(200, "duplicate");

  // Referral ($5 to the account that sent this buyer; Dawson pays it by hand). Only a real Peach State account username
  // counts: the row records that account (referrer_user_id), and the database refuses any other code. Never blocks the alert.
  const referrer = referrerFromClientRef(s.client_reference_id);
  let refNote = "";
  if (referrer && referrer !== handle && !test) {
    try {
      const u = await fetch(`${SB}/rest/v1/usernames?select=user_id&username=eq.${encodeURIComponent(referrer)}`, { headers: admin });
      const acct = u.ok ? ((await u.json().catch(() => []))[0]?.user_id || null) : null;
      if (!u.ok) {
        refNote = ` Referred by @${referrer}, but the account check failed. Add the referral by hand.`;
      } else if (!acct) {
        refNote = ` Referral code @${referrer} isn't a Peach State account, so no referral was recorded.`;
      } else {
        const r = await fetch(`${SB}/rest/v1/referrals?on_conflict=stripe_session_id`, {
          method: "POST", headers: { ...admin, Prefer: "return=minimal,resolution=ignore-duplicates" },
          body: JSON.stringify({ referrer_handle: referrer, referrer_user_id: acct, buyer_handle: handle, channel: "site", stripe_session_id: s.id || null }),
        });
        if (!r.ok) console.error("referral insert failed", r.status, await r.text().catch(() => ""));
        refNote = r.ok ? ` Referred by @${referrer} ($5 referral recorded).` : ` Referred by @${referrer}, but the referral didn't save. Add it by hand.`;
      }
    } catch (e) { console.error("referral insert error", e); refNote = ` Referred by @${referrer}, but the referral didn't save. Add it by hand.`; }
  }

  const topic = Deno.env.get("NTFY_TOPIC") || (await setting("ntfy_topic"));
  if (!topic) {
    await fetch(`${SB}/rest/v1/stripe_alert_events?event_id=eq.${encodeURIComponent(event.id)}`, { method: "DELETE", headers: admin });
    return text(503, "ntfy topic not set");
  }

  const message = `${pkg ? pkg + " package" : "Payment"} paid (${amount})${who}. They'll fill in the order form next.${refNote} Open your owner dashboard.`;
  const click = "https://peachstaterecruits.com/admin.html#orders";
  const tags = ["moneybag", "baseball"];
  let sent = false, via = "direct";
  try {
    const push = await fetch("https://ntfy.sh/", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, title, priority: 4, message, click, tags }),
    });
    sent = push.ok;
    await push.text().catch(() => "");
  } catch { /* fall through to the database route */ }
  if (!sent) {
    // ntfy.sh rate-limits the shared edge IPs (HTTP 429), so send from the database (pg_net) instead.
    via = "database";
    const rpc = await fetch(`${SB}/rest/v1/rpc/send_ntfy_alert`, {
      method: "POST", headers: admin,
      body: JSON.stringify({ p_title: title, p_message: message, p_click: click, p_tags: tags, p_priority: 4 }),
    });
    sent = rpc.ok;
  }
  if (!sent) {
    // Let Stripe retry: forget this event so the retry can alert.
    await fetch(`${SB}/rest/v1/stripe_alert_events?event_id=eq.${encodeURIComponent(event.id)}`, { method: "DELETE", headers: admin });
    return text(502, "alert failed");
  }
  return text(200, `alerted (${via})`);
});
