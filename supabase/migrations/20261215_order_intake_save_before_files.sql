-- Save order_intake before clip uploads finish.
--
-- Both upload forms used to insert the row only after every file had landed in
-- storage. If the browser stopped after the first clip, the files sat in
-- order-uploads under intake/<uuid>/ and public.order_intake never got a row,
-- so the player's name, details and additional information were lost, the
-- submission was not listed, and the after-insert notifications never fired.
--
-- Apply this migration BEFORE deploying the site change that calls
-- save_order_intake_upload. Until that deploy, the current pages keep working:
-- they still insert once at the end, upload_state defaults to 'complete', and
-- the existing after-insert notifications still fire once.
--
-- Notifications stay on those after-insert triggers (order_intake_notify and
-- order_intake_feature_studio). This migration does not add an update trigger,
-- so attaching files or marking the upload partial/complete does not notify a
-- second time. A same-tab retry reuses the row and does not insert again.
-- The new pages insert while upload_state is 'uploading', so the one
-- notification goes out when the details are saved, before the files finish.
-- The owner alert text and the Feature Studio payload are unchanged.
--
-- Anonymous visitors can insert but must not be able to read or update someone
-- else's row. A select policy wide enough to drive an update would expose
-- buyer email, phone and address, so file and detail fixes go through
-- save_order_intake_upload. The browser holds a random secret; the database
-- stores only its SHA-256. The function returns nothing and only writes the
-- row whose hash matches.

