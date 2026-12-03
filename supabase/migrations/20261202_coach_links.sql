-- Email Coach: one tracked profile link per school. The player pastes it in the email he sends himself.
-- We only record that the link was opened (never who opened it). Players read only their own links.
create table if not exists public.coach_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[A-Za-z0-9]{10}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  program_id uuid references public.programs(id) on delete set null,
  school_name text not null check (char_length(btrim(school_name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index if not exists coach_links_user_idx on public.coach_links(user_id, created_at desc);
create unique index if not exists coach_links_user_school_uq on public.coach_links(user_id, lower(btrim(school_name)));

create table if not exists public.coach_link_opens (
  id bigint generated always as identity primary key,
  link_id uuid not null references public.coach_links(id) on delete cascade,
  opened_at timestamptz not null default now(),
  visitor_id uuid
);
create index if not exists coach_link_opens_link_idx on public.coach_link_opens(link_id, opened_at desc);

alter table public.coach_links enable row level security;
alter table public.coach_link_opens enable row level security;
revoke all on public.coach_links from public, anon, authenticated;
revoke all on public.coach_link_opens from public, anon, authenticated;
grant select on public.coach_links to authenticated;
drop policy if exists coach_links_own_read on public.coach_links;
create policy coach_links_own_read on public.coach_links for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists coach_links_admin_read on public.coach_links;
create policy coach_links_admin_read on public.coach_links for select to authenticated using ((select public.is_admin()));
-- coach_link_opens: no direct access for anyone but the service role; players read counts through my_coach_links().

-- Make (or reuse) the link for one school. Only a signed-in featured player with a profile can.
create or replace function public.create_coach_link(p_school text, p_program uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  pl record;
  nm text := btrim(coalesce(p_school, ''));
  tok text;
  row public.coach_links%rowtype;
  alphabet constant text := 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if uid is null then raise exception 'Sign in to make a tracked link.' using errcode = '42501'; end if;
  select id, slug into pl from public.players where owner_id = uid order by created_at limit 1;
  if pl.id is null then raise exception 'Tracked links are for featured players with a profile.' using errcode = '42501'; end if;
  if char_length(nm) < 1 or char_length(nm) > 120 then raise exception 'Enter the school name (120 characters or fewer).' using errcode = '23514'; end if;
  if p_program is not null and not exists (select 1 from public.programs where id = p_program) then p_program := null; end if;
  select * into row from public.coach_links where user_id = uid and lower(btrim(school_name)) = lower(nm);
  if row.id is null then
    if (select count(*) from public.coach_links where user_id = uid) >= 300 then
      raise exception 'You have 300 tracked links. Delete some you no longer use.' using errcode = '23514';
    end if;
    loop
      tok := '';
      for i in 1..10 loop tok := tok || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
      exit when not exists (select 1 from public.coach_links where token = tok);
    end loop;
    insert into public.coach_links(token, user_id, player_id, program_id, school_name)
      values (tok, uid, pl.id, p_program, nm) returning * into row;
  end if;
  return jsonb_build_object('id', row.id, 'token', row.token, 'slug', pl.slug, 'school_name', row.school_name);
end $$;

-- The signed-in player's links with open counts. Never returns visitor ids.
create or replace function public.my_coach_links()
returns table(id uuid, token text, slug text, school_name text, created_at timestamptz, opens integer, first_opened timestamptz, last_opened timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.id, l.token, p.slug, l.school_name, l.created_at,
         count(o.id)::int, min(o.opened_at), max(o.opened_at)
  from public.coach_links l
  join public.players p on p.id = l.player_id
  left join public.coach_link_opens o on o.link_id = l.id
  where l.user_id = auth.uid()
  group by l.id, p.slug
  order by l.created_at desc
  limit 300;
$$;

create or replace function public.delete_my_coach_link(p_id uuid)
returns void language sql volatile security definer set search_path = public, pg_temp as $$
  delete from public.coach_links where id = p_id and user_id = auth.uid();
$$;

-- Called by the profile page when it is opened with ?c=<token>. Returns nothing either way, so it can't be used
-- to test tokens. Skips: unknown tokens, bots/link-preview crawlers (they also don't run the page's script),
-- the player himself (signed in or on a device he has used signed in), Peach State staff and excluded devices,
-- repeat opens from the same device within 30 minutes, and more than 50 opens per link per day.
create or replace function public.record_coach_link_open(p_token text, p_visitor uuid default null, p_ua text default null)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  l public.coach_links%rowtype;
  uid uuid := auth.uid();
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9]{10}$' then return; end if;
  select * into l from public.coach_links where token = p_token;
  if l.id is null then return; end if;
  if p_ua is null or btrim(p_ua) = '' or public.ua_looks_like_bot(left(p_ua, 300)) then return; end if;
  if uid is not null and (uid = l.user_id or public.is_admin()) then return; end if;
  if p_visitor is not null then
    if exists (select 1 from public.excluded_visitors where visitor_id = p_visitor) then return; end if;
    if exists (select 1 from public.site_events where visitor_id = p_visitor and user_id is not null
               and (user_id = l.user_id or exists (select 1 from public.admins a where a.user_id = site_events.user_id))) then return; end if;
    if exists (select 1 from public.profile_views where visitor_id = p_visitor and user_id = l.user_id) then return; end if;
    if exists (select 1 from public.coach_link_opens where link_id = l.id and visitor_id = p_visitor and opened_at > now() - interval '30 minutes') then return; end if;
  end if;
  if (select count(*) from public.coach_link_opens where link_id = l.id and opened_at > now() - interval '1 day') >= 50 then return; end if;
  insert into public.coach_link_opens(link_id, visitor_id) values (l.id, p_visitor);
end $$;

revoke all on function public.create_coach_link(text, uuid) from public, anon;
revoke all on function public.my_coach_links() from public, anon;
revoke all on function public.delete_my_coach_link(uuid) from public, anon;
revoke all on function public.record_coach_link_open(text, uuid, text) from public;
grant execute on function public.create_coach_link(text, uuid) to authenticated;
grant execute on function public.my_coach_links() to authenticated;
grant execute on function public.delete_my_coach_link(uuid) to authenticated;
grant execute on function public.record_coach_link_open(text, uuid, text) to anon, authenticated;
