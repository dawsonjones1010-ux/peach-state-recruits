-- Instagram is the only public contact. Family/contact email and name are no longer collected or shown.
-- The columns stay (older code reads them) but are nulled/constant and locked for everyone.
update public.players set contact_email = null where contact_email is not null;
update public.players set contact_name = 'Peach State Recruits' where contact_name is distinct from 'Peach State Recruits';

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

  -- contact_email / contact_name are locked: Instagram is the only public contact.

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


-- Nobody (player or admin dashboard) can store a contact email on a public profile again.
create or replace function public.no_public_contact() returns trigger
language plpgsql set search_path = public as $$
begin
  new.contact_email := null;
  new.contact_name := 'Peach State Recruits';
  return new;
end $$;
drop trigger if exists players_no_contact on public.players;
create trigger players_no_contact before insert or update on public.players
  for each row execute function public.no_public_contact();
