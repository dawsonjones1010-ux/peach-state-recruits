-- Per-account activity: which features each signed-in person uses. Action names and safe metadata only
-- (never passwords, email text, notes or other free text). Owner-only read through SECURITY DEFINER RPCs.

-- 1) site_events gets a user_id. It is set by the database from the caller's login (column default), never by the client:
--    the browser roles have no INSERT privilege on user_id, so a client cannot supply or forge it.
--    No foreign key on purpose: logging must never block deleting an account.
alter table public.site_events add column if not exists user_id uuid default auth.uid();
create index if not exists site_events_user_idx on public.site_events (user_id, created_at desc) where user_id is not null;
-- Nobody but the SECURITY DEFINER functions below can read user_id (the admin dashboard's direct reads never see it).
revoke select on public.site_events from anon, authenticated;
grant select (id, created_at, path, ref, utm_source, utm_medium, utm_campaign, device, first_page, action, detail) on public.site_events to authenticated;
revoke insert (user_id) on public.site_events from anon, authenticated;

-- 2) Allowed actions and detail length (detail stays a short lowercase code: letters, digits, _ . -)
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove',
  'saved_camp_add','saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed']));
alter table public.site_events drop constraint if exists site_events_detail_len;
alter table public.site_events add constraint site_events_detail_len check (detail is null or (length(detail) <= 120 and detail ~ '^[a-z0-9_.-]*$'));

-- 3) Server-side logger used by the triggers below. Not callable by anyone through the API.
create or replace function public.log_account_event(p_user uuid, p_action text, p_detail text default null)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if p_user is null or not exists (select 1 from auth.users where id = p_user) then return; end if;
  insert into public.site_events (path, action, detail, user_id)
  values ('/_server', p_action, nullif(left(regexp_replace(lower(coalesce(p_detail, '')), '[^a-z0-9_.-]', '-', 'g'), 120), ''), p_user);
exception when others then null;   -- logging must never break the real action
end $$;
revoke all on function public.log_account_event(uuid, text, text) from public, anon, authenticated;

-- Names of columns whose value changed (names only, never values)
create or replace function public.changed_fields(o jsonb, n jsonb, skip text[])
returns text language sql immutable set search_path = public as $$
  select string_agg(k, '.' order by k) from jsonb_object_keys(n) k
  where k <> all (skip) and (o -> k) is distinct from (n -> k);
$$;
revoke all on function public.changed_fields(jsonb, jsonb, text[]) from public, anon, authenticated;

-- 4) Triggers (each one swallows its own errors)
create or replace function public.trg_log_saved_school() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if tg_op = 'INSERT' then perform public.log_account_event(new.user_id, 'saved_school_add');
  else perform public.log_account_event(old.user_id, 'saved_school_remove'); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists saved_schools_activity on public.saved_schools;
create trigger saved_schools_activity after insert or delete on public.saved_schools for each row execute function public.trg_log_saved_school();

create or replace function public.trg_log_saved_camp() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if tg_op = 'INSERT' then perform public.log_account_event(new.user_id, 'saved_camp_add');
  else perform public.log_account_event(old.user_id, 'saved_camp_remove'); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists saved_camps_activity on public.saved_camps;
create trigger saved_camps_activity after insert or delete on public.saved_camps for each row execute function public.trg_log_saved_camp();

create or replace function public.trg_log_email_draft() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin perform public.log_account_event(new.user_id, 'email_draft_saved', new.kind); return null;
exception when others then return null; end $$;
drop trigger if exists email_drafts_activity on public.email_drafts;
create trigger email_drafts_activity after insert on public.email_drafts for each row execute function public.trg_log_email_draft();

create or replace function public.trg_log_level_result() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin perform public.log_account_event(new.user_id, 'level_saved'); return null;
exception when others then return null; end $$;
drop trigger if exists level_results_activity on public.level_results;
create trigger level_results_activity after insert on public.level_results for each row execute function public.trg_log_level_result();

