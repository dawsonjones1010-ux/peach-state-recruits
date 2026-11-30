-- Profile view counts for featured players (signed-in card) and the owner dashboard.
--
-- A "view" is one unique visitor on one Eastern calendar day on that player's
-- /player/<slug>/ page. Same-session refreshes were already skipped in the
-- browser (sessionStorage). Counts exclude bots, owner devices
-- (excluded_visitors and admin user ids), and the player's own visits
-- (his user_id, plus any visitor_id ever seen while he was signed in).
--
-- Source table: profile_views (session-deduped, first row 2026-11-17 evening ET).
-- visitor_id / user_id / is_bot were not stored on this table until this
-- migration. Historical rows are backfilled from matching site_events when
-- possible. Unique-visitor filtering is applied when those columns are present;
-- older rows without a visitor_id still count as one view each (one browser
-- session). site_events unique visitor ids began around 2026-11-29 3:17 PM ET.

alter table public.profile_views
  add column if not exists visitor_id uuid,
  add column if not exists user_id uuid default auth.uid(),
  add column if not exists is_bot boolean not null default false,
  add column if not exists ua text;

alter table public.profile_views
  drop constraint if exists profile_views_ua_len;
alter table public.profile_views
  add constraint profile_views_ua_len check (ua is null or char_length(ua) <= 160);

alter table public.profile_views
  drop constraint if exists profile_views_slug_fmt;
alter table public.profile_views
  add constraint profile_views_slug_fmt check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 80);

create index if not exists profile_views_slug_viewed_idx
  on public.profile_views (slug, viewed_at desc);
create index if not exists profile_views_visitor_idx
  on public.profile_views (visitor_id)
  where visitor_id is not null;

-- Clients may only write slug, source, visitor_id, and ua. user_id comes from
-- the login token (column default). is_bot is set by the trigger.
revoke all on public.profile_views from public, anon, authenticated;
grant insert (slug, source, visitor_id, ua) on public.profile_views to anon, authenticated;
grant select on public.profile_views to authenticated;

drop policy if exists "Anyone can count a view" on public.profile_views;
create policy "Anyone can count a view" on public.profile_views
  for insert to anon, authenticated
  with check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and char_length(slug) between 1 and 80
    and (source is null or char_length(source) < 40)
    and (ua is null or char_length(ua) <= 160)
  );

drop policy if exists "Admins read views" on public.profile_views;
create policy "Admins read views" on public.profile_views
  for select to authenticated
  using ((select public.is_admin()));

create or replace function public.profile_views_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.user_id := auth.uid();
  if new.ua is not null and public.ua_looks_like_bot(new.ua) then
    new.is_bot := true;
  else
    new.is_bot := false;
  end if;
  return new;
end;
$$;

drop trigger if exists profile_views_guard on public.profile_views;
create trigger profile_views_guard
  before insert on public.profile_views
  for each row execute function public.profile_views_guard();

revoke all on function public.profile_views_guard() from public, anon, authenticated;

-- Copy visitor_id, user_id, is_bot, and ua from the closest site_events page
-- view of the same profile, when one landed within 8 seconds.
with matches as (
  select distinct on (pv.id)
    pv.id,
    se.visitor_id,
    se.user_id,
    se.is_bot,
    se.ua
  from public.profile_views pv
  join public.site_events se
    on (se.action is null or se.action = 'pageview')
   and se.path = '/player/' || pv.slug || '/'
   and abs(extract(epoch from (se.created_at - pv.viewed_at))) <= 8
  order by pv.id, abs(extract(epoch from (se.created_at - pv.viewed_at))), se.id
)
update public.profile_views pv
set
  visitor_id = coalesce(pv.visitor_id, m.visitor_id),
  user_id    = coalesce(pv.user_id, m.user_id),
  is_bot     = pv.is_bot or coalesce(m.is_bot, false),
  ua         = coalesce(pv.ua, m.ua)
from matches m
where pv.id = m.id;

