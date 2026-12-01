-- Buy-button follow-up. Before a visitor is sent to a Stripe payment link, the site asks for their Instagram handle.
-- One row per "Continue to checkout" tap. Additive only: a new table, no change to site_events, payments or Stripe.
--   * Anyone (anon or signed in) may INSERT; nobody can read it through the API except a signed-in user's OWN rows.
--   * user_id is set by the database from the caller's verified login (column default). Clients have no INSERT
--     privilege on user_id or is_bot, so neither can be supplied or forged.
--   * Nothing here messages anyone. The owner reads it through admin_buy_clickers() and follows up by hand.

create table if not exists public.buy_clicks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  visitor_id uuid,
  user_id uuid default auth.uid(),
  package text not null check (package in ('basic', 'pro', 'elite')),
  page text not null check (char_length(page) between 1 and 120 and page ~ '^/[A-Za-z0-9/_.-]*$'),
  ig_handle text not null check (
    char_length(ig_handle) between 1 and 30 and ig_handle ~ '^[a-z0-9._]+$'
    and ig_handle !~ '\.\.' and ig_handle !~ '\.$'),
  device text check (device in ('phone', 'tablet', 'desktop')),
  ua text check (ua is null or char_length(ua) <= 160),
  is_bot boolean not null default false
);
create index if not exists buy_clicks_created_idx on public.buy_clicks (created_at desc);
create index if not exists buy_clicks_user_idx on public.buy_clicks (user_id, created_at desc) where user_id is not null;

alter table public.buy_clicks enable row level security;

drop policy if exists buy_clicks_insert on public.buy_clicks;
create policy buy_clicks_insert on public.buy_clicks for insert to anon, authenticated with check (true);

-- A signed-in visitor may read back their own rows (used to prefill their last handle). Nobody else reads rows directly.
drop policy if exists buy_clicks_select_own on public.buy_clicks;
create policy buy_clicks_select_own on public.buy_clicks for select to authenticated using (user_id = auth.uid());

revoke all on public.buy_clicks from public, anon, authenticated;
grant insert (visitor_id, package, page, ig_handle, device, ua) on public.buy_clicks to anon, authenticated;
grant select (id, created_at, user_id, package, page, ig_handle) on public.buy_clicks to authenticated;

-- Flag automated traffic the same way site_events does (reuses ua_looks_like_bot).
create or replace function public.buy_clicks_bot_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ua is not null and public.ua_looks_like_bot(new.ua) then new.is_bot := true; end if;
  return new;
end $$;
revoke all on function public.buy_clicks_bot_guard() from public, anon, authenticated;
drop trigger if exists buy_clicks_bot_guard on public.buy_clicks;
create trigger buy_clicks_bot_guard before insert on public.buy_clicks for each row execute function public.buy_clicks_bot_guard();

-- Owner-only list for the admin page. Excludes the owner (admin accounts and registered owner browsers) and bots.
-- Two kinds of rows:
--   'handle'  : the visitor typed an Instagram handle and continued to Stripe (buy_clicks)
--   'opened'  : a SIGNED-IN visitor tapped a buy button (site_events package_click) but no handle followed within an hour
-- Signed-out buy-button taps with no handle stay anonymous and are only counted (opened_anonymous).
create or replace function public.admin_buy_clickers(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return (
    with since as (select now() - make_interval(days => d) as t),
    bc as (
      select b.* from public.buy_clicks b, since s
      where b.created_at >= s.t and not b.is_bot
        and (b.user_id is null or not exists (select 1 from public.admins a where a.user_id = b.user_id))
        and (b.visitor_id is null or not exists (select 1 from public.excluded_visitors x where x.visitor_id = b.visitor_id))
    ),
    pe as (
      select se.* from public.site_events se, since s
      where se.action = 'package_click' and se.created_at >= s.t and not se.is_bot
        and (se.user_id is null or not exists (select 1 from public.admins a where a.user_id = se.user_id))
        and (se.visitor_id is null or not exists (select 1 from public.excluded_visitors x where x.visitor_id = se.visitor_id))
    ),
    pe_open as (
      select pe.* from pe where pe.user_id is not null
        and not exists (select 1 from bc where bc.user_id = pe.user_id and bc.package = pe.detail
                        and bc.created_at between pe.created_at and pe.created_at + interval '1 hour')
    ),
    rows_all as (
      select bc.id::text as id, bc.created_at, 'handle'::text as kind, bc.package, bc.page, bc.ig_handle, bc.user_id, bc.visitor_id from bc
      union all
      select pe_open.id::text, pe_open.created_at, 'opened', pe_open.detail, pe_open.path, null, pe_open.user_id, pe_open.visitor_id from pe_open
    )
    select jsonb_build_object(
      'days', d,
      'opened', (select count(*) from pe),
      'opened_visitors', (select count(distinct coalesce(visitor_id::text, id::text)) from pe),
      'opened_anonymous', (select count(*) from pe where user_id is null),
      'with_handle', (select count(*) from bc),
      'signed_in', (select count(*) from rows_all where user_id is not null),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
          'id', r.id, 'created_at', r.created_at, 'kind', r.kind, 'package', r.package, 'page', r.page,
          'ig_handle', r.ig_handle, 'user_id', r.user_id,
          'username', (select n.username from public.usernames n where n.user_id = r.user_id limit 1),
          'email', (select u.email from auth.users u where u.id = r.user_id)
        ) order by r.created_at desc) from rows_all r), '[]'::jsonb)));
end $$;
revoke all on function public.admin_buy_clickers(integer) from public, anon;
grant execute on function public.admin_buy_clickers(integer) to authenticated;

notify pgrst, 'reload schema';

-- Same list as plain SQL for the Supabase SQL editor (runs as the project owner, so no is_admin() check):
--   select b.created_at at time zone 'America/New_York' as time_et, b.package, b.page, b.ig_handle as instagram,
--          n.username, u.email
--   from public.buy_clicks b
--   left join auth.users u on u.id = b.user_id
--   left join public.usernames n on n.user_id = b.user_id
--   where not b.is_bot
--     and (b.user_id is null or b.user_id not in (select user_id from public.admins))
--     and (b.visitor_id is null or b.visitor_id not in (select visitor_id from public.excluded_visitors))
--   order by b.created_at desc;
