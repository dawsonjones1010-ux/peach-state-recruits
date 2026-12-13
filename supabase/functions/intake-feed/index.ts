// Peach State Recruits: private feed of upload-form submissions for the feature bot.
//
// GET  /functions/v1/intake-feed?key=<feed key>[&status=new][&limit=10][&format=text]
//      Newest-first list of submissions with player info and private download links (valid 7 days)
//      for the cover photo and clips. format=text gives one plain-text block per player for a chat bot.
// POST /functions/v1/intake-feed?key=<feed key>  body {"id":"<submission id>","status":"in_progress"|"done"}
//      Marks a submission so the bot doesn't pick it up again.
//
// The key lives in private_settings 'intake_feed_key' (never in this repo). It can also be sent as the
// x-feed-key header or "Authorization: Bearer <key>". Deploy with verify_jwt=false.
// Buyer email, phone and name are never returned: the bot only gets what a feature needs.
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const BUCKET = "order-uploads";
const LINK_SECONDS = 7 * 24 * 3600;
const FIELDS = "id,created_at,status,source,package,player_name,grad_year,position,school,team,location,height,weight,player_instagram,stats,notes,additional_info,metrics,clip_links,cover_file,files";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-feed-key, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function feedKey(): Promise<string> {
  const r = await fetch(`${SB}/rest/v1/private_settings?select=value&key=eq.intake_feed_key`, { headers: admin });
  if (!r.ok) return "";
  const rows = await r.json().catch(() => []);
  return rows?.[0]?.value || "";
}
function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function givenKey(req: Request, url: URL) {
  const auth = req.headers.get("authorization") || "";
  return req.headers.get("x-feed-key") || (auth.startsWith("Bearer ") ? auth.slice(7) : "") || url.searchParams.get("key") || "";
}
async function signed(path: string): Promise<string | null> {
  if (!path) return null;
  const enc = path.split("/").map(encodeURIComponent).join("/");
  const r = await fetch(`${SB}/storage/v1/object/sign/${BUCKET}/${enc}`, { method: "POST", headers: admin, body: JSON.stringify({ expiresIn: LINK_SECONDS }) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => ({}));
  const u = j.signedURL || j.signedUrl;
  return u ? `${SB}/storage/v1${u.startsWith("/") ? "" : "/"}${u}` : null;
}

type Row = Record<string, any>;
async function shape(r: Row) {
  const files: Row[] = Array.isArray(r.files) ? r.files : [];
  const coverPath = r.cover_file?.path || files.find((f) => /\/cover-/.test(f.path || ""))?.path || "";
  const clips = files.filter((f) => f.path && f.path !== coverPath);
  return {
    id: r.id,
    submitted: r.created_at,
    status: r.status,
    package: r.package,
    player: {
      name: r.player_name, grad_year: r.grad_year, position: r.position, school: r.school, team: r.team,
      location: r.location, height: r.height, weight: r.weight, instagram: r.player_instagram,
    },
    stats: r.stats || null,
    metrics: r.metrics && Object.keys(r.metrics).length ? r.metrics : null,
    notes: [r.notes, r.additional_info].filter(Boolean).join("\n\n") || null,
    cover_photo: coverPath ? { name: r.cover_file?.name || coverPath.split("/").pop(), url: await signed(coverPath) } : null,
    clips: await Promise.all(clips.map(async (f, i) => ({ n: i + 1, name: f.name, type: f.type, size: f.size, url: await signed(f.path) }))),
    clip_links: r.clip_links || null,
  };
}
function asText(s: Awaited<ReturnType<typeof shape>>) {
  const p = s.player, line = (k: string, v: unknown) => (v ? `${k}: ${v}\n` : "");
  let t = `=== ${p.name || "Player"} (${s.package} package) ===\n`;
  t += line("Submission id", s.id) + line("Submitted", s.submitted) + line("Grad year", p.grad_year) + line("Position", p.position);
  t += line("School", p.school) + line("Team", p.team) + line("Location", p.location) + line("Height", p.height) + line("Weight", p.weight);
  t += line("Instagram", p.instagram ? "@" + String(p.instagram).replace(/^@/, "") : "");
  if (s.metrics) t += `Metrics: ${Object.entries(s.metrics).map(([k, v]) => `${k} ${v}`).join(", ")}\n`;
  t += line("Stats", s.stats) + line("Notes", s.notes);
  if (s.cover_photo?.url) t += `Cover photo: ${s.cover_photo.url}\n`;
  s.clips.forEach((c) => { if (c.url) t += `Clip ${c.n}: ${c.url}\n`; });
  t += line("Clip links they pasted", s.clip_links);
  return t;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  const want = await feedKey();
  if (!want) return json(503, { error: "Feed is off: add intake_feed_key to private_settings." });
  if (!safeEqual(givenKey(req, url), want)) return json(401, { error: "Wrong or missing key." });

  try {
    if (req.method === "POST") {
      const { id, status } = await req.json().catch(() => ({}));
      if (!/^[0-9a-f-]{36}$/i.test(String(id || ""))) return json(400, { error: "Send the submission id." });
      if (!["new", "in_progress", "done"].includes(String(status))) return json(400, { error: "status must be new, in_progress or done." });
      const r = await fetch(`${SB}/rest/v1/order_intake?id=eq.${id}`, { method: "PATCH", headers: { ...admin, Prefer: "return=minimal" }, body: JSON.stringify({ status }) });
      return r.ok ? json(200, { ok: true, id, status }) : json(500, { error: "Couldn't update that submission." });
    }
    if (req.method !== "GET") return json(405, { error: "Use GET or POST." });

    const status = url.searchParams.get("status") || "new";
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 10, 1), 50);
    const filter = status === "all" ? "" : `&status=eq.${["new", "in_progress", "done"].includes(status) ? status : "new"}`;
    const r = await fetch(`${SB}/rest/v1/order_intake?select=${FIELDS}${filter}&order=created_at.desc&limit=${limit}`, { headers: admin });
    if (!r.ok) return json(500, { error: "Couldn't read submissions." });
    const rows = await Promise.all(((await r.json()) as Row[]).map(shape));

    if (url.searchParams.get("format") === "text") {
      const body = rows.length ? rows.map(asText).join("\n") : "No new uploads.\n";
      return new Response(body, { headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });
    }
    return json(200, { count: rows.length, submissions: rows });
  } catch (_e) {
    return json(500, { error: "Something went wrong reading the feed." });
  }
});
