-- Player metrics with Verified / Unverified status and a private proof-photo bucket.
-- * Players add or edit their own metrics (exit velo, 60 time, ...). Every new or changed metric starts Unverified.
-- * A metric with a proof photo goes to the owner's review queue ('pending'); the owner approves or rejects it.
-- * Changing a verified metric's value resets it to Unverified. Photos live in a PRIVATE bucket.
-- * Metrics live in their own table, so re-publishing a player (tools/publish_player.py) can never wipe them.

-- ---------- helpers ----------
create or replace function public.metric_norm(p text) returns text language sql immutable set search_path = public as $$
  select lower(btrim(regexp_replace(replace(coalesce(p, ''), '-', ' '), '\s+', ' ', 'g')))
$$;

create or replace function public.metric_key(p_label text) returns text language sql immutable set search_path = public as $$
  select case public.metric_norm(p_label)
    when 'exit velo' then 'exit_velo' when 'exit velocity' then 'exit_velo' when 'ev' then 'exit_velo'
    when 'fb velo' then 'fb_velo' when 'fb velocity' then 'fb_velo' when 'fastball velo' then 'fb_velo' when 'fastball velocity' then 'fb_velo' when 'fb' then 'fb_velo'
    when '60 time' then 'sixty' when '60 yard' then 'sixty' when '60 yard dash' then 'sixty' when '60' then 'sixty' when '60 yd' then 'sixty' when 'sixty' then 'sixty'
    when 'pop time' then 'pop' when 'pop' then 'pop'
    when 'infield velo' then 'if_velo' when 'if velo' then 'if_velo' when 'infield velocity' then 'if_velo'
    when 'of velo' then 'of_velo' when 'outfield velo' then 'of_velo' when 'outfield velocity' then 'of_velo'
    else left(coalesce(nullif(btrim(regexp_replace(public.metric_norm(p_label), '[^a-z0-9]+', '_', 'g'), '_'), ''), 'x'), 40)
  end
$$;

create or replace function public.metric_label(p_label text) returns text language sql immutable set search_path = public as $$
  select case public.metric_key(p_label)
    when 'exit_velo' then 'Exit Velo' when 'fb_velo' then 'FB Velo' when 'sixty' then '60 Time'
    when 'pop' then 'Pop Time' when 'if_velo' then 'Infield Velo' when 'of_velo' then 'OF Velo'
    else btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g')) end
$$;

-- Validates one label/value pair. Returns {key,label,value} or raises a plain-English error.
create or replace function public.metric_check(p_label text, p_value text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare l text := btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g')); v text := btrim(coalesce(p_value, '')); k text;
begin
  if l = '' or length(l) > 40 or l !~ '^[A-Za-z0-9][A-Za-z0-9 /.#%&()''+-]*$' then
    raise exception 'Give the metric a short name (letters and numbers, up to 40 characters).' using errcode = '22023'; end if;
  k := public.metric_key(l);
  if k in ('height','weight','bats','throws','position','class','grad_year','school','team','hometown','name') then
    raise exception 'Height, weight, bats and throws are edited in the main profile, not as metrics.' using errcode = '22023'; end if;
  if v = '' or length(v) > 24 or v !~ '^[A-Za-z0-9][A-Za-z0-9 .:/%''"+-]*$' then
    raise exception 'Enter the value for % (up to 24 characters).', l using errcode = '22023'; end if;
  if k in ('exit_velo','fb_velo','sixty','pop','if_velo','of_velo') and v !~ '^[0-9]{1,3}(\.[0-9]{1,3})? ?[A-Za-z.]{0,10}$' then
    raise exception '% needs a number, like 88 or 7.05.', public.metric_label(l) using errcode = '22023'; end if;
  return jsonb_build_object('key', k, 'label', public.metric_label(l), 'value', v);
end $$;

-- ---------- table ----------
create table if not exists public.player_metrics (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade deferrable initially deferred,
  key text not null,
  label text not null,
  value text not null,
  status text not null default 'unverified' check (status in ('unverified','pending','verified','rejected')),
  source text not null default 'player' check (source in ('player','admin','publish','migrated')),
  proof_path text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  verified_by uuid,
  verified_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (player_id, key),
  check (status <> 'pending' or proof_path is not null),
  check (status <> 'verified' or verified_at is not null)
);
create index if not exists player_metrics_status_idx on public.player_metrics (status, submitted_at);
alter table public.player_metrics enable row level security;
revoke all on public.player_metrics from public, anon, authenticated;
grant select on public.player_metrics to authenticated;
drop policy if exists player_metrics_owner_read on public.player_metrics;
create policy player_metrics_owner_read on public.player_metrics for select to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())));
drop policy if exists player_metrics_admin_read on public.player_metrics;
create policy player_metrics_admin_read on public.player_metrics for select to authenticated using ((select public.is_admin()));
-- No insert/update/delete policies: every write goes through the functions below.

