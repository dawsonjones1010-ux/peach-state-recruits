-- Flag automated / AI / crawler traffic on site_events and leave it out of stats.
-- Past rows are kept. is_bot is set by this backfill, by a user-agent trigger,
-- and by a light cluster trigger for future sprays that get past the client skip.

alter table public.site_events
  add column if not exists is_bot boolean not null default false;

alter table public.site_events
  add column if not exists ua text;

alter table public.site_events
  drop constraint if exists site_events_ua_len;

alter table public.site_events
  add constraint site_events_ua_len check (ua is null or char_length(ua) <= 160);

grant insert (ua) on public.site_events to anon, authenticated;
revoke insert (is_bot) on public.site_events from anon, authenticated;
grant select (is_bot, ua) on public.site_events to authenticated;

create index if not exists site_events_is_bot_created_idx
  on public.site_events (created_at)
  where is_bot;

create or replace function public.ua_looks_like_bot(p_ua text)
returns boolean
language sql
immutable
as $$
  select p_ua is not null and p_ua ~* $re$headlesschrome|(^|[^a-z])headless([^a-z]|$)|playwright|puppeteer|phantomjs|lighthouse|slimerjs|selenium|webdriver|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-user|claude-searchbot|anthropic|perplexitybot|perplexity-user|google-extended|googlebot|google-inspectiontool|storebot-google|adsbot-google|apis-google|bingbot|bingpreview|ccbot|bytespider|amazonbot|applebot|facebookexternalhit|meta-externalagent|meta-externalfetcher|facebot|yandexbot|yandex\.com/bots|duckduckbot|diffbot|cohere-ai|youbot|semrushbot|ahrefsbot|dataforseobot|petalbot|dotbot|mj12bot|baiduspider|sogou|exabot|ia_archiver|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|pinterest|redditbot|(^|[^a-z])(bot|crawler|spider|scrapy)([^a-z]|$)$re$;
$$;

revoke all on function public.ua_looks_like_bot(text) from public, anon, authenticated;

create or replace function public.site_events_bot_ua_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.ua is not null and public.ua_looks_like_bot(new.ua) then
    new.is_bot := true;
  end if;
  -- Clients cannot set is_bot themselves (no INSERT privilege). Ignore any attempt.
  return new;
end;
$$;

drop trigger if exists site_events_bot_ua_guard on public.site_events;
create trigger site_events_bot_ua_guard
  before insert on public.site_events
  for each row execute function public.site_events_bot_ua_guard();

create or replace function public.site_events_flag_bot_clusters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.path = '/_server' or new.action is not null then
    return new;
  end if;
  if new.first_page and new.ref = 'google.com' and new.device in ('desktop', 'tablet') then
    if (select count(*) from public.site_events b
        where b.path <> '/_server' and b.action is null
          and b.first_page and b.ref = 'google.com' and b.device in ('desktop', 'tablet')
          and abs(extract(epoch from (b.created_at - new.created_at))) <= 30) >= 3 then
      update public.site_events
      set is_bot = true
      where path <> '/_server' and action is null
        and first_page and ref = 'google.com' and device in ('desktop', 'tablet')
        and abs(extract(epoch from (created_at - new.created_at))) <= 30
        and not is_bot;
    end if;
  end if;
  if (select count(*) from public.site_events b
      where b.path <> '/_server' and b.action is null
        and abs(extract(epoch from (b.created_at - new.created_at))) <= 2) >= 5
     and (select count(distinct b.path) from public.site_events b
      where b.path <> '/_server' and b.action is null
        and abs(extract(epoch from (b.created_at - new.created_at))) <= 2) >= 3 then
    update public.site_events
    set is_bot = true
    where path <> '/_server' and action is null
      and abs(extract(epoch from (created_at - new.created_at))) <= 2
      and not is_bot;
  end if;
  return new;
end;
$$;

drop trigger if exists site_events_flag_bot_clusters on public.site_events;
create trigger site_events_flag_bot_clusters
  after insert on public.site_events
  for each row execute function public.site_events_flag_bot_clusters();

