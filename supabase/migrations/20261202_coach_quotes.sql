-- Confirmed coach quote on a featured player's profile.
-- The player requests it (coach name, role, team, email) and sends the private confirm link himself
-- (copy or a mailto draft). Nothing is emailed automatically. The coach writes a short quote at
-- /coach-quote.html?t=<token>. It is public only after an admin approves it in admin.html.
-- Public pages never receive the coach's email or any phone number.

create table if not exists public.coach_quotes (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  token text not null unique check (char_length(token) between 20 and 48 and token ~ '^[A-Za-z0-9_-]+$'),
  coach_name text not null check (char_length(btrim(coach_name)) between 2 and 80
    and coach_name !~ '[0-9]{3}[-. )]*[0-9]{3}[-. ]*[0-9]{4}' and coach_name !~ '@' and coach_name !~* '(https?://|www\.)'),
  coach_role text not null check (char_length(btrim(coach_role)) between 2 and 60
    and coach_role !~ '@' and coach_role !~* '(https?://|www\.)'),
  coach_team text not null check (char_length(btrim(coach_team)) between 2 and 80
    and coach_team !~ '@' and coach_team !~* '(https?://|www\.)'),
  coach_email text not null check (char_length(coach_email) between 5 and 120
    and coach_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  quote text check (quote is null or char_length(btrim(quote)) between 20 and 400),
  status text not null default 'pending_coach'
    check (status in ('pending_coach','pending_admin','approved','declined','rejected')),
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists coach_quotes_player_idx on public.coach_quotes(player_id, requested_at desc);

create or replace function public.coach_quotes_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.coach_name := btrim(regexp_replace(new.coach_name, '\s+', ' ', 'g'));
  new.coach_role := btrim(regexp_replace(new.coach_role, '\s+', ' ', 'g'));
  new.coach_team := btrim(regexp_replace(new.coach_team, '\s+', ' ', 'g'));
  new.coach_email := lower(btrim(new.coach_email));
  new.quote := nullif(btrim(regexp_replace(coalesce(new.quote, ''), '\s+', ' ', 'g')), '');
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists coach_quotes_guard on public.coach_quotes;
create trigger coach_quotes_guard before insert or update on public.coach_quotes
  for each row execute function public.coach_quotes_guard();

alter table public.coach_quotes enable row level security;
revoke all on public.coach_quotes from public, anon, authenticated;
-- Players may read and delete their own rows (email and token stay on this table, not in public RPCs).
grant select, delete on public.coach_quotes to authenticated;
drop policy if exists coach_quotes_own_select on public.coach_quotes;
create policy coach_quotes_own_select on public.coach_quotes for select to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid())));
drop policy if exists coach_quotes_own_delete on public.coach_quotes;
create policy coach_quotes_own_delete on public.coach_quotes for delete to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.owner_id = (select auth.uid()))
         and status in ('pending_coach','declined','rejected'));
drop policy if exists coach_quotes_admin on public.coach_quotes;
create policy coach_quotes_admin on public.coach_quotes for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- New token for a request
create or replace function public._new_quote_token() returns text
language sql volatile set search_path = public, pg_temp as $$
  select substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 32);
$$;

create or replace function public.request_coach_quote(p_name text, p_role text, p_team text, p_email text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := (select auth.uid());
  pl public.players;
  tok text;
  rec public.coach_quotes;
  n int;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  select * into pl from public.players where owner_id = uid order by created_at limit 1;
  if not found then raise exception 'No featured profile is linked to this login.' using errcode = '42501'; end if;
  select count(*) into n from public.coach_quotes
    where player_id = pl.id and status in ('pending_coach','pending_admin','approved');
  if n >= 8 then raise exception 'You can have up to 8 coach quote requests at a time.' using errcode = 'P0001'; end if;
  tok := public._new_quote_token();
  insert into public.coach_quotes (player_id, token, coach_name, coach_role, coach_team, coach_email)
    values (pl.id, tok, p_name, p_role, p_team, p_email)
    returning * into rec;
  return jsonb_build_object(
    'id', rec.id, 'token', rec.token, 'status', rec.status,
    'coach_name', rec.coach_name, 'coach_role', rec.coach_role, 'coach_team', rec.coach_team,
    'coach_email', rec.coach_email
  );
end $$;

create or replace function public.my_coach_quotes()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'token', q.token, 'status', q.status,
      'coach_name', q.coach_name, 'coach_role', q.coach_role, 'coach_team', q.coach_team,
      'coach_email', q.coach_email, 'quote', q.quote,
      'requested_at', q.requested_at, 'confirmed_at', q.confirmed_at, 'reviewed_at', q.reviewed_at
    ) order by q.requested_at desc)
    from public.coach_quotes q
    join public.players p on p.id = q.player_id
    where p.owner_id = uid
  ), '[]'::jsonb);
end $$;