-- ---------- add / change from the profile row (admin dashboard, publish, old clients) ----------
create or replace function public._metric_set(p_player uuid, p_label text, p_value text, p_source text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare c jsonb := public.metric_check(p_label, p_value); old public.player_metrics;
begin
  select * into old from public.player_metrics where player_id = p_player and key = c->>'key';
  if not found then
    insert into public.player_metrics (player_id, key, label, value, source) values (p_player, c->>'key', c->>'label', c->>'value', p_source);
  elsif public.metric_norm(old.value) is distinct from public.metric_norm(c->>'value') then
    update public.player_metrics set label = c->>'label', value = c->>'value', status = 'unverified', proof_path = null, submitted_at = null,
      reviewed_at = null, verified_by = null, verified_at = null, review_note = null, source = p_source, updated_at = now() where id = old.id;
  end if;
end $$;
revoke all on function public._metric_set(uuid, text, text, text) from public, anon, authenticated;

-- Anything that isn't height / weight / bats / throws / position is moved out of players.measurables into player_metrics
-- (as Unverified), so a metric can never appear on a profile without a status.
create or replace function public.trg_split_metrics() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb; src text;
begin
  if new.measurables is null or jsonb_typeof(new.measurables) <> 'array' or lower(coalesce(new.sport, 'baseball')) <> 'baseball' then return new; end if;
  src := case when auth.uid() is null then 'publish' when public.is_admin() then 'admin' else 'player' end;
  for m in select x from jsonb_array_elements(new.measurables) x
           where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) not in ('height','weight','bats','throws','position')
  loop
    if btrim(coalesce(m->>'label', '')) <> '' and btrim(coalesce(m->>'value', '')) <> '' then
      perform public._metric_set(new.id, m->>'label', m->>'value', src);
    end if;
  end loop;
  new.measurables := coalesce((select jsonb_agg(x) from jsonb_array_elements(new.measurables) x
           where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) in ('height','weight','bats','throws','position')), '[]'::jsonb);
  return new;
end $$;
drop trigger if exists players_split_metrics on public.players;
create trigger players_split_metrics before insert or update of measurables on public.players for each row execute function public.trg_split_metrics();

-- ---------- private proof-photo bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('metric-proofs', 'metric-proofs', false, 8388608, array['image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.owns_player_folder(p_name text) returns boolean language sql stable security definer set search_path = public, storage, pg_temp as $$
  select exists (select 1 from public.players p where p.id::text = (storage.foldername(p_name))[1] and p.owner_id = auth.uid())
$$;
revoke all on function public.owns_player_folder(text) from public, anon;
grant execute on function public.owns_player_folder(text) to authenticated;

drop policy if exists metric_proofs_insert on storage.objects;
create policy metric_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'metric-proofs' and public.owns_player_folder(name));
drop policy if exists metric_proofs_read on storage.objects;
create policy metric_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'metric-proofs' and (public.owns_player_folder(name) or public.is_admin()));
drop policy if exists metric_proofs_delete on storage.objects;
create policy metric_proofs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'metric-proofs' and (public.owns_player_folder(name) or public.is_admin()));

