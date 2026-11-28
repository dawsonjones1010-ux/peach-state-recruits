-- Player self-edit: a featured player can change every player-facing field on their own profile through
-- their login, EXCEPT the Peach State write-up and the fields we control. Enforced in the database.
--
--   Editable by the linked player: name, class (grad year), position, school, team, hometown (location), height,
--   weight, metrics (measurables incl. bats/throws, stats), academics, links, Instagram handle(s), cover photo,
--   family contact email/name, videos (capped by package).
--   LOCKED (player writes are ignored by the trigger): write-up (report), coach_report, headline, post_url, slug,
--   sport, package, owner/login link, published/home flags, feature date/rank, IG ids, views, sample flags.
--   Everything not on the editable list is locked by default, including any column added later.

-- ============ Package (controls the video cap; players can read theirs, never change it) ============
create table if not exists public.player_packages (
  player_id  uuid primary key references public.players(id) on delete cascade,
  package    text not null default 'basic' check (package in ('free','basic','pro','elite')),
  updated_at timestamptz not null default now()
);
alter table public.player_packages enable row level security;
drop policy if exists "Admins manage packages" on public.player_packages;
create policy "Admins manage packages" on public.player_packages
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Players read their own package" on public.player_packages;
create policy "Players read their own package" on public.player_packages
  for select using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = auth.uid()));
revoke all on public.player_packages from anon;
revoke insert, update, delete, truncate, references, trigger on public.player_packages from authenticated;
grant select on public.player_packages to authenticated;

-- Existing featured players: Basic ($25) unless the owner sets otherwise on the dashboard.
insert into public.player_packages (player_id, package)
select id, 'basic' from public.players on conflict (player_id) do nothing;

-- Video cap by package: Basic/Free 3, Pro 8, Elite unlimited (null).
create or replace function public.video_cap(pkg text) returns int
language sql immutable set search_path = public as $$
  select case lower(coalesce(pkg, 'basic')) when 'pro' then 8 when 'elite' then null else 3 end;
$$;

-- ============ Factual "Profile:" line of the coach summary follows the player's structured fields ============
create or replace function public.profile_line(gy int, pos text, loc text, school text, team text, height text, weight text)
returns text language plpgsql immutable set search_path = public as $$
declare
  s text; bit text := ''; mid text; meas text;
begin
  pos := coalesce(pos, ''); loc := coalesce(loc, '');
  if gy is not null and pos <> '' then
    bit := replace(replace(gy || ' ' || pos || ' from ' || loc || '.', '  ', ' '), ' from .', '.');
  elsif gy is not null then
    bit := gy || ' prospect' || case when loc <> '' then ' from ' || loc || '.' else '.' end;
  end if;
  mid := concat_ws('; ', nullif(school, ''), nullif(team, ''));
  meas := concat_ws(', ',
    case when lower(btrim(coalesce(height, ''))) in ('', 'not listed', 'n/a', 'na', 'tbd') then null else height end,
    case when lower(btrim(coalesce(weight, ''))) in ('', 'not listed', 'n/a', 'na', 'tbd') then null else weight end);
  s := case when bit <> '' then 'Profile: ' || bit else 'Profile:' end;
  if mid <> '' then s := rtrim(s, '.') || case when bit <> '' then '. ' else ' ' end || mid || '.'; end if;
  if meas <> '' then s := rtrim(s, '.') || '. ' || meas || '.'; end if;
  s := regexp_replace(s, '\s+', ' ', 'g');
  s := replace(s, '..', '.');
  return btrim(s);
end $$;

-- ============ players: allowlist guard (replaces the old denylist) ============
create or replace function public.guard_player_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r public.players;
  h text;
  e jsonb;
  auto text;
  mine text := 'https://eqghenbqsbvifzkzkdwf.supabase.co/storage/v1/object/public/media/players/' || old.id::text || '/';
  privileged boolean := public.is_admin() or auth.role() = 'service_role' or auth.uid() is null;
