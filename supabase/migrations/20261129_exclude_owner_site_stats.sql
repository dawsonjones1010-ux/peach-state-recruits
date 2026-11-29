-- Exclude the owner's browsing from site stats.
-- Rows are kept. site_stats and admin_feature_usage skip events whose
-- user_id is in public.admins, or whose visitor_id is in public.excluded_visitors.
-- The browser registers the current visitor_id when an admin is signed in.

create table if not exists public.excluded_visitors (
  visitor_id uuid primary key,
  created_at timestamptz not null default now()
);

alter table public.excluded_visitors enable row level security;

drop policy if exists excluded_visitors_admin_all on public.excluded_visitors;
create policy excluded_visitors_admin_all on public.excluded_visitors
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.excluded_visitors from public, anon, authenticated;
grant select, insert on public.excluded_visitors to authenticated;

create or replace function public.register_excluded_visitor(p_visitor uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Owner only.' using errcode = '42501';
  end if;
  if p_visitor is null then
    return;
  end if;
  insert into public.excluded_visitors (visitor_id)
  values (p_visitor)
  on conflict (visitor_id) do nothing;
end;
$$;

revoke all on function public.register_excluded_visitor(uuid) from public, anon;
grant execute on function public.register_excluded_visitor(uuid) to authenticated;

-- Backfill: any browser that ever logged an event while the owner was signed in.
insert into public.excluded_visitors (visitor_id)
select distinct se.visitor_id
from public.site_events se
where se.visitor_id is not null
  and se.user_id in (select a.user_id from public.admins a)
on conflict (visitor_id) do nothing;

create or replace function public.site_stats(p_days integer default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  with b as (
    select
      greatest(1, least(coalesce(p_days, 30), 365)) as days,
      date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' as today_start,
      now() - interval '7 days' as week_start
  ),
  e as (
    select se.*
    from public.site_events se, b
    where se.created_at >= now() - make_interval(days => b.days)
      and se.path <> '/_server'
      and (se.user_id is null or not exists (select 1 from public.admins a where a.user_id = se.user_id))
      and (se.visitor_id is null or not exists (select 1 from public.excluded_visitors ev where ev.visitor_id = se.visitor_id))
  ),
  ev as (
    select se.visitor_id, se.created_at
    from public.site_events se
    where se.visitor_id is not null
      and se.path <> '/_server'
      and (se.user_id is null or not exists (select 1 from public.admins a where a.user_id = se.user_id))
      and not exists (select 1 from public.excluded_visitors x where x.visitor_id = se.visitor_id)
  )
  select case when public.is_admin() then jsonb_build_object(
    'days', (select days from b),
    'views', (select count(*) from e),
    'visits', (select count(*) from e where first_page),
    'views_today', (select count(*) from e, b where e.created_at >= b.today_start),
    'unique_today', (select count(distinct ev.visitor_id) from ev, b where ev.created_at >= b.today_start),
    'unique_7d', (select count(distinct ev.visitor_id) from ev, b where ev.created_at >= b.week_start),
    'unique_all', (select count(distinct ev.visitor_id) from ev),
    'unique_period', (select count(distinct visitor_id) from e where visitor_id is not null),
    'unique_since', (select min(ev.created_at) from ev),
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

create or replace function public.admin_feature_usage(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return (with e as (
      select * from public.site_events se
      where se.user_id is not null
        and se.created_at >= now() - make_interval(days => d)
        and not exists (select 1 from public.admins a where a.user_id = se.user_id)
        and (se.visitor_id is null or not exists (select 1 from public.excluded_visitors ev where ev.visitor_id = se.visitor_id))
    )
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

notify pgrst, 'reload schema';