alter table public.order_intake
  add column if not exists storage_prefix text,
  add column if not exists upload_token_hash text,
  add column if not exists upload_state text not null default 'complete';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_intake_storage_prefix_chk') then
    alter table public.order_intake add constraint order_intake_storage_prefix_chk
      check (storage_prefix is null or storage_prefix = 'intake/' || id::text);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'order_intake_upload_token_hash_chk') then
    alter table public.order_intake add constraint order_intake_upload_token_hash_chk
      check (upload_token_hash is null or upload_token_hash ~ '^[0-9a-f]{64}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'order_intake_upload_state_chk') then
    alter table public.order_intake add constraint order_intake_upload_state_chk
      check (upload_state in ('uploading', 'partial', 'complete'));
  end if;
end $$;

comment on column public.order_intake.storage_prefix is
  'Private order-uploads folder for this row. Always intake/<id>, so a retry does not open a second folder.';
comment on column public.order_intake.upload_token_hash is
  'SHA-256 hex of the secret held in the browser that submitted this row. The secret itself is not stored.';
comment on column public.order_intake.upload_state is
  'uploading: details are saved and files may still be arriving. partial: the page stopped before every chosen file finished. complete: the file list is final, including rows saved before this column existed.';

-- The visitor chooses the row id so the page can keep writing after the insert
-- without a select policy. storage_prefix has to be intake/<that id>.
grant insert (id, storage_prefix, upload_token_hash, upload_state)
  on public.order_intake to anon, authenticated;

-- pgcrypto already lives in the extensions schema on Supabase. Install it only
-- when this database does not have it yet. Do not move an existing copy.
-- A database that already has extensions.digest (a local stand-in) is left alone.
create schema if not exists extensions;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pgcrypto') then
    return;
  end if;
  begin
    create extension pgcrypto with schema extensions;
  exception when others then
    if exists (
      select 1 from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'extensions' and p.proname = 'digest'
    ) then
      return;
    end if;
    raise;
  end;
end $$;

create or replace function public.save_order_intake_upload(
  p_id uuid,
  p_token text,
  p_files jsonb default null,
  p_cover_file jsonb default null,
  p_upload_state text default null,
  p_details jsonb default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_prefix text;
  v_state text;
  v_status text;
  v_key text;
  v_i int;
begin
  -- Anonymous uploaders have no auth.uid(). The unguessable token is the
  -- capability for this one row. The same error is used for a bad token, a
  -- missing row and a row the owner has already moved, so callers cannot
  -- tell those cases apart. No column values are returned.
  if p_id is null or p_token is null
     or char_length(p_token) < 32 or char_length(p_token) > 200 then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  v_hash := encode(extensions.digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex');

  select storage_prefix, upload_state, status
    into v_prefix, v_state, v_status
  from public.order_intake
  where id = p_id
    and upload_token_hash = v_hash
  for update;

  if not found or v_status is distinct from 'new' or v_prefix is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  -- A finished submission stays finished. A retry of the same page must not
  -- insert a second row (that would notify again) and must not reopen the file list.
  if v_state = 'complete' then
    return;
  end if;

  if p_upload_state is not null and p_upload_state not in ('uploading', 'partial', 'complete') then
    raise exception 'invalid upload state' using errcode = '22023';
  end if;

  if p_files is not null then
    if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) > 20 then
      raise exception 'invalid files' using errcode = '22023';
    end if;
    for v_i in 0 .. jsonb_array_length(p_files) - 1 loop
      perform public.intake_upload_file_ok(v_prefix, p_files -> v_i, 52428800);
    end loop;
  end if;

  if p_cover_file is not null then
    if jsonb_typeof(p_cover_file) is distinct from 'object' then
      raise exception 'invalid files' using errcode = '22023';
    end if;
    perform public.intake_upload_file_ok(v_prefix, p_cover_file, 15728640);
  end if;

  if p_details is not null then
    if jsonb_typeof(p_details) is distinct from 'object' or pg_column_size(p_details) > 20000 then
      raise exception 'invalid details' using errcode = '22023';
    end if;
    for v_key in select jsonb_object_keys(p_details) as k loop
      if v_key not in (
        'package', 'buyer_name', 'buyer_email', 'buyer_phone', 'player_name', 'grad_year',
        'position', 'school', 'team', 'location', 'height', 'weight', 'player_instagram',
        'stats', 'clip_links', 'notes', 'parent_ok', 'metrics', 'additional_info', 'source'
      ) then
        raise exception 'invalid details' using errcode = '22023';
      end if;
    end loop;
  end if;

  update public.order_intake set
    files = coalesce(p_files, files),
    cover_file = coalesce(p_cover_file, cover_file),
    upload_state = coalesce(p_upload_state, upload_state),
    package = case when p_details is not null and jsonb_exists(p_details, 'package') then p_details->>'package' else package end,
    buyer_name = case when p_details is not null and jsonb_exists(p_details, 'buyer_name') then p_details->>'buyer_name' else buyer_name end,
    buyer_email = case when p_details is not null and jsonb_exists(p_details, 'buyer_email') then nullif(p_details->>'buyer_email', '') else buyer_email end,
    buyer_phone = case when p_details is not null and jsonb_exists(p_details, 'buyer_phone') then nullif(p_details->>'buyer_phone', '') else buyer_phone end,
    player_name = case when p_details is not null and jsonb_exists(p_details, 'player_name') then p_details->>'player_name' else player_name end,
    grad_year = case when p_details is not null and jsonb_exists(p_details, 'grad_year') then (p_details->>'grad_year')::int else grad_year end,
    position = case when p_details is not null and jsonb_exists(p_details, 'position') then nullif(p_details->>'position', '') else position end,
    school = case when p_details is not null and jsonb_exists(p_details, 'school') then nullif(p_details->>'school', '') else school end,
    team = case when p_details is not null and jsonb_exists(p_details, 'team') then nullif(p_details->>'team', '') else team end,
    location = case when p_details is not null and jsonb_exists(p_details, 'location') then nullif(p_details->>'location', '') else location end,
    height = case when p_details is not null and jsonb_exists(p_details, 'height') then nullif(p_details->>'height', '') else height end,
    weight = case when p_details is not null and jsonb_exists(p_details, 'weight') then nullif(p_details->>'weight', '') else weight end,
    player_instagram = case when p_details is not null and jsonb_exists(p_details, 'player_instagram') then nullif(p_details->>'player_instagram', '') else player_instagram end,
    stats = case when p_details is not null and jsonb_exists(p_details, 'stats') then nullif(p_details->>'stats', '') else stats end,
    clip_links = case when p_details is not null and jsonb_exists(p_details, 'clip_links') then nullif(p_details->>'clip_links', '') else clip_links end,
    notes = case when p_details is not null and jsonb_exists(p_details, 'notes') then nullif(p_details->>'notes', '') else notes end,
    parent_ok = case when p_details is not null and jsonb_exists(p_details, 'parent_ok') then coalesce((p_details->>'parent_ok')::boolean, false) else parent_ok end,
    metrics = case when p_details is not null and jsonb_exists(p_details, 'metrics') then coalesce(p_details->'metrics', '{}'::jsonb) else metrics end,
    additional_info = case when p_details is not null and jsonb_exists(p_details, 'additional_info') then nullif(p_details->>'additional_info', '') else additional_info end,
    source = case when p_details is not null and jsonb_exists(p_details, 'source') then p_details->>'source' else source end
  where id = p_id
    and upload_token_hash = v_hash
    and status = 'new'
    and upload_state <> 'complete';

  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;

-- Checks one storage object the visitor claims to have uploaded. Paths have to
-- stay inside this row's own folder. The helper reads no table.
create or replace function public.intake_upload_file_ok(p_prefix text, p_item jsonb, p_max_bytes bigint)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_path text;
  v_rest text;
begin
  if p_item is null or jsonb_typeof(p_item) is distinct from 'object' or pg_column_size(p_item) > 2000 then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  v_path := p_item->>'path';
  if v_path is null or char_length(v_path) > 240 or position('/' in v_path) = 0 then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  if left(v_path, char_length(p_prefix) + 1) is distinct from p_prefix || '/' then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  v_rest := substr(v_path, char_length(p_prefix) + 2);
  if v_rest !~ '^(cover-[a-z0-9][a-z0-9.-]{0,80}|[1-9][0-9]{0,1}-[a-z0-9][a-z0-9.-]{0,120})$' then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  if position('/' in v_rest) > 0 or position(chr(92) in v_rest) > 0 or position('..' in v_rest) > 0 then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  if jsonb_exists(p_item, 'name') and char_length(coalesce(p_item->>'name', '')) > 240 then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  if jsonb_exists(p_item, 'type') and char_length(coalesce(p_item->>'type', '')) > 120 then
    raise exception 'invalid files' using errcode = '22023';
  end if;
  if jsonb_exists(p_item, 'size') then
    if jsonb_typeof(p_item->'size') is distinct from 'number'
       or (p_item->>'size') !~ '^[0-9]+$'
       or (p_item->>'size')::bigint > p_max_bytes then
      raise exception 'invalid files' using errcode = '22023';
    end if;
  end if;
end;
$$;

revoke all on function public.intake_upload_file_ok(text, jsonb, bigint) from public, anon, authenticated;
-- The upload function is security definer, so it runs as its owner and needs
-- execute on this helper. Visitors do not.
grant execute on function public.intake_upload_file_ok(text, jsonb, bigint) to current_user;
revoke all on function public.save_order_intake_upload(uuid, text, jsonb, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_order_intake_upload(uuid, text, jsonb, jsonb, text, jsonb) to anon, authenticated;

comment on function public.save_order_intake_upload(uuid, text, jsonb, jsonb, text, jsonb) is
  'Updates files, cover and whitelisted details for the one order_intake row whose upload token matches. Returns nothing. Does not change status and does not fire the intake notifications.';

-- Feature Studio webhook. This trigger already exists on the live database and
-- is not in an earlier migration. Captured here so a fresh database gets the
-- same after-insert behavior. The webhook URL and secret stay in
-- private_settings (feature_studio_webhook_url, feature_studio_webhook_secret)
-- and are not copied into this file. Still AFTER INSERT only: saving files
-- later does not call it again.
create or replace function public.notify_feature_studio_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hook_url text;
  hook_secret text;
begin
  if new.status is distinct from 'new' then
    return new;
  end if;
  select value into hook_url from public.private_settings where key = 'feature_studio_webhook_url';
  select value into hook_secret from public.private_settings where key = 'feature_studio_webhook_secret';
  if hook_url is null or hook_url = '' or hook_secret is null or hook_secret = '' then
    return new;
  end if;
  perform net.http_post(
    url := hook_url,
    body := jsonb_build_object(
      'submission_id', new.id,
      'player_name', new.player_name,
      'source', new.source,
      'submitted_at', new.created_at
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || hook_secret
    )
  );
  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.notify_feature_studio_upload() from public, anon, authenticated;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'order_intake_feature_studio'
      and tgrelid = 'public.order_intake'::regclass
      and not tgisinternal
  ) then
    create trigger order_intake_feature_studio
      after insert on public.order_intake
      for each row execute function public.notify_feature_studio_upload();
  end if;
end $$;
