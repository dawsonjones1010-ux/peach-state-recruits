-- "Where to see me play": a featured player's upcoming events. Event name, dates and city/state only:
-- no field, venue, address or game times (players are often minors). Edited by the signed-in player;
-- the public reads only upcoming events of published profiles through public_player_schedule().
create table if not exists public.player_schedule (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  event_name text not null check (char_length(btrim(event_name)) between 2 and 80),
  start_date date not null,
  end_date date,
  city text not null check (char_length(btrim(city)) between 2 and 50 and city !~ '[0-9]'),
  state text not null check (state ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or (end_date >= start_date and end_date <= start_date + 21)),
  -- no phone numbers, emails or links in the event name
  check (event_name !~ '[0-9]{3}[-. )]*[0-9]{3}[-. ]*[0-9]{4}' and event_name !~ '@' and event_name !~* '(https?://|www\.)')
);
create index if not exists player_schedule_player_idx on public.player_schedule(player_id, start_date);

create or replace function public.player_schedule_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare today date := (now() at time zone 'America/New_York')::date;
begin
  new.event_name := btrim(regexp_replace(new.event_name, '\s+', ' ', 'g'));
  new.city := btrim(regexp_replace(new.city, '\s+', ' ', 'g'));
  new.state := upper(btrim(new.state));
  new.updated_at := now();
  if not exists (select 1 from public.us_states where code = new.state) then
    raise exception 'Pick a state.' using errcode = '23514';
  end if;
  if new.start_date > today + 730 then raise exception 'Add events within the next two years.' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then
    if coalesce(new.end_date, new.start_date) < today then raise exception 'That event is already over.' using errcode = '23514'; end if;
    if (select count(*) from public.player_schedule where player_id = new.player_id
        and coalesce(end_date, start_date) >= today) >= 25 then
      raise exception 'You can list up to 25 upcoming events.' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists player_schedule_guard on public.player_schedule;
create trigger player_schedule_guard before insert or update on public.player_schedule
  for each row execute function public.player_schedule_guard();

alter table public.player_schedule enable row level security;
revoke all on public.player_schedule from public, anon, authenticated;
grant select, delete on public.player_schedule to authenticated;
grant insert (player_id, event_name, start_date, end_date, city, state) on public.player_schedule to authenticated;
grant update (event_name, start_date, end_date, city, state) on public.player_schedule to authenticated;
drop policy if exists player_schedule_own on public.player_schedule;
create policy player_schedule_own on public.player_schedule for all to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())));
drop policy if exists player_schedule_admin on public.player_schedule;
create policy player_schedule_admin on public.player_schedule for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Public: upcoming events only (past events hide themselves), for published profiles only.
create or replace function public.public_player_schedule(p_slug text)
returns table(event_name text, start_date date, end_date date, city text, state text)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.event_name, s.start_date, s.end_date, s.city, s.state
  from public.player_schedule s
  join public.players p on p.id = s.player_id
  where p.slug = p_slug and p.published
    and coalesce(s.end_date, s.start_date) >= (now() at time zone 'America/New_York')::date
  order by s.start_date, s.event_name
  limit 25;
$$;
revoke all on function public.public_player_schedule(text) from public;
grant execute on function public.public_player_schedule(text) to anon, authenticated;