-- ---------- player RPCs ----------
create or replace function public.save_my_metric(p_player_id uuid, p_label text, p_value text, p_proof_path text default null) returns jsonb
language plpgsql security definer set search_path = public, storage, pg_temp as $$
declare c jsonb; old public.player_metrics; r public.player_metrics; proof text := nullif(btrim(coalesce(p_proof_path, '')), '');
        discarded text; changed boolean; n int;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if not exists (select 1 from public.players where id = p_player_id and owner_id = auth.uid()) then
    raise exception 'That profile isn''t yours.' using errcode = '42501'; end if;
  c := public.metric_check(p_label, p_value);
  if proof is not null then
    if proof !~ ('^' || p_player_id::text || '/[A-Za-z0-9._-]{8,90}$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'metric-proofs' and o.name = proof) then
      raise exception 'Upload the proof photo first, then save.' using errcode = '22023'; end if;
  end if;
  select * into old from public.player_metrics where player_id = p_player_id and key = c->>'key' for update;
  if not found then
    select count(*) into n from public.player_metrics where player_id = p_player_id;
    if n >= 24 then raise exception 'That''s the limit of 24 metrics. Remove one first.' using errcode = '22023'; end if;
    insert into public.player_metrics (player_id, key, label, value, status, proof_path, submitted_at)
      values (p_player_id, c->>'key', c->>'label', c->>'value', case when proof is null then 'unverified' else 'pending' end, proof, case when proof is null then null else now() end)
      returning * into r;
    perform public.log_account_event(auth.uid(), 'metric_saved', c->>'key');
  else
    changed := public.metric_norm(old.value) is distinct from public.metric_norm(c->>'value');
    if changed then
      -- A new value is a new claim: back to Unverified, and the old photo no longer applies.
      discarded := old.proof_path;
      update public.player_metrics set label = c->>'label', value = c->>'value', status = case when proof is null then 'unverified' else 'pending' end,
        proof_path = proof, submitted_at = case when proof is null then null else now() end, reviewed_at = null, verified_by = null, verified_at = null,
        review_note = null, source = 'player', updated_at = now() where id = old.id returning * into r;
      perform public.log_account_event(auth.uid(), 'metric_saved', c->>'key');
    elsif proof is not null and old.status <> 'verified' then
      discarded := case when old.proof_path is distinct from proof then old.proof_path end;
      update public.player_metrics set label = c->>'label', status = 'pending', proof_path = proof, submitted_at = now(), reviewed_at = null,
        review_note = null, updated_at = now() where id = old.id returning * into r;
    else
      r := old;
    end if;
  end if;
  if r.status = 'pending' then perform public.log_account_event(auth.uid(), 'metric_proof_submitted', c->>'key'); end if;
  return jsonb_build_object('id', r.id, 'key', r.key, 'label', r.label, 'value', r.value, 'status', r.status, 'proof_path', r.proof_path,
    'review_note', r.review_note, 'discarded_proof', discarded);
end $$;
revoke all on function public.save_my_metric(uuid, text, text, text) from public, anon;
grant execute on function public.save_my_metric(uuid, text, text, text) to authenticated;

create or replace function public.delete_my_metric(p_id uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare old public.player_metrics;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  select m.* into old from public.player_metrics m join public.players p on p.id = m.player_id where m.id = p_id and p.owner_id = auth.uid();
  if not found then raise exception 'Metric not found.' using errcode = 'P0002'; end if;
  delete from public.player_metrics where id = old.id;
  perform public.log_account_event(auth.uid(), 'metric_removed', old.key);
  return old.proof_path;   -- the page deletes the photo file with the owner's own login
end $$;
revoke all on function public.delete_my_metric(uuid) from public, anon;
grant execute on function public.delete_my_metric(uuid) to authenticated;

-- ---------- owner review ----------
create or replace function public.admin_metric_queue() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'player_name', p.name, 'slug', p.slug, 'label', m.label, 'value', m.value,
        'proof_path', m.proof_path, 'submitted_at', m.submitted_at) order by m.submitted_at) from public.player_metrics m join public.players p on p.id = m.player_id
        where m.status = 'pending'), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x order by (x->>'reviewed_at') desc) from (
        select jsonb_build_object('id', m.id, 'player_name', p.name, 'slug', p.slug, 'label', m.label, 'value', m.value, 'status', m.status,
          'review_note', m.review_note, 'reviewed_at', m.reviewed_at, 'proof_path', m.proof_path) x
        from public.player_metrics m join public.players p on p.id = m.player_id where m.reviewed_at is not null order by m.reviewed_at desc limit 25) q), '[]'::jsonb),
    'counts', jsonb_build_object(
        'pending', (select count(*) from public.player_metrics where status = 'pending'),
        'verified', (select count(*) from public.player_metrics where status = 'verified'),
        'unverified', (select count(*) from public.player_metrics where status in ('unverified','rejected'))));
