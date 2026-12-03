-- Academics block: GPA, intended major, optional SAT/ACT. Edited by the signed-in player.
-- Public only after the player confirms "A parent or guardian approved sharing this" (parent_ok);
-- unchecking hides it again. Not readable by anon except through public_player_academics().
create table if not exists public.player_academics (
  player_id uuid primary key references public.players(id) on delete cascade,
  gpa numeric(3,2) check (gpa is null or (gpa >= 0 and gpa <= 5)),
  gpa_scale text check (gpa_scale is null or gpa_scale in ('4.0','5.0','weighted','unweighted')),
  intended_major text check (intended_major is null or (char_length(btrim(intended_major)) between 2 and 60
    and intended_major !~ '@' and intended_major !~* '(https?://|www\.)')),
  sat int check (sat is null or sat between 400 and 1600),
  act int check (act is null or act between 1 and 36),
  parent_ok boolean not null default false,
  parent_ok_at timestamptz,
  parent_ok_by uuid,
  updated_at timestamptz not null default now()
);

create or replace function public.player_academics_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.intended_major := nullif(btrim(regexp_replace(coalesce(new.intended_major,''), '\s+', ' ', 'g')), '');
  new.updated_at := now();
  if new.parent_ok and (tg_op = 'INSERT' or not coalesce(old.parent_ok, false)) then
    new.parent_ok_at := now(); new.parent_ok_by := auth.uid();
  elsif not new.parent_ok then
    new.parent_ok_at := null; new.parent_ok_by := null;
  else
    new.parent_ok_at := old.parent_ok_at; new.parent_ok_by := old.parent_ok_by;
  end if;
  return new;
end $$;
drop trigger if exists player_academics_guard on public.player_academics;
create trigger player_academics_guard before insert or update on public.player_academics
  for each row execute function public.player_academics_guard();

alter table public.player_academics enable row level security;
revoke all on public.player_academics from public, anon, authenticated;
grant select, delete on public.player_academics to authenticated;
grant insert (player_id, gpa, gpa_scale, intended_major, sat, act, parent_ok) on public.player_academics to authenticated;
grant update (gpa, gpa_scale, intended_major, sat, act, parent_ok) on public.player_academics to authenticated;
drop policy if exists player_academics_own on public.player_academics;
create policy player_academics_own on public.player_academics for all to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())));
drop policy if exists player_academics_admin on public.player_academics;
create policy player_academics_admin on public.player_academics for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.public_player_academics(p_slug text)
returns table(gpa numeric, gpa_scale text, intended_major text, sat int, act int)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.gpa, a.gpa_scale, a.intended_major, a.sat, a.act
  from public.player_academics a join public.players p on p.id = a.player_id
  where p.slug = p_slug and p.published and a.parent_ok
    and (a.gpa is not null or a.intended_major is not null or a.sat is not null or a.act is not null)
  limit 1;
$$;
revoke all on function public.public_player_academics(text) from public;
grant execute on function public.public_player_academics(text) to anon, authenticated;
grant update (player_id) on public.player_academics to authenticated;
