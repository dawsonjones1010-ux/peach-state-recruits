-- Anonymous unique-visitor counts for the owner dashboard.
-- visitor_id is a random UUID the browser stores in localStorage (psr_vid).
-- It is not a cookie, not an IP, and not tied to a name, email or account.
-- Past rows stay null and cannot be deduped.

alter table public.site_events
  add column if not exists visitor_id uuid;

create index if not exists site_events_visitor_created_idx
  on public.site_events (visitor_id, created_at);

grant insert (visitor_id) on public.site_events to anon, authenticated;
grant select (visitor_id) on public.site_events to authenticated;

-- Owner-only summary. Returns null for everyone else.
-- Unique-visitor fields only count rows that have a visitor_id.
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
  )
  select case when public.is_admin() then jsonb_build_object(
    'days', (select days from b),
    'views', (select count(*) from e),
    'visits', (select count(*) from e where first_page),
    'views_today', (select count(*) from e, b where e.created_at >= b.today_start),
    'unique_today', (select count(distinct se.visitor_id) from public.site_events se, b
      where se.visitor_id is not null and se.path <> '/_server' and se.created_at >= b.today_start),
    'unique_7d', (select count(distinct se.visitor_id) from public.site_events se, b
      where se.visitor_id is not null and se.path <> '/_server' and se.created_at >= b.week_start),
    'unique_all', (select count(distinct se.visitor_id) from public.site_events se
      where se.visitor_id is not null and se.path <> '/_server'),
    'unique_period', (select count(distinct visitor_id) from e where visitor_id is not null),
    'unique_since', (select min(se.created_at) from public.site_events se
      where se.visitor_id is not null and se.path <> '/_server'),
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

notify pgrst, 'reload schema';