end $$;
revoke all on function public.admin_metric_queue() from public, anon;
grant execute on function public.admin_metric_queue() to authenticated;

create or replace function public.admin_review_metric(p_id uuid, p_decision text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.player_metrics; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  if note is not null and length(note) > 300 then raise exception 'Keep the note under 300 characters.' using errcode = '22023'; end if;
  select * into m from public.player_metrics where id = p_id for update;
  if not found then raise exception 'Metric not found.' using errcode = 'P0002'; end if;
  if p_decision = 'approve' then
    if m.proof_path is null then raise exception 'There is no proof photo to verify this against.' using errcode = '22023'; end if;
    update public.player_metrics set status = 'verified', verified_by = auth.uid(), verified_at = now(), reviewed_at = now(), review_note = note, updated_at = now() where id = p_id returning * into m;
  elsif p_decision = 'reject' then
    update public.player_metrics set status = 'rejected', verified_by = null, verified_at = null, reviewed_at = now(), review_note = note, updated_at = now() where id = p_id returning * into m;
  elsif p_decision = 'unverify' then
    update public.player_metrics set status = case when proof_path is null then 'unverified' else 'rejected' end, verified_by = null, verified_at = null, reviewed_at = now(), review_note = note, updated_at = now() where id = p_id returning * into m;
  else raise exception 'Unknown decision.' using errcode = '22023'; end if;
  return jsonb_build_object('id', m.id, 'status', m.status);
end $$;
revoke all on function public.admin_review_metric(uuid, text, text) from public, anon;
grant execute on function public.admin_review_metric(uuid, text, text) to authenticated;

-- ---------- public read (no proof paths, notes or reviewer ids ever leave the database) ----------
create or replace function public.public_player_metrics(p_slug text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', m.label, 'value', m.value, 'verified', m.status = 'verified')
    order by coalesce(array_position(array['exit_velo','fb_velo','sixty','pop','if_velo','of_velo'], m.key), 99), m.created_at), '[]'::jsonb)
  from public.player_metrics m join public.players p on p.id = m.player_id where p.slug = p_slug and p.published is true;
$$;
create or replace function public.public_all_metrics() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'label', m.label, 'value', m.value, 'verified', m.status = 'verified')
    order by p.slug, coalesce(array_position(array['exit_velo','fb_velo','sixty','pop','if_velo','of_velo'], m.key), 99), m.created_at), '[]'::jsonb)
  from public.player_metrics m join public.players p on p.id = m.player_id where p.published is true;
$$;
revoke all on function public.public_player_metrics(text), public.public_all_metrics() from public;
grant execute on function public.public_player_metrics(text), public.public_all_metrics() to anon, authenticated;

-- ---------- activity log: new action names ----------
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove',
  'saved_camp_add','saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed',
  'metric_saved','metric_proof_submitted','metric_removed']));

-- ---------- one-time move of existing metrics out of players.measurables (all start Unverified; nothing is marked verified) ----------
do $$
declare r record; m jsonb;
begin
  for r in select id, measurables from public.players where jsonb_typeof(measurables) = 'array' and lower(coalesce(sport, 'baseball')) = 'baseball' loop
    for m in select x from jsonb_array_elements(r.measurables) x
             where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) not in ('height','weight','bats','throws','position')
               and btrim(coalesce(x->>'value', '')) <> '' loop
      perform public._metric_set(r.id, m->>'label', m->>'value', 'migrated');
    end loop;
    update public.players set measurables = coalesce((select jsonb_agg(x) from jsonb_array_elements(r.measurables) x
        where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) in ('height','weight','bats','throws','position')), '[]'::jsonb)
      where id = r.id and exists (select 1 from jsonb_array_elements(r.measurables) x
        where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) not in ('height','weight','bats','throws','position'));
  end loop;
end $$;
