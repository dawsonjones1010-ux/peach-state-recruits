// Local Postgres check for the intake migration. Does not touch the live database.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { PGlite } = require("@electric-sql/pglite");

const root = path.join(__dirname, "..");
const migrationPath = path.join(root, "supabase/migrations/20261215_order_intake_save_before_files.sql");
const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const TOKEN = "ab".repeat(32);
const OTHER_TOKEN = "cd".repeat(32);

function hash(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

const SHA256 = `
create schema if not exists extensions;
create or replace function extensions.u32(n bigint) returns bigint language sql immutable as $$
  select n & 4294967295
$$;
create or replace function extensions.rotr(x bigint, n int) returns bigint language sql immutable as $$
  select extensions.u32((x >> n) | extensions.u32(x << (32 - n)))
$$;
create or replace function extensions.digest(data bytea, algo text) returns bytea
language plpgsql immutable as $fn$
declare
  k bigint[] := array[
    1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,
    3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,
    3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,
    2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,
    666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,
    2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,
    430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,
    1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298
  ];
  h bigint[] := array[1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225];
  msg bytea; bitlen bigint; nchunks int; chunk int; i int; o int;
  w bigint[] := array_fill(0::bigint, array[64]);
  a bigint; b bigint; c bigint; d bigint; e bigint; f bigint; g bigint; hh bigint;
  s0 bigint; s1 bigint; chv bigint; maj bigint; t1 bigint; t2 bigint;
  hex text;
begin
  if lower(algo) is distinct from 'sha256' then
    raise exception 'unsupported digest %', algo;
  end if;
  bitlen := octet_length(data)::bigint * 8;
  msg := data || '\\x80'::bytea;
  while (octet_length(msg) % 64) <> 56 loop
    msg := msg || '\\x00'::bytea;
  end loop;
  msg := msg || substring(int8send(bitlen) from 1 for 8);
  nchunks := octet_length(msg) / 64;
  for chunk in 0 .. nchunks - 1 loop
    for i in 0 .. 15 loop
      o := chunk * 64 + i * 4;
      w[i + 1] := (get_byte(msg, o)::bigint << 24)
        + (get_byte(msg, o + 1)::bigint << 16)
        + (get_byte(msg, o + 2)::bigint << 8)
        + get_byte(msg, o + 3)::bigint;
    end loop;
    for i in 16 .. 63 loop
      s0 := extensions.u32(extensions.rotr(w[i - 14], 7) # extensions.rotr(w[i - 14], 18) # (w[i - 14] >> 3));
      s1 := extensions.u32(extensions.rotr(w[i - 1], 17) # extensions.rotr(w[i - 1], 19) # (w[i - 1] >> 10));
      w[i + 1] := extensions.u32(w[i - 15] + s0 + w[i - 6] + s1);
    end loop;
    a := h[1]; b := h[2]; c := h[3]; d := h[4]; e := h[5]; f := h[6]; g := h[7]; hh := h[8];
    for i in 1 .. 64 loop
      s1 := extensions.u32(extensions.rotr(e, 6) # extensions.rotr(e, 11) # extensions.rotr(e, 25));
      chv := extensions.u32((e & f) # (extensions.u32(~ e) & g));
      t1 := extensions.u32(hh + s1 + chv + k[i] + w[i]);
      s0 := extensions.u32(extensions.rotr(a, 2) # extensions.rotr(a, 13) # extensions.rotr(a, 22));
      maj := extensions.u32((a & b) # (a & c) # (b & c));
      t2 := extensions.u32(s0 + maj);
      hh := g; g := f; f := e; e := extensions.u32(d + t1); d := c; c := b; b := a; a := extensions.u32(t1 + t2);
    end loop;
    h[1] := extensions.u32(h[1] + a); h[2] := extensions.u32(h[2] + b);
    h[3] := extensions.u32(h[3] + c); h[4] := extensions.u32(h[4] + d);
    h[5] := extensions.u32(h[5] + e); h[6] := extensions.u32(h[6] + f);
    h[7] := extensions.u32(h[7] + g); h[8] := extensions.u32(h[8] + hh);
  end loop;
  hex := '';
  for i in 1 .. 8 loop
    hex := hex || lpad(to_hex(h[i]), 8, '0');
  end loop;
  return decode(hex, 'hex');
end
$fn$;
`;

async function applyChain(db) {
  await db.exec(SHA256);
  await db.exec(`
    create schema if not exists auth;
    create schema if not exists storage;
    create schema if not exists net;
    create table if not exists auth.users (id uuid primary key);
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table if not exists public.admins (user_id uuid primary key);
    create or replace function public.is_admin() returns boolean
      language sql stable security definer set search_path = public as $$
      select exists (select 1 from public.admins where user_id = auth.uid());
    $$;
    create table if not exists storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    create table if not exists storage.objects (
      id uuid primary key default gen_random_uuid(), bucket_id text, name text
    );
    create table if not exists public._http_log (
      id int generated always as identity primary key,
      url text, body jsonb, headers jsonb
    );
    create or replace function net.http_post(url text, body jsonb, headers jsonb default '{}'::jsonb)
      returns bigint language plpgsql as $$
      begin
        insert into public._http_log(url, body, headers) values (url, body, headers);
        return 1;
      end $$;
    create role anon;
    create role authenticated;
    grant usage on schema public to anon, authenticated;
    grant usage on schema auth to anon, authenticated;
  `);
  const files = [
    "20261128_order_intake.sql",
    "20261128_order_intake_alert.sql",
    "20261201_order_intake_cover_metrics.sql",
    "20261202_order_intake_dm_upload.sql",
    "20261202_order_intake_additional_info.sql",
    "20261215_order_intake_save_before_files.sql"
  ];
  for (const name of files) {
    await db.exec(fs.readFileSync(path.join(root, "supabase/migrations", name), "utf8"));
  }
  await db.exec(fs.readFileSync(migrationPath, "utf8"));
}

test("migration source keeps the webhook address and secret out of the repo", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /feature_studio_webhook_url/);
  assert.match(sql, /feature_studio_webhook_secret/);
  assert.doesNotMatch(sql, /https?:\/\/(?!ntfy\.sh|peachstaterecruits\.com)/);
  assert.doesNotMatch(sql, /Bearer [A-Za-z0-9]/);
  assert.equal(sql.includes("test-secret"), false);
});