-- Backfill: mark historical automated pageviews. Do not delete.
with pv as (
  select * from public.site_events
  where path <> '/_server' and action is null
),
google_cluster as (
  select a.id from pv a
  where a.first_page and a.ref = 'google.com' and a.device in ('desktop', 'tablet')
    and (select count(*) from pv b
         where b.id <> a.id and b.first_page and b.ref = 'google.com' and b.device in ('desktop', 'tablet')
           and abs(extract(epoch from (b.created_at - a.created_at))) <= 30) >= 2
),
parallel_spray as (
  select a.id from pv a
  where (select count(*) from pv b where abs(extract(epoch from (b.created_at - a.created_at))) <= 2) >= 5
    and (select count(distinct b.path) from pv b where abs(extract(epoch from (b.created_at - a.created_at))) <= 2) >= 3
),
same_path_stampede as (
  select a.id from pv a
  where a.first_page and a.ref is null
    and (select count(*) from pv b
         where b.first_page and b.ref is null and b.path = a.path
           and abs(extract(epoch from (b.created_at - a.created_at))) <= 1) >= 3
),
first_page_loop as (
  select a.id from pv a
  where a.first_page and a.ref is null
    and (select count(*) from pv b
         where b.first_page and b.ref is null and b.device is not distinct from a.device
           and abs(extract(epoch from (b.created_at - a.created_at))) <= 15) >= 5
    and (select count(distinct b.path) from pv b
         where b.first_page and b.ref is null and b.device is not distinct from a.device
           and abs(extract(epoch from (b.created_at - a.created_at))) <= 15) >= 5
),
legal_sweep as (
  select a.id from pv a
  where a.ref is null and a.user_id is null
    and exists (
      select 1 from pv b
      where b.ref is null
        and abs(extract(epoch from (b.created_at - a.created_at))) <= 20
        and b.path in ('/privacy.html', '/terms.html', '/baseball-player-features.html')
    )
    and (select count(distinct b.path) from pv b
         where b.ref is null and abs(extract(epoch from (b.created_at - a.created_at))) <= 20) >= 6
),
paired as (
  select a.id, a.created_at, a.path
  from pv a
  join pv b on a.path = b.path and a.id <> b.id and a.device is distinct from b.device
    and a.ref is null and b.ref is null and a.user_id is null and b.user_id is null
    and abs(extract(epoch from (a.created_at - b.created_at))) <= 90
),
viewport_sweep as (
  select p1.id from paired p1
  where (select count(distinct p2.path) from paired p2
         where abs(extract(epoch from (p2.created_at - p1.created_at))) <= 90) >= 3
),
publish_viewport as (
  select a.id from pv a
  join pv b on a.path = b.path and a.id <> b.id and a.device is distinct from b.device
    and a.first_page and b.first_page and a.ref is null and b.ref is null
    and abs(extract(epoch from (a.created_at - b.created_at))) <= 15
)
update public.site_events se
set is_bot = true
where se.is_bot is distinct from true
  and se.id in (
    select id from google_cluster
    union select id from parallel_spray
    union select id from same_path_stampede
    union select id from first_page_loop
    union select id from legal_sweep
    union select id from viewport_sweep
    union select id from publish_viewport
  );

create or replace function public.site_stats(p_days integer default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  with b as (
    select
      greatest(1, least(coalesce(p_days, 30), 365)) as days,
      date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' as today_start,
      now() - interval '7 days' as week_start
  ),
  burst as (
    select distinct a.visitor_id
    from public.site_events a
    join public.site_events x
      on a.visitor_id = x.visitor_id
     and x.path <> '/_server' and x.action is null and not x.is_bot
     and x.created_at >= a.created_at
     and x.created_at < a.created_at + interval '10 seconds'
    where a.visitor_id is not null
      and a.path <> '/_server' and a.action is null and not a.is_bot
    group by a.visitor_id, a.id
    having count(*) >= 5
  ),
  e as (
    select se.*
    from public.site_events se, b
    where se.created_at >= now() - make_interval(days => b.days)
      and se.path <> '/_server'
      and not se.is_bot
      and (se.user_id is null or not exists (select 1 from public.admins a where a.user_id = se.user_id))
      and (se.visitor_id is null or not exists (select 1 from public.excluded_visitors ev where ev.visitor_id = se.visitor_id))
      and (se.visitor_id is null or not exists (select 1 from burst bu where bu.visitor_id = se.visitor_id))
  ),
  ev as (
    select se.visitor_id, se.created_at
    from public.site_events se
    where se.visitor_id is not null
      and se.path <> '/_server'
      and not se.is_bot
      and (se.user_id is null or not exists (select 1 from public.admins a where a.user_id = se.user_id))
      and not exists (select 1 from public.excluded_visitors x where x.visitor_id = se.visitor_id)
      and not exists (select 1 from burst bu where bu.visitor_id = se.visitor_id)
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
        and not se.is_bot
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
