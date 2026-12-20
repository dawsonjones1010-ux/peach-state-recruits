// Peach State Recruits: deletes an order's uploaded files (bucket order-uploads) once the order is done.
//
// POST /functions/v1/intake-cleanup   header x-cleanup-key: <private_settings 'intake_cleanup_key'>
//   {"id": "<order_intake id>"}        one order (the database trigger sends this when status becomes 'done')
//   {"ids": ["...", "..."]}             several orders
//   {"sweep": true}                     every done order whose files are not deleted yet (daily safety net)
//   add "dry_run": true to list what would be deleted without deleting it.
//
// Safety: only orders whose status is 'done' right now; only folders shaped intake/<uuid>; a folder that any
// order not marked done also points to is skipped. Files go through the Storage API, so the space is freed.
// On success the row's files_deleted_at is set. Deploy with verify_jwt=false (it checks its own key).
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const BUCKET = "order-uploads";
const FOLDER = /^intake\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { "Content-Type": "application/json" } });

type Row = Record<string, any>;
async function setting(key: string): Promise<string> {
  const r = await fetch(`${SB}/rest/v1/private_settings?select=value&key=eq.${key}`, { headers: admin });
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
// The intake/<uuid> folders a row points to, from storage_prefix and every stored file path.
function folders(r: Row): string[] {
  const paths: string[] = [];
  if (r.storage_prefix) paths.push(String(r.storage_prefix));
  if (r.cover_file && r.cover_file.path) paths.push(String(r.cover_file.path));
  if (Array.isArray(r.files)) r.files.forEach((f: Row) => { if (f && f.path) paths.push(String(f.path)); });
  const out = new Set<string>();
  paths.forEach((p) => {
    const m = p.replace(/^\/+/, "").split("/");
    const f = `${m[0]}/${m[1] || ""}`;
    if (FOLDER.test(f)) out.add(f);
  });
  return [...out];
}
async function listFolder(folder: string): Promise<string[]> {
  const names: string[] = [];
  for (let offset = 0; offset < 10000; offset += 1000) {
    const r = await fetch(`${SB}/storage/v1/object/list/${BUCKET}`, {
      method: "POST", headers: admin, body: JSON.stringify({ prefix: folder, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
    });
    if (!r.ok) throw new Error(`list ${folder}: ${r.status}`);
    const items = (await r.json()) as Row[];
    items.forEach((it) => { if (it && it.id && it.name) names.push(`${folder}/${it.name}`); }); // id null = a subfolder
    if (items.length < 1000) break;
  }
  return names;
}
async function removePaths(paths: string[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    const r = await fetch(`${SB}/storage/v1/object/${BUCKET}`, { method: "DELETE", headers: admin, body: JSON.stringify({ prefixes: chunk }) });
    if (!r.ok) throw new Error(`delete: ${r.status} ${await r.text().catch(() => "")}`);
    const gone = await r.json().catch(() => []);
    n += Array.isArray(gone) ? gone.length : 0;
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST." });
  const want = await setting("intake_cleanup_key");
  if (!want) return json(503, { error: "Cleanup is off: add intake_cleanup_key to private_settings." });
  if (!safeEqual(req.headers.get("x-cleanup-key") || "", want)) return json(401, { error: "Wrong or missing key." });
  const body = await req.json().catch(() => ({})) as Row;
  const dry = body.dry_run === true;

  const cols = "id,status,storage_prefix,cover_file,files,files_deleted_at";
  let rows: Row[] = [];
  if (body.sweep === true) {
    const r = await fetch(`${SB}/rest/v1/order_intake?select=${cols}&status=eq.done&files_deleted_at=is.null&limit=200`, { headers: admin });
    if (!r.ok) return json(500, { error: "Couldn't read orders." });
    rows = await r.json();
  } else {
    const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(String).filter((x: string) => ID.test(x)).slice(0, 200);
    if (!ids.length) return json(400, { error: "Send id, ids or sweep." });
    const r = await fetch(`${SB}/rest/v1/order_intake?select=${cols}&id=in.(${ids.join(",")})`, { headers: admin });
    if (!r.ok) return json(500, { error: "Couldn't read orders." });
    rows = await r.json();
  }

  // Folders that an order not marked done still uses are never touched.
  const openR = await fetch(`${SB}/rest/v1/order_intake?select=id,storage_prefix,cover_file,files&status=neq.done`, { headers: admin });
  if (!openR.ok) return json(500, { error: "Couldn't read open orders." });
  const inUse = new Set<string>();
  ((await openR.json()) as Row[]).forEach((o) => folders(o).forEach((f) => inUse.add(f)));

  const results: Row[] = [];
  let totalFiles = 0, totalBytes = 0;
  for (const row of rows) {
    if (row.status !== "done") { results.push({ id: row.id, skipped: `status is ${row.status}` }); continue; }
    const fs = folders(row), kept = fs.filter((f) => inUse.has(f)), go = fs.filter((f) => !inUse.has(f));
    try {
      const paths: string[] = [];
      for (const f of go) paths.push(...(await listFolder(f)));
      let deleted = 0;
      if (!dry && paths.length) deleted = await removePaths(paths);
      if (!dry && !kept.length) {
        await fetch(`${SB}/rest/v1/order_intake?id=eq.${row.id}`, { method: "PATCH", headers: { ...admin, Prefer: "return=minimal" }, body: JSON.stringify({ files_deleted_at: new Date().toISOString() }) });
      }
      totalFiles += dry ? paths.length : deleted;
      results.push({ id: row.id, folders: go, kept_in_use: kept, files: dry ? paths.length : deleted, ...(dry ? { paths } : {}) });
    } catch (e) {
      results.push({ id: row.id, error: String((e as Error).message || e) });
    }
  }
  return json(200, { dry_run: dry, orders: rows.length, files: totalFiles, results });
});