test("partial and completed uploads notify once and visitors cannot read another submission", async () => {
  const db = new PGlite();
  await applyChain(db);
  await db.exec(`
    insert into public.private_settings(key, value) values
      ('ntfy_topic', 'test-topic'),
      ('feature_studio_webhook_url', 'https://example.test/hook'),
      ('feature_studio_webhook_secret', 'test-secret');
  `);

  const tokenHash = hash(TOKEN);
  const sqlHash = (await db.query(
    "select encode(extensions.digest(convert_to($1, 'utf8'), 'sha256'), 'hex') as h",
    [TOKEN]
  )).rows[0].h;
  assert.equal(sqlHash, tokenHash);

  await db.exec("set role anon");
  await db.query(
    `insert into public.order_intake (
      id, package, buyer_name, player_name, grad_year, position, school, player_instagram,
      additional_info, source, storage_prefix, upload_token_hash, upload_state, files
    ) values (
      $1, 'basic', 'Avery Cole', 'Avery Cole', 2028, 'SS', 'Lassiter', 'averycole',
      'Throws right. Extra info.', 'dm_upload', $2, $3, 'uploading', '[]'::jsonb
    )`,
    [ID, "intake/" + ID, tokenHash]
  );
  await db.exec("reset role");

  let logs = (await db.query("select url, body, headers from public._http_log order by id")).rows;
  assert.equal(logs.length, 2, "owner alert and Feature Studio each fire once on insert");
  const studio = logs.find(r => r.url === "https://example.test/hook");
  const owner = logs.find(r => r.url === "https://ntfy.sh/");
  assert.ok(studio && owner);
  assert.equal(studio.body.submission_id, ID);
  assert.equal(studio.body.player_name, "Avery Cole");
  assert.equal(studio.body.source, "dm_upload");
  assert.equal(studio.headers.Authorization, "Bearer test-secret");
  assert.match(owner.body.message, /photo and clips/);
  assert.match(owner.body.message, /Throws right/);

  const prefix = "intake/" + ID;
  await db.exec("set role anon");
  await db.query(
    `select public.save_order_intake_upload(
      p_id := $1, p_token := $2,
      p_cover_file := $3::jsonb,
      p_upload_state := 'uploading'
    )`,
    [ID, TOKEN, JSON.stringify({ path: prefix + "/cover-photo.png", name: "photo.png", size: 1200, type: "image/png" })]
  );
  await db.query(
    `select public.save_order_intake_upload(
      p_id := $1, p_token := $2,
      p_files := $3::jsonb,
      p_upload_state := 'partial'
    )`,
    [ID, TOKEN, JSON.stringify([{ path: prefix + "/1-img-3786.mov", name: "IMG_3786.MOV", size: 26000000, type: "video/quicktime" }])]
  );
  await db.exec("reset role");

  logs = (await db.query("select count(*)::int n from public._http_log")).rows[0].n;
  assert.equal(logs, 2, "attaching files does not notify again");
  let row = (await db.query("select player_name, additional_info, upload_state, files, cover_file, buyer_email from public.order_intake where id = $1", [ID])).rows[0];
  assert.equal(row.player_name, "Avery Cole");
  assert.equal(row.additional_info, "Throws right. Extra info.");
  assert.equal(row.buyer_email, null);
  assert.equal(row.upload_state, "partial");
  assert.equal(row.files.length, 1);
  assert.equal(row.files[0].path, prefix + "/1-img-3786.mov");
  assert.equal(row.cover_file.path, prefix + "/cover-photo.png");

  await db.exec("set role anon");
  await assert.rejects(
    db.query("select public.save_order_intake_upload(p_id := $1, p_token := $2, p_upload_state := 'partial')", [ID, OTHER_TOKEN]),
    /not allowed/
  );
  await assert.rejects(
    db.query(
      "select public.save_order_intake_upload(p_id := $1, p_token := $2, p_files := $3::jsonb)",
      [ID, TOKEN, JSON.stringify([{ path: "intake/" + OTHER + "/1-clip.mov", name: "x.mov", size: 1, type: "video/mp4" }])]
    ),
    /invalid files/
  );
  await assert.rejects(
    db.query(
      "select public.save_order_intake_upload(p_id := $1, p_token := $2, p_details := $3::jsonb)",
      [ID, TOKEN, JSON.stringify({ status: "done", buyer_email: "other@example.com" })]
    ),
    /invalid details/
  );
  await db.query(
    `select public.save_order_intake_upload(
      p_id := $1, p_token := $2,
      p_files := $3::jsonb,
      p_upload_state := 'complete',
      p_details := $4::jsonb
    )`,
    [ID, TOKEN, JSON.stringify([
      { path: prefix + "/1-img-3786.mov", name: "IMG_3786.MOV", size: 26000000, type: "video/quicktime" },
      { path: prefix + "/2-clip.mov", name: "clip2.mov", size: 10, type: "video/mp4" },
      { path: prefix + "/3-clip.mov", name: "clip3.mov", size: 10, type: "video/mp4" }
    ]), JSON.stringify({ additional_info: "Updated extra info", player_name: "Avery Cole" })]
  );
  await db.query(
    `select public.save_order_intake_upload(
      p_id := $1, p_token := $2,
      p_files := '[]'::jsonb,
      p_details := '{"buyer_email":"other@example.com","player_name":"Replaced"}'::jsonb
    )`,
    [ID, TOKEN]
  );
  await db.exec("reset role");
  assert.equal((await db.query("select count(*)::int n from public._http_log")).rows[0].n, 2);
  row = (await db.query("select upload_state, files, additional_info, player_name, buyer_email from public.order_intake where id = $1", [ID])).rows[0];
  assert.equal(row.upload_state, "complete");
  assert.equal(row.files.length, 3);
  assert.equal(row.additional_info, "Updated extra info");
  assert.equal(row.player_name, "Avery Cole");
  assert.equal(row.buyer_email, null);

  await db.exec("set role anon");
  await assert.rejects(db.query("select * from public.order_intake"), /permission denied/);
  await assert.rejects(db.query("update public.order_intake set player_name = 'Hacker'"), /permission denied/);
  await db.exec("reset role");

  row = (await db.query("select player_name, buyer_email, status, upload_state, files from public.order_intake where id = $1", [ID])).rows[0];
  assert.equal(row.player_name, "Avery Cole");
  assert.equal(row.buyer_email, null);
  assert.equal(row.status, "new");
  assert.equal(row.upload_state, "complete");
  assert.equal(row.files.length, 3);

  await db.exec("select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000aa', false)");
  await db.exec("set role authenticated");
  assert.equal((await db.query("select * from public.order_intake")).rows.length, 0);
  const updated = await db.query("update public.order_intake set buyer_phone = '555' where id = $1 returning id", [ID]);
  assert.equal(updated.rows.length, 0);
  await db.exec("reset role");
  assert.equal((await db.query("select buyer_phone from public.order_intake where id = $1", [ID])).rows[0].buyer_phone, null);

  const oldBefore = (await db.query("select count(*)::int n from public._http_log")).rows[0].n;
  await db.exec("set role anon");
  await db.query(
    `insert into public.order_intake (package, buyer_name, buyer_email, player_name)
     values ('pro', 'Old Page', 'old@example.com', 'Old Page Player')`
  );
  await db.exec("reset role");
  const oldRow = (await db.query("select upload_state from public.order_intake where player_name = 'Old Page Player'")).rows[0];
  assert.equal(oldRow.upload_state, "complete");
  assert.equal((await db.query("select count(*)::int n from public._http_log")).rows[0].n, oldBefore + 2);

  const trig = (await db.query(
    "select tgname, pg_get_triggerdef(oid) as def from pg_trigger where tgrelid = 'public.order_intake'::regclass and not tgisinternal order by tgname"
  )).rows;
  assert.deepEqual(trig.map(t => t.tgname), ["order_intake_feature_studio", "order_intake_notify"]);
  for (const t of trig) {
    assert.match(t.def, /AFTER INSERT/);
    assert.doesNotMatch(t.def, /UPDATE/);
  }
  const ownerFn = (await db.query("select pg_get_functiondef('public.notify_order_intake()'::regprocedure) as def")).rows[0].def;
  assert.match(ownerFn, /Additional information/);
  const studioFn = (await db.query("select pg_get_functiondef('public.notify_feature_studio_upload()'::regprocedure) as def")).rows[0].def;
  assert.match(studioFn, /feature_studio_webhook_secret/);
  assert.equal(studioFn.includes("test-secret"), false);
  assert.equal(studioFn.includes("example.test"), false);

  const grants = (await db.query(
    `select grantee from information_schema.routine_privileges
     where routine_name = 'save_order_intake_upload'`
  )).rows.map(r => r.grantee);
  assert.ok(grants.includes("anon") && grants.includes("authenticated"));
  assert.equal(grants.includes("PUBLIC"), false);
  const helper = (await db.query(
    `select grantee from information_schema.routine_privileges where routine_name = 'intake_upload_file_ok'`
  )).rows.map(r => r.grantee);
  assert.equal(helper.includes("anon") || helper.includes("PUBLIC"), false);

  await db.close();
});
