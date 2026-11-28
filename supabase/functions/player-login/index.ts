// Peach State Recruits: owner-only "Give login".
// Creates (or finds) the account for the email the owner enters, links it to the player's profile, and returns
// a short username plus a temporary password to DM. The player signs in at account.html with either, and must
// pick their own password on first sign-in (user_metadata.must_change_password).
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const admin = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const USER_RE = /^[a-z0-9_.]{3,20}$/;
const RESERVED = new Set(["admin", "administrator", "peachstate", "peachstaterecruits", "psr", "support", "help", "coach", "owner", "root", "null", "undefined"]);
const WORDS = ["Bat", "Glove", "Mound", "Dugout", "Slider", "Curve", "Diamond", "Bullpen", "Inning", "Homer", "Peach", "Cleat", "Fastball", "Lineup", "Rally"];

async function db(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}) {
  const res = await fetch(`${SB}/rest/v1/${path}`, {
    method: init.method || "GET",
    headers: { ...admin, ...(init.prefer ? { Prefer: init.prefer } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Database error (${res.status}): ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function isAdmin(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const u = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: auth } });
  if (!u.ok) return false;
  const user = await u.json();
  if (!user?.id) return false;
  const rows = await db(`admins?select=user_id&user_id=eq.${encodeURIComponent(user.id)}`);
  return rows.length > 0;
}

function rand(n: number) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
function tempPassword() {
  const digits = String(100000 + rand(900000));
  return `${WORDS[rand(WORDS.length)]}-${digits}-${WORDS[rand(WORDS.length)]}`;
}

async function findUserByEmail(email: string) {
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${SB}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: admin });
    if (!r.ok) throw new Error("Couldn't look up accounts.");
    const j = await r.json();
    const users = j.users || [];
    const hit = users.find((u: { email?: string }) => (u.email || "").toLowerCase() === email);
    if (hit) return hit;
    if (users.length < 200) return null;
  }
  return null;
}

async function pickUsername(userId: string, name: string, gradYear: number | null) {
  const mine = await db(`usernames?select=username&user_id=eq.${encodeURIComponent(userId)}`);
  if (mine.length) return mine[0].username as string;
  const parts = String(name || "").toLowerCase().normalize("NFD").replace(/[^a-z\s]/g, "").split(/\s+/).filter(Boolean);
  let base = (parts.length > 1 ? parts[0] + parts[parts.length - 1] : parts[0] || "player").slice(0, 16);
  if (base.length < 3) base = (base + "player").slice(0, 16);
  const tries = [base, gradYear ? base + String(gradYear).slice(-2) : "", ...Array.from({ length: 8 }, () => base + String(10 + rand(90)))].filter(Boolean);
  for (const u of tries) {
    if (!USER_RE.test(u) || RESERVED.has(u)) continue;
    const taken = await db(`usernames?select=user_id&username=eq.${encodeURIComponent(u)}`);
    if (taken.length) continue;
    try { await db("usernames", { method: "POST", prefer: "return=minimal", body: { user_id: userId, username: u } }); return u; } catch (_) { /* raced; try next */ }
  }
  throw new Error("Couldn't pick a username. Try again.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method !== "POST") return json(405, { error: "Method not allowed" });
    if (!(await isAdmin(req))) return json(401, { error: "Owner only. Sign in again." });
    const { playerId, email } = await req.json().catch(() => ({}));
    let cleanEmail = String(email || "").trim().toLowerCase();
    if (!playerId) return json(400, { error: "Missing player." });
    if (cleanEmail && !/^\S+@\S+\.\S+$/.test(cleanEmail)) return json(400, { error: "Enter a valid email, or leave it blank." });
    const rows = await db(`players?select=id,name,grad_year,slug,owner_id&id=eq.${encodeURIComponent(playerId)}`);
    if (!rows.length) return json(404, { error: "Player not found." });
    const player = rows[0];
    // No email given: a sign-in-only address on our own domain (never emailed). The player signs in with the username.
    const placeholder = !cleanEmail;
    if (placeholder) cleanEmail = `${String(player.slug || player.id).toLowerCase().replace(/[^a-z0-9-]/g, "")}@login.peachstaterecruits.com`;

    const password = tempPassword();
    // No email and the player already has an account: reset that one instead of making a second account.
    // deno-lint-ignore no-explicit-any
    let user: any = null;
    if (placeholder && player.owner_id) {
      const r = await fetch(`${SB}/auth/v1/admin/users/${player.owner_id}`, { headers: admin });
      if (r.ok) { const j = await r.json(); user = j?.id ? j : null; }
    }
    if (!user) user = await findUserByEmail(cleanEmail);
    const existing = !!user;
    if (user) {
      const r = await fetch(`${SB}/auth/v1/admin/users/${user.id}`, {
        method: "PUT", headers: admin,
        body: JSON.stringify({ password, email_confirm: true, user_metadata: { ...(user.user_metadata || {}), must_change_password: true } }),
      });
      if (!r.ok) return json(400, { error: "Couldn't update that account." });
    } else {
      const r = await fetch(`${SB}/auth/v1/admin/users`, {
        method: "POST", headers: admin,
        body: JSON.stringify({ email: cleanEmail, password, email_confirm: true, user_metadata: { must_change_password: true } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.id) return json(400, { error: j?.msg || j?.message || "Couldn't create the login." });
      user = j;
    }
    const username = await pickUsername(user.id, player.name, player.grad_year);
    await db(`players?id=eq.${encodeURIComponent(playerId)}`, {
      method: "PATCH", prefer: "return=minimal", body: placeholder ? { owner_id: user.id } : { owner_id: user.id, owner_email: cleanEmail },
    });
    return json(200, { ok: true, email: placeholder ? null : cleanEmail, username, password, existingAccount: existing && !placeholder });
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
});