-- Coach-facing preview: public scouting info only, never the coach email.
create or replace function public.coach_quote_preview(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare rec public.coach_quotes; pl public.players;
begin
  if p_token is null or char_length(p_token) < 20 then return null; end if;
  select * into rec from public.coach_quotes where token = p_token;
  if not found then return null; end if;
  select * into pl from public.players where id = rec.player_id;
  return jsonb_build_object(
    'status', rec.status,
    'coach_name', rec.coach_name, 'coach_role', rec.coach_role, 'coach_team', rec.coach_team,
    'quote', rec.quote,
    'player_name', pl.name, 'grad_year', pl.grad_year, 'school', pl.school, 'position', pl.position
  );
end $$;

create or replace function public.confirm_coach_quote(p_token text, p_quote text, p_action text, p_ua text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare rec public.coach_quotes; q text;
begin
  if p_token is null or char_length(p_token) < 20 then raise exception 'That link is not valid.' using errcode = '22023'; end if;
  if p_ua is not null and public.ua_looks_like_bot(p_ua) then raise exception 'That link is not valid.' using errcode = '22023'; end if;
  select * into rec from public.coach_quotes where token = p_token for update;
  if not found then raise exception 'That link is not valid.' using errcode = 'P0002'; end if;
  if rec.status in ('approved','rejected') then
    raise exception 'This quote has already been reviewed.' using errcode = 'P0001';
  end if;
  if rec.status = 'declined' then
    raise exception 'This request was already declined.' using errcode = 'P0001';
  end if;
  if p_action = 'decline' then
    update public.coach_quotes set status = 'declined', confirmed_at = now(), quote = null
      where id = rec.id returning * into rec;
    return jsonb_build_object('status', rec.status);
  end if;
  if p_action is distinct from 'confirm' then raise exception 'Unknown action.' using errcode = '22023'; end if;
  q := nullif(btrim(regexp_replace(coalesce(p_quote, ''), '\s+', ' ', 'g')), '');
  if q is null or char_length(q) < 20 or char_length(q) > 400 then
    raise exception 'Write a short quote, between 20 and 400 characters.' using errcode = '22023';
  end if;
  if q ~ '[0-9]{3}[-. )]*[0-9]{3}[-. ]*[0-9]{4}' or q ~* '(https?://|www\.)' then
    raise exception 'Leave phone numbers and website links out of the quote.' using errcode = '22023';
  end if;
  update public.coach_quotes set status = 'pending_admin', quote = q, confirmed_at = now()
    where id = rec.id returning * into rec;
  return jsonb_build_object('status', rec.status);
end $$;

create or replace function public.public_player_quotes(p_slug text)
returns table(coach_name text, coach_role text, coach_team text, quote text)
language sql stable security definer set search_path = public, pg_temp as $$
  select q.coach_name, q.coach_role, q.coach_team, q.quote
  from public.coach_quotes q
  join public.players p on p.id = q.player_id
  where p.slug = p_slug and p.published and q.status = 'approved' and q.quote is not null
  order by q.confirmed_at desc, q.requested_at desc
  limit 8;
$$;

create or replace function public.admin_coach_quotes()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'player_name', p.name, 'slug', p.slug,
        'coach_name', q.coach_name, 'coach_role', q.coach_role, 'coach_team', q.coach_team,
        'coach_email', q.coach_email, 'quote', q.quote, 'confirmed_at', q.confirmed_at
      ) order by q.confirmed_at)
      from public.coach_quotes q join public.players p on p.id = q.player_id
      where q.status = 'pending_admin'
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'player_name', p.name, 'slug', p.slug, 'status', q.status,
        'coach_name', q.coach_name, 'coach_role', q.coach_role, 'coach_team', q.coach_team,
        'quote', q.quote, 'reviewed_at', q.reviewed_at, 'review_note', q.review_note
      ) order by q.reviewed_at desc)
      from public.coach_quotes q join public.players p on p.id = q.player_id
      where q.status in ('approved','rejected','declined') and q.reviewed_at is not null
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.admin_review_coach_quote(p_id uuid, p_decision text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare rec public.coach_quotes; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  if note is not null and length(note) > 300 then raise exception 'Keep the note under 300 characters.' using errcode = '22023'; end if;
  select * into rec from public.coach_quotes where id = p_id for update;
  if not found then raise exception 'Quote not found.' using errcode = 'P0002'; end if;
  if p_decision = 'approve' then
    if rec.status is distinct from 'pending_admin' or rec.quote is null then
      raise exception 'Only a confirmed quote can be published.' using errcode = '22023';
    end if;
    update public.coach_quotes set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid(), review_note = note
      where id = rec.id returning * into rec;
  elsif p_decision = 'reject' then
    update public.coach_quotes set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(), review_note = note
      where id = rec.id returning * into rec;
  else raise exception 'Unknown decision.' using errcode = '22023'; end if;
  return jsonb_build_object('id', rec.id, 'status', rec.status);
end $$;

revoke all on function public.request_coach_quote(text, text, text, text) from public, anon;
revoke all on function public.my_coach_quotes() from public, anon;
revoke all on function public.admin_coach_quotes() from public, anon;
revoke all on function public.admin_review_coach_quote(uuid, text, text) from public, anon;
grant execute on function public.request_coach_quote(text, text, text, text) to authenticated;
grant execute on function public.my_coach_quotes() to authenticated;
grant execute on function public.admin_coach_quotes() to authenticated;
grant execute on function public.admin_review_coach_quote(uuid, text, text) to authenticated;

revoke all on function public.coach_quote_preview(text) from public;
revoke all on function public.confirm_coach_quote(text, text, text, text) from public;
grant execute on function public.coach_quote_preview(text) to anon, authenticated;
grant execute on function public.confirm_coach_quote(text, text, text, text) to anon, authenticated;

revoke all on function public.public_player_quotes(text) from public;
grant execute on function public.public_player_quotes(text) to anon, authenticated;