begin
  -- The factual "Profile:" line of the coach summary follows the structured fields (a player can never write the
  -- coach summary directly; only this derived first line changes).
  if coalesce(old.coach_report, '') like 'Profile:%'
     and (new.grad_year, new.position, new.school, new.team, new.location, new.height, new.weight)
         is distinct from (old.grad_year, old.position, old.school, old.team, old.location, old.height, old.weight) then
    auto := public.profile_line(new.grad_year, btrim(new.position), btrim(new.location), btrim(new.school), btrim(new.team), btrim(new.height), btrim(new.weight))
      || coalesce(substr(old.coach_report, nullif(strpos(old.coach_report, E'\n'), 0)), '');
  end if;

  new.updated_at := now();
  if privileged then
    if auto is not null and new.coach_report is not distinct from old.coach_report then new.coach_report := auto; end if;
    return new;
  end if;

  -- Player: start from the stored row and copy over ONLY the editable columns.
  r := old;
  r.updated_at := new.updated_at;
  r.coach_report := coalesce(auto, old.coach_report);

  r.name := btrim(coalesce(new.name, ''));
  if r.name = '' or length(r.name) > 80 then raise exception 'Enter your name (80 characters or fewer).' using errcode = '23514'; end if;
  r.position := nullif(btrim(coalesce(new.position, '')), '');
  r.school   := nullif(btrim(coalesce(new.school, '')), '');
  r.team     := nullif(btrim(coalesce(new.team, '')), '');
  r.location := nullif(btrim(coalesce(new.location, '')), '');
  r.height   := nullif(btrim(coalesce(new.height, '')), '');
  r.weight   := nullif(btrim(coalesce(new.weight, '')), '');
  if length(coalesce(r.position, '')) > 30 or length(coalesce(r.height, '')) > 20 or length(coalesce(r.weight, '')) > 20
     or length(coalesce(r.school, '')) > 100 or length(coalesce(r.team, '')) > 100 or length(coalesce(r.location, '')) > 100 then
    raise exception 'One of your profile fields is too long.' using errcode = '23514';
  end if;
  if new.grad_year is not null and (new.grad_year < 2024 or new.grad_year > 2040) then
    raise exception 'Enter a graduation year between 2024 and 2040.' using errcode = '23514';
  end if;
  r.grad_year := new.grad_year;

  -- metrics, stats, academics, links
  if jsonb_typeof(new.measurables) is distinct from 'array' or length(new.measurables::text) > 6000 then
    raise exception 'Metrics must be a list under 6,000 characters.' using errcode = '23514'; end if;
  r.measurables := new.measurables;
  if new.stats is not null and not (jsonb_typeof(new.stats) = 'object' and jsonb_typeof(new.stats->'columns') = 'array'
       and jsonb_typeof(new.stats->'rows') = 'array' and length(new.stats::text) <= 8000) then
    raise exception 'Stats are not in the expected format.' using errcode = '23514'; end if;
  r.stats := new.stats;
  if jsonb_typeof(new.academics) is distinct from 'array' or length(new.academics::text) > 4000 then
    raise exception 'Academics must be a list under 4,000 characters.' using errcode = '23514'; end if;
  r.academics := new.academics;
  if jsonb_typeof(new.links) is distinct from 'array' or length(new.links::text) > 4000 then
    raise exception 'Links must be a list under 4,000 characters.' using errcode = '23514'; end if;
  for e in select * from jsonb_array_elements(new.links) loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'url', '') !~* '^https?://[^[:space:]"<>]+$' then
      raise exception 'Links must start with http:// or https://.' using errcode = '23514'; end if;
  end loop;
  r.links := new.links;

  -- Instagram handle(s): letters, numbers, dots, underscores; at most 3
  if coalesce(array_length(new.player_instagram, 1), 0) > 3 then
    raise exception 'Add up to 3 Instagram handles.' using errcode = '23514'; end if;
  foreach h in array coalesce(new.player_instagram, '{}'::text[]) loop
    if h !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'Instagram handles use letters, numbers, dots and underscores only.' using errcode = '23514'; end if;
  end loop;
  r.player_instagram := coalesce(new.player_instagram, '{}'::text[]);

  -- family contact (existing fields)
  r.contact_email := nullif(btrim(coalesce(new.contact_email, '')), '');
  if r.contact_email is not null and (length(r.contact_email) > 120 or r.contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception 'Enter a valid contact email.' using errcode = '23514'; end if;
  r.contact_name := nullif(btrim(coalesce(new.contact_name, '')), '');
  if length(coalesce(r.contact_name, '')) > 80 then raise exception 'Contact name is too long.' using errcode = '23514'; end if;

  -- cover photo: unchanged, or a file the player uploaded to their own media folder
  if new.cover_url is distinct from old.cover_url and new.cover_url is not null and left(new.cover_url, length(mine)) <> mine then
    raise exception 'Upload your cover photo from the profile page.' using errcode = '42501'; end if;
  r.cover_url := new.cover_url;

  -- legacy single video: a player may only remove it (new clips go in player_videos, which enforces the package cap)
  if new.video_url is distinct from old.video_url and new.video_url is not null then
    raise exception 'Add videos from the Your videos section.' using errcode = '42501'; end if;
  r.video_url := new.video_url;
  if new.video_poster is distinct from old.video_poster and new.video_poster is not null then
    raise exception 'Add videos from the Your videos section.' using errcode = '42501'; end if;
  r.video_poster := new.video_poster;

  return r;
end $$;

drop trigger if exists players_guard on public.players;
create trigger players_guard before update on public.players
  for each row execute function public.guard_player_update();

-- ============ player_videos: package cap + sane links, enforced for players ============
create or replace function public.guard_player_video() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pkg text; cap int; have int; pid uuid;
begin
  if public.is_admin() or auth.role() = 'service_role' or auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    new.player_id := old.player_id; new.storage_path := old.storage_path; new.kind := old.kind; new.created_by := old.created_by;
  end if;
  if coalesce(new.url, '') !~* '^https?://[^[:space:]"<>]+$' or length(new.url) > 600 then
    raise exception 'Video links must start with http:// or https://.' using errcode = '23514'; end if;
  if length(coalesce(new.title, '')) > 120 then raise exception 'Video title is too long.' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then
    if new.kind not in ('youtube','vimeo','hudl','instagram','link','file') then
      raise exception 'Unsupported video type.' using errcode = '23514'; end if;
    if new.storage_path is not null and new.storage_path not like 'players/' || new.player_id::text || '/%' then
      raise exception 'Upload videos from the profile page.' using errcode = '42501'; end if;
    new.created_by := auth.uid();
    -- serialize concurrent adds for this player, then count
    select p.id, (p.video_url is not null)::int into pid, have from public.players p where p.id = new.player_id for update;
    select coalesce((select package from public.player_packages where player_id = new.player_id), 'basic') into pkg;
    cap := public.video_cap(pkg);
    have := coalesce(have, 0) + (select count(*) from public.player_videos where player_id = new.player_id);
    if cap is not null and have >= cap then
      raise exception 'Your % package allows up to % videos. Remove one to add another.', initcap(pkg), cap using errcode = '23514'; end if;
  end if;
  return new;
end $$;
drop trigger if exists player_videos_guard on public.player_videos;
create trigger player_videos_guard before insert or update on public.player_videos
  for each row execute function public.guard_player_video();

-- The owner dashboard writes packages as an authenticated admin; RLS (admins only) still blocks players.
grant insert, update, delete on public.player_packages to authenticated;
