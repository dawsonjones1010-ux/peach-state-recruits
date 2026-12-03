-- Scout-page links (Perfect Game, PBR, Hudl, GameChanger) and evidence badges on metrics.
-- Families supply the URLs; we never fetch or scrape those sites.
-- Badges reuse the existing admin photo-verification (WB-26): unverified = Self-reported;
-- admin-approved proof is "Verified at event" or "Video verified" based on evidence_kind.

alter table public.player_metrics
  add column if not exists evidence_kind text
  check (evidence_kind is null or evidence_kind in ('event','video'));
-- evidence_kind is only meaningful once an admin has verified the metric
alter table public.player_metrics drop constraint if exists player_metrics_evidence_kind_verified;
alter table public.player_metrics
  add constraint player_metrics_evidence_kind_verified
  check (evidence_kind is null or status = 'verified');

drop function if exists public.admin_review_metric(uuid, text, text);
create or replace function public.admin_review_metric(p_id uuid, p_decision text, p_note text default null, p_evidence text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.player_metrics; note text := nullif(btrim(coalesce(p_note, '')), '');
  ev text := nullif(btrim(coalesce(p_evidence, '')), '');
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  if note is not null and length(note) > 300 then raise exception 'Keep the note under 300 characters.' using errcode = '22023'; end if;
  select * into m from public.player_metrics where id = p_id for update;
  if not found then raise exception 'Metric not found.' using errcode = 'P0002'; end if;
  if p_decision = 'approve' then
    if m.proof_path is null then raise exception 'There is no proof photo to verify this against.' using errcode = '22023'; end if;
    if ev is null or ev not in ('event','video') then
      raise exception 'Choose whether this was verified at an event or from video.' using errcode = '22023';
    end if;
    update public.player_metrics set status = 'verified', evidence_kind = ev, verified_by = auth.uid(), verified_at = now(), reviewed_at = now(), review_note = note, updated_at = now() where id = p_id returning * into m;
  elsif p_decision = 'reject' then
    update public.player_metrics set status = 'rejected', evidence_kind = null, verified_by = null, verified_at = null, reviewed_at = now(), review_note = note, updated_at = now() where id = p_id returning * into m;
  elsif p_decision = 'unverify' then
    update public.player_metrics set status = case when proof_path is null then 'unverified' else 'rejected' end, evidence_kind = null, verified_by = null, verified_at = null, reviewed_at = now(), review_note = note, updated_at = now() where id = p_id returning * into m;
  elsif p_decision = 'set_evidence' then
    if m.status is distinct from 'verified' then raise exception 'Only a verified metric can get an evidence badge.' using errcode = '22023'; end if;
    if ev is null or ev not in ('event','video') then raise exception 'Choose event or video.' using errcode = '22023'; end if;
    update public.player_metrics set evidence_kind = ev, updated_at = now() where id = p_id returning * into m;
  else raise exception 'Unknown decision.' using errcode = '22023'; end if;
  return jsonb_build_object('id', m.id, 'status', m.status, 'evidence_kind', m.evidence_kind);
end $$;
revoke all on function public.admin_review_metric(uuid, text, text, text) from public, anon;
grant execute on function public.admin_review_metric(uuid, text, text, text) to authenticated;
-- Keep the previous 3-arg signature working: it now requires evidence on approve, so admin UI must pass p_evidence.

create or replace function public.public_player_metrics(p_slug text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'label', m.label, 'value', m.value,
      'verified', m.status = 'verified',
      'badge', case
        when m.status = 'verified' and m.evidence_kind = 'event' then 'event'
        when m.status = 'verified' and m.evidence_kind = 'video' then 'video'
        when m.status = 'verified' then 'verified'
        else 'self'
      end
    ) order by coalesce(array_position(array['exit_velo','fb_velo','sixty','pop','if_velo','of_velo'], m.key), 99), m.created_at), '[]'::jsonb)
  from public.player_metrics m join public.players p on p.id = m.player_id where p.slug = p_slug and p.published is true;
$$;
create or replace function public.public_all_metrics() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'slug', p.slug, 'label', m.label, 'value', m.value,
      'verified', m.status = 'verified',
      'badge', case
        when m.status = 'verified' and m.evidence_kind = 'event' then 'event'
        when m.status = 'verified' and m.evidence_kind = 'video' then 'video'
        when m.status = 'verified' then 'verified'
        else 'self'
      end
    ) order by p.slug, coalesce(array_position(array['exit_velo','fb_velo','sixty','pop','if_velo','of_velo'], m.key), 99), m.created_at), '[]'::jsonb)
  from public.player_metrics m join public.players p on p.id = m.player_id where p.published is true;
$$;

create table if not exists public.player_scout_links (
  player_id uuid not null references public.players(id) on delete cascade,
  kind text not null check (kind in ('perfect_game','pbr','hudl','gamechanger')),
  url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (player_id, kind)
);

create or replace function public.player_scout_links_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare host text; allowed boolean := false;
begin
  new.url := btrim(new.url);
  if new.url !~* '^https://' then raise exception 'Use an https link to the player''s own page.' using errcode = '22023'; end if;
  if new.url ~* '@|javascript:|%00' then raise exception 'That link is not allowed.' using errcode = '22023'; end if;
  host := lower(regexp_replace(substring(new.url from '^https://([^/?:#]+)'), '^www\.', ''));
  if new.kind = 'perfect_game' then allowed := host = 'perfectgame.org' or host like '%.perfectgame.org';
  elsif new.kind = 'pbr' then allowed := host = 'prepbaseballreport.com' or host like '%.prepbaseballreport.com';
  elsif new.kind = 'hudl' then allowed := host = 'hudl.com' or host like '%.hudl.com';
  elsif new.kind = 'gamechanger' then
    allowed := host in ('gc.com','gamechanger.io') or host like '%.gc.com' or host like '%.gamechanger.io';
  end if;
  if not allowed then raise exception 'That address is not a Perfect Game, PBR, Hudl or GameChanger page.' using errcode = '22023'; end if;
  if char_length(new.url) > 300 then raise exception 'That link is too long.' using errcode = '22023'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists player_scout_links_guard on public.player_scout_links;
create trigger player_scout_links_guard before insert or update on public.player_scout_links
  for each row execute function public.player_scout_links_guard();

alter table public.player_scout_links enable row level security;
revoke all on public.player_scout_links from public, anon, authenticated;
grant select, insert, update, delete on public.player_scout_links to authenticated;
drop policy if exists player_scout_links_own on public.player_scout_links;
create policy player_scout_links_own on public.player_scout_links for all to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())));
drop policy if exists player_scout_links_admin on public.player_scout_links;
create policy player_scout_links_admin on public.player_scout_links for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.public_player_scout_links(p_slug text)
returns table(kind text, url text)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.kind, l.url
  from public.player_scout_links l
  join public.players p on p.id = l.player_id
  where p.slug = p_slug and p.published
  order by array_position(array['perfect_game','pbr','hudl','gamechanger'], l.kind);
$$;
revoke all on function public.public_player_scout_links(text) from public;
grant execute on function public.public_player_scout_links(text) to anon, authenticated;