-- Period counts for one slug. p_owner is the featured player's login, used
-- only to drop his own visits. Never returns viewer identities.
create or replace function public.profile_view_period_counts(p_slug text, p_owner uuid)
returns table(this_week integer, last_week integer, all_time integer, first_viewed_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with bounds as (
    select
      ((now() at time zone 'America/New_York')::date - 6) at time zone 'America/New_York' as this_start,
      ((now() at time zone 'America/New_York')::date - 13) at time zone 'America/New_York' as last_start
  ),
  own_vids as (
    select pv.visitor_id
    from public.profile_views pv
    where p_owner is not null
      and pv.visitor_id is not null
      and pv.user_id = p_owner
    union
    select se.visitor_id
    from public.site_events se
    where p_owner is not null
      and se.visitor_id is not null
      and se.user_id = p_owner
  ),
  qualified as (
    select
      pv.id,
      pv.viewed_at,
      (pv.viewed_at at time zone 'America/New_York')::date as day_et,
      coalesce(pv.visitor_id::text, 'pv:' || pv.id::text) as vid
    from public.profile_views pv
    where pv.slug = p_slug
      and not pv.is_bot
      and (pv.user_id is null or not exists (select 1 from public.admins a where a.user_id = pv.user_id))
      and (pv.visitor_id is null or not exists (select 1 from public.excluded_visitors ev where ev.visitor_id = pv.visitor_id))
      and (p_owner is null or pv.user_id is distinct from p_owner)
      and (pv.visitor_id is null or p_owner is null or not exists (select 1 from own_vids o where o.visitor_id = pv.visitor_id))
  ),
  uniq as (
    select distinct q.day_et, q.vid, q.viewed_at
    from qualified q
  )
  select
    (select count(*)::integer from (select distinct day_et, vid from uniq, bounds where viewed_at >= bounds.this_start) x),
    (select count(*)::integer from (select distinct day_et, vid from uniq, bounds where viewed_at >= bounds.last_start and viewed_at < bounds.this_start) x),
    (select count(*)::integer from (select distinct day_et, vid from uniq) x),
    (select min(viewed_at) from uniq);
$$;

revoke all on function public.profile_view_period_counts(text, uuid) from public, anon, authenticated;

-- Signed-in featured player: only that player's own aggregates.
create or replace function public.get_my_profile_views()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  rec public.players%rowtype;
  c record;
  counts_start timestamptz;
  unique_since timestamptz;
begin
  if uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  select * into rec from public.players p where p.owner_id = uid limit 1;
  if rec.id is null then
    return jsonb_build_object('has_profile', false);
  end if;
  select * into c from public.profile_view_period_counts(rec.slug, rec.owner_id);
  select min(viewed_at) into counts_start from public.profile_views;
  select min(viewed_at) into unique_since from public.profile_views where visitor_id is not null;
  return jsonb_build_object(
    'has_profile', true,
    'slug', rec.slug,
    'this_week', coalesce(c.this_week, 0),
    'last_week', coalesce(c.last_week, 0),
    'all_time', coalesce(c.all_time, 0),
    'counts_start', counts_start,
    'unique_since', unique_since
  );
end;
$$;

revoke all on function public.get_my_profile_views() from public, anon;
grant execute on function public.get_my_profile_views() to authenticated;

-- Owner dashboard: per-player aggregates, no viewer identities.
create or replace function public.admin_profile_views()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  counts_start timestamptz;
  unique_since timestamptz;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Owner only.' using errcode = '42501';
  end if;
  select min(viewed_at) into counts_start from public.profile_views;
  select min(viewed_at) into unique_since from public.profile_views where visitor_id is not null;
  return jsonb_build_object(
    'counts_start', counts_start,
    'unique_since', unique_since,
    'players', coalesce((
      select jsonb_agg(row_to_json(x) order by x.all_time desc, x.this_week desc, x.name)
      from (
        select
          p.slug,
          p.name,
          p.published,
          p.sample,
          coalesce(c.this_week, 0) as this_week,
          coalesce(c.last_week, 0) as last_week,
          coalesce(c.all_time, 0) as all_time
        from public.players p
        left join lateral public.profile_view_period_counts(p.slug, p.owner_id) c on true
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_profile_views() from public, anon;
grant execute on function public.admin_profile_views() to authenticated;

notify pgrst, 'reload schema';
