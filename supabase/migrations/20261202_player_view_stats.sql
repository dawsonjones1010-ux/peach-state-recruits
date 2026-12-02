-- Player login dashboard: weekly profile views, a 14-day chart and where views came from.
-- Aggregates only, for the signed-in player's own profile (players.owner_id = auth.uid()).
-- Same rules as profile_view_period_counts: bots, admins, excluded owner devices and the
-- player's own visits (his user id and any device he has used while signed in) are left out,
-- and each visitor counts once per day (ET).
create or replace function public.profile_source_bucket(p_source text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_source is null or p_source in ('', 'direct') then 'Direct or app'
    when p_source = 'coach-link' then 'Email Coach links'
    when p_source ~* '(^|\.)(instagram\.com|ig\.me)$' then 'Instagram'
    when p_source ~* '(^|\.)google\.' or p_source ~* 'googlequicksearchbox' then 'Google'
    when p_source ~* '(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$' then 'Facebook'
    when p_source ~* '(^|\.)(t\.co|x\.com|twitter\.com)$' then 'X'
    when p_source ~* '(^|\.)(tiktok\.com)$' then 'TikTok'
    when p_source ~* '(^|\.)(snapchat\.com)$' then 'Snapchat'
    when p_source ~* '(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|search\.brave\.com|ecosia\.org)$' then 'Other search'
    when p_source ~* '(^|\.)(peachstaterecruits\.com|dawsonjones1010-ux\.github\.io)$' then 'Peach State site'
    when p_source ~* '(mail|outlook|gmail)' then 'Email'
    else 'Other sites'
  end;
$$;

create or replace function public.get_my_profile_stats() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  rec public.players%rowtype;
  out jsonb;
begin
  if uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  select * into rec from public.players p where p.owner_id = uid order by p.created_at limit 1;
  if rec.id is null then
    return jsonb_build_object('has_profile', false);
  end if;
  with bounds as (
    select ((now() at time zone 'America/New_York')::date) as today,
           (((now() at time zone 'America/New_York')::date - 6) at time zone 'America/New_York') as this_start,
           (((now() at time zone 'America/New_York')::date - 13) at time zone 'America/New_York') as last_start
  ),
  own_vids as (
    select pv.visitor_id from public.profile_views pv where pv.visitor_id is not null and pv.user_id = uid
    union
    select se.visitor_id from public.site_events se where se.visitor_id is not null and se.user_id = uid
  ),
  qualified as (
    select pv.viewed_at, (pv.viewed_at at time zone 'America/New_York')::date as day_et,
           coalesce(pv.visitor_id::text, 'pv:' || pv.id::text) as vid,
           public.profile_source_bucket(pv.source) as bucket
    from public.profile_views pv
    where pv.slug = rec.slug
      and not pv.is_bot
      and (pv.user_id is null or not exists (select 1 from public.admins a where a.user_id = pv.user_id))
      and (pv.visitor_id is null or not exists (select 1 from public.excluded_visitors ev where ev.visitor_id = pv.visitor_id))
      and pv.user_id is distinct from uid
      and (pv.visitor_id is null or not exists (select 1 from own_vids o where o.visitor_id = pv.visitor_id))
  ),
  -- one row per visitor per day; the first source seen that day wins
  uniq as (
    select distinct on (day_et, vid) day_et, vid, viewed_at, bucket from qualified order by day_et, vid, viewed_at
  )
  select jsonb_build_object(
    'has_profile', true,
    'slug', rec.slug,
    'this_week', (select count(*) from uniq, bounds where uniq.viewed_at >= bounds.this_start),
    'last_week', (select count(*) from uniq, bounds where uniq.viewed_at >= bounds.last_start and uniq.viewed_at < bounds.this_start),
    'all_time', (select count(*) from uniq),
    'daily', (select jsonb_agg(jsonb_build_object('day', d.day, 'views', coalesce(x.n, 0)) order by d.day)
              from bounds, generate_series(bounds.today - 13, bounds.today, interval '1 day') g(dd)
              cross join lateral (select g.dd::date as day) d
              left join (select day_et, count(*) n from uniq group by 1) x on x.day_et = d.day),
    'sources_week', coalesce((select jsonb_agg(jsonb_build_object('source', bucket, 'views', n) order by n desc, bucket)
              from (select bucket, count(*) n from uniq, bounds where uniq.viewed_at >= bounds.this_start group by 1) s), '[]'::jsonb),
    'sources_last_week', coalesce((select jsonb_agg(jsonb_build_object('source', bucket, 'views', n) order by n desc, bucket)
              from (select bucket, count(*) n from uniq, bounds where uniq.viewed_at >= bounds.last_start and uniq.viewed_at < bounds.this_start group by 1) s), '[]'::jsonb),
    'counts_start', (select min(viewed_at) from public.profile_views),
    'unique_since', (select min(viewed_at) from public.profile_views where visitor_id is not null)
  ) into out;
  return out;
end;
$$;

revoke all on function public.get_my_profile_stats() from public, anon;
grant execute on function public.get_my_profile_stats() to authenticated;
revoke all on function public.profile_source_bucket(text) from public, anon;
grant execute on function public.profile_source_bucket(text) to authenticated;