create or replace function public.trg_log_recruit_profile() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare ch text;
begin
  if tg_op = 'INSERT' then perform public.log_account_event(new.user_id, 'profile_saved', 'created'); return null; end if;
  ch := public.changed_fields(to_jsonb(old), to_jsonb(new), array['updated_at','created_at','user_id','workspace']);
  if ch is not null then perform public.log_account_event(new.user_id, 'profile_saved', ch);
  elsif (old.workspace is distinct from new.workspace) then perform public.log_account_event(new.user_id, 'workspace_saved'); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists recruit_profiles_activity on public.recruit_profiles;
create trigger recruit_profiles_activity after insert or update on public.recruit_profiles for each row execute function public.trg_log_recruit_profile();

-- Featured players editing their own profile: which fields changed (not the values)
create or replace function public.trg_log_player_edit() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare ch text;
begin
  if auth.uid() is null or new.owner_id is distinct from auth.uid() then return null; end if;
  ch := public.changed_fields(to_jsonb(old), to_jsonb(new), array['updated_at','coach_report','owner_id','owner_email']);
  if ch is not null then perform public.log_account_event(auth.uid(), 'player_profile_edit', ch); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists players_activity on public.players;
create trigger players_activity after update on public.players for each row execute function public.trg_log_player_edit();

create or replace function public.trg_log_player_video() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare owner uuid; pid uuid;
begin
  pid := coalesce(new.player_id, old.player_id);
  select owner_id into owner from public.players where id = pid;
  if owner is not null and owner = auth.uid() then
    perform public.log_account_event(owner, case when tg_op = 'INSERT' then 'video_added' else 'video_removed' end, coalesce(new.kind, old.kind));
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists player_videos_activity on public.player_videos;
create trigger player_videos_activity after insert or delete on public.player_videos for each row execute function public.trg_log_player_video();

-- Sign-ups, sign-ins and password changes come straight from the auth system, so they are exact.
create or replace function public.trg_log_auth_user() returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_account_event(new.id, 'account_created');
  elsif tg_op = 'DELETE' then
    delete from public.site_events where user_id = old.id;   -- no activity kept for deleted accounts
  else
    if new.last_sign_in_at is distinct from old.last_sign_in_at then perform public.log_account_event(new.id, 'sign_in'); end if;
    if new.encrypted_password is distinct from old.encrypted_password and coalesce(new.encrypted_password, '') <> '' then
      perform public.log_account_event(new.id, 'password_set', case when coalesce(old.encrypted_password, '') = '' then 'first' else 'changed' end);
    end if;
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists auth_users_activity_ins on auth.users;
create trigger auth_users_activity_ins after insert on auth.users for each row execute function public.trg_log_auth_user();
drop trigger if exists auth_users_activity_upd on auth.users;
create trigger auth_users_activity_upd after update of last_sign_in_at, encrypted_password on auth.users for each row execute function public.trg_log_auth_user();
drop trigger if exists auth_users_activity_del on auth.users;
create trigger auth_users_activity_del after delete on auth.users for each row execute function public.trg_log_auth_user();

