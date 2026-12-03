-- Block public reads of players.owner_id and players.owner_email.
-- Anon and signed-in clients can no longer SELECT (or filter on) those columns, including via select=*.
-- A player finds their own row through my_player(); admins load the login columns through admin_players().
-- Both are security definer and only return what the caller is allowed to see.

create or replace function public.my_player()
returns table (
  "id" uuid,
  "slug" text,
  "name" text,
  "sport" text,
  "position" text,
  "grad_year" integer,
  "school" text,
  "team" text,
  "location" text,
  "height" text,
  "weight" text,
  "measurables" jsonb,
  "stats" jsonb,
  "academics" jsonb,
  "links" jsonb,
  "report" text,
  "cover_url" text,
  "video_url" text,
  "video_poster" text,
  "post_url" text,
  "ig_media_id" text,
  "ig_account" text,
  "views" text,
  "views_as_of" text,
  "published" boolean,
  "show_on_home" boolean,
  "posted_at" timestamptz,
  "created_at" timestamptz,
  "updated_at" timestamptz,
  "sample" boolean,
  "sample_note" text,
  "headline" text,
  "player_instagram" text[],
  "coach_report" text,
  "featured_rank" smallint,
  "feature_date" date
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    p.id,
    p.slug,
    p.name,
    p.sport,
    p.position,
    p.grad_year,
    p.school,
    p.team,
    p.location,
    p.height,
    p.weight,
    p.measurables,
    p.stats,
    p.academics,
    p.links,
    p.report,
    p.cover_url,
    p.video_url,
    p.video_poster,
    p.post_url,
    p.ig_media_id,
    p.ig_account,
    p.views,
    p.views_as_of,
    p.published,
    p.show_on_home,
    p.posted_at,
    p.created_at,
    p.updated_at,
    p.sample,
    p.sample_note,
    p.headline,
    p.player_instagram,
    p.coach_report,
    p.featured_rank,
    p.feature_date
  from public.players p
  where p.owner_id = (select auth.uid())
     or (p.owner_email is not null and lower(p.owner_email) = lower((select auth.jwt() ->> 'email')))
  order by p.created_at
  limit 1;
$$;

create or replace function public.admin_players()
returns table (
  "id" uuid,
  "slug" text,
  "name" text,
  "sport" text,
  "position" text,
  "grad_year" integer,
  "school" text,
  "team" text,
  "location" text,
  "height" text,
  "weight" text,
  "measurables" jsonb,
  "stats" jsonb,
  "academics" jsonb,
  "links" jsonb,
  "report" text,
  "cover_url" text,
  "video_url" text,
  "video_poster" text,
  "post_url" text,
  "ig_media_id" text,
  "ig_account" text,
  "views" text,
  "views_as_of" text,
  "published" boolean,
  "show_on_home" boolean,
  "posted_at" timestamptz,
  "created_at" timestamptz,
  "updated_at" timestamptz,
  "sample" boolean,
  "sample_note" text,
  "headline" text,
  "player_instagram" text[],
  "coach_report" text,
  "featured_rank" smallint,
  "feature_date" date,
  "owner_id" uuid,
  "owner_email" text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    p.id,
    p.slug,
    p.name,
    p.sport,
    p.position,
    p.grad_year,
    p.school,
    p.team,
    p.location,
    p.height,
    p.weight,
    p.measurables,
    p.stats,
    p.academics,
    p.links,
    p.report,
    p.cover_url,
    p.video_url,
    p.video_poster,
    p.post_url,
    p.ig_media_id,
    p.ig_account,
    p.views,
    p.views_as_of,
    p.published,
    p.show_on_home,
    p.posted_at,
    p.created_at,
    p.updated_at,
    p.sample,
    p.sample_note,
    p.headline,
    p.player_instagram,
    p.coach_report,
    p.featured_rank,
    p.feature_date,
    p.owner_id,
    p.owner_email
  from public.players p
  where (select public.is_admin())
  order by p.posted_at desc nulls last, p.created_at desc;
$$;

revoke all on function public.my_player() from public, anon;
revoke all on function public.admin_players() from public, anon;
grant execute on function public.my_player() to authenticated;
grant execute on function public.admin_players() to authenticated;