-- 5) Earlier activity that already exists in the tables (tagged "earlier"); live logging starts now.
insert into public.site_events (created_at, path, action, detail, user_id)
select u.created_at, '/_server', 'account_created', 'earlier', u.id from auth.users u
where not exists (select 1 from public.site_events e where e.user_id = u.id and e.action = 'account_created');
insert into public.site_events (created_at, path, action, detail, user_id)
select u.last_sign_in_at, '/_server', 'sign_in', 'earlier', u.id from auth.users u
where u.last_sign_in_at is not null and not exists (select 1 from public.site_events e where e.user_id = u.id and e.action = 'sign_in');
insert into public.site_events (created_at, path, action, detail, user_id)
select s.created_at, '/_server', 'saved_school_add', 'earlier', s.user_id from public.saved_schools s
where exists (select 1 from auth.users u where u.id = s.user_id) and not exists (select 1 from public.site_events e where e.user_id = s.user_id and e.action = 'saved_school_add');
insert into public.site_events (created_at, path, action, detail, user_id)
select s.created_at, '/_server', 'saved_camp_add', 'earlier', s.user_id from public.saved_camps s
where exists (select 1 from auth.users u where u.id = s.user_id) and not exists (select 1 from public.site_events e where e.user_id = s.user_id and e.action = 'saved_camp_add');
insert into public.site_events (created_at, path, action, detail, user_id)
select d.created_at, '/_server', 'email_draft_saved', 'earlier', d.user_id from public.email_drafts d
where exists (select 1 from auth.users u where u.id = d.user_id) and not exists (select 1 from public.site_events e where e.user_id = d.user_id and e.action = 'email_draft_saved');
insert into public.site_events (created_at, path, action, detail, user_id)
select l.created_at, '/_server', 'level_saved', 'earlier', l.user_id from public.level_results l
where exists (select 1 from auth.users u where u.id = l.user_id) and not exists (select 1 from public.site_events e where e.user_id = l.user_id and e.action = 'level_saved');
insert into public.site_events (created_at, path, action, detail, user_id)
select r.created_at, '/_server', 'profile_saved', 'earlier', r.user_id from public.recruit_profiles r
where exists (select 1 from auth.users u where u.id = r.user_id) and not exists (select 1 from public.site_events e where e.user_id = r.user_id and e.action = 'profile_saved');

-- 6) Visitor stats ignore the server-side rows (they are account actions, not page views)
create or replace function public.site_stats(p_days integer default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  with e as (
    select * from public.site_events
    where created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))
      and path <> '/_server'
  )
  select case when public.is_admin() then jsonb_build_object(
    'days', greatest(1, least(coalesce(p_days, 30), 365)),
    'views', (select count(*) from e),
    'visits', (select count(*) from e where first_page),
    'views_today', (select count(*) from e where created_at >= date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York'),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'views', v, 'visits', s) order by d) from (
        select (created_at at time zone 'America/New_York')::date d, count(*) v, count(*) filter (where first_page) s from e group by 1) x), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'views', v) order by v desc) from (
        select path, count(*) v from e group by 1 order by 2 desc limit 12) x), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('source', src, 'visits', v) order by v desc) from (
        select coalesce(nullif(utm_source, ''), nullif(ref, ''), 'direct') src, count(*) v from e where first_page group by 1 order by 2 desc limit 10) x), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(jsonb_build_object('campaign', c, 'visits', v) order by v desc) from (
        select utm_campaign c, count(*) v from e where first_page and utm_campaign is not null group by 1 order by 2 desc limit 10) x), '[]'::jsonb),
    'devices', coalesce((select jsonb_object_agg(device, v) from (
        select coalesce(device, 'desktop') device, count(*) v from e where first_page group by 1) x), '{}'::jsonb)
  ) else null end;
$$;
revoke all on function public.site_stats(integer) from public, anon;
grant execute on function public.site_stats(integer) to authenticated;

-- 7) Owner-only RPCs
create or replace function public.admin_account_activity(p_user uuid, p_limit integer default 300)
returns jsonb language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare lim int := greatest(1, least(coalesce(p_limit, 300), 1000)); u record; res jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  select id, email, created_at, last_sign_in_at into u from auth.users where id = p_user;
  if not found then raise exception 'No such account.' using errcode = 'P0002'; end if;
  select jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'username', (select n.username from public.usernames n where n.user_id = u.id limit 1),
    'last_active', (select max(created_at) from public.site_events where user_id = u.id),
    'total', (select count(*) from public.site_events where user_id = u.id),
    'counts', coalesce((select jsonb_object_agg(a, c) from (select coalesce(action, 'page_view') a, count(*) c from public.site_events where user_id = u.id group by 1) x), '{}'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('t', created_at, 'action', coalesce(action, 'page_view'), 'detail', detail, 'path', path) order by created_at desc, id desc)
                        from (select * from public.site_events where user_id = u.id order by created_at desc, id desc limit lim) x), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_account_activity(uuid, integer) from public, anon;
grant execute on function public.admin_account_activity(uuid, integer) to authenticated;

create or replace function public.admin_feature_usage(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return (with e as (select * from public.site_events where user_id is not null and created_at >= now() - make_interval(days => d))
    select jsonb_build_object(
      'days', d,
      'events', (select count(*) from e),
      'active_users', (select count(distinct user_id) from e where coalesce(detail, '') <> 'earlier'),
      'features', coalesce((select jsonb_agg(jsonb_build_object('action', a, 'events', c, 'users', u) order by c desc) from (
          select coalesce(action, 'page_view') a, count(*) c, count(distinct user_id) u from e group by 1) x), '[]'::jsonb),
      'pages', coalesce((select jsonb_agg(jsonb_build_object('path', p, 'views', c, 'users', u) order by c desc) from (
          select path p, count(*) c, count(distinct user_id) u from e where action is null group by 1 order by 2 desc limit 12) x), '[]'::jsonb)));
end $$;
revoke all on function public.admin_feature_usage(integer) from public, anon;
grant execute on function public.admin_feature_usage(integer) to authenticated;

-- 8) Free accounts list: add last active + activity count
create or replace function public.admin_free_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  rows_json jsonb;
  total int; n24 int; n7 int; n_admin int; n_featured int; n_free int;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Owner only.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(r order by (r->>'created_at') desc), '[]'::jsonb) into rows_json
  from (
    select jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'username', (select n.username from public.usernames n where n.user_id = u.id limit 1),
      'created_at', u.created_at,
      'last_sign_in_at', u.last_sign_in_at,
      'confirmed', u.email_confirmed_at is not null,
      'is_admin', exists (select 1 from public.admins a where a.user_id = u.id),
      'featured_slug', (select p.slug from public.players p where p.owner_id = u.id order by p.created_at limit 1),
      'featured_name', (select p.name from public.players p where p.owner_id = u.id order by p.created_at limit 1),
      'first_name', rp.first_name, 'last_name', rp.last_name, 'grad_year', rp.grad_year, 'position', rp.primary_position,
      'has_profile', rp.user_id is not null,
      'saved_schools', (select count(*) from public.saved_schools s where s.user_id = u.id),
      'saved_camps', (select count(*) from public.saved_camps c where c.user_id = u.id),
      'level_results', (select count(*) from public.level_results l where l.user_id = u.id),
      'email_drafts', (select count(*) from public.email_drafts d where d.user_id = u.id),
      'last_active', (select max(e.created_at) from public.site_events e where e.user_id = u.id),
      'activity', (select count(*) from public.site_events e where e.user_id = u.id)
    ) as r
    from auth.users u
    left join public.recruit_profiles rp on rp.user_id = u.id
    order by u.created_at desc
    limit 5000
  ) q;

  select count(*),
         count(*) filter (where u.created_at >= now() - interval '24 hours'),
         count(*) filter (where u.created_at >= now() - interval '7 days'),
         count(*) filter (where exists (select 1 from public.admins a where a.user_id = u.id)),
         count(*) filter (where exists (select 1 from public.players p where p.owner_id = u.id)),
         count(*) filter (where not exists (select 1 from public.admins a where a.user_id = u.id)
                            and not exists (select 1 from public.players p where p.owner_id = u.id))
    into total, n24, n7, n_admin, n_featured, n_free
  from auth.users u;

  return jsonb_build_object(
    'total', total, 'new_24h', n24, 'new_7d', n7,
    'admins', n_admin, 'featured_logins', n_featured, 'free', n_free,
    'accounts', rows_json);
end $$;

revoke all on function public.admin_free_accounts() from public, anon;
grant execute on function public.admin_free_accounts() to authenticated;
