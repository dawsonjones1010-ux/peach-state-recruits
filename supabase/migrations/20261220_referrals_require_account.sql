-- Referrals need a Peach State account (applied live 2026-12-20 as four migrations:
-- referrals_require_account, referrals_on_orders_and_checkout, referral_on_done_alert_isolated, referrals_owner_can_add).
-- A referral code is an account username, and only real ones count. The referrer's account is recorded on the
-- checkout start (buy_clicks), on the paid order (order_intake) and on the $5 referral row (referrals).

-- 1) Public yes/no check the site uses before it keeps a ?ref= code or sends one to checkout.
create or replace function public.referral_code_ok(p_code text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select case when p_code is null or char_length(p_code) > 40 then false
    else exists (select 1 from public.usernames u where u.username = lower(btrim(p_code, ' @'))) end;
$$;
revoke all on function public.referral_code_ok(text) from public;
grant execute on function public.referral_code_ok(text) to anon, authenticated;

-- 2) Every referral row is tied to the referrer's account, so the $5 payout goes to the right person.
alter table public.referrals add column if not exists referrer_user_id uuid references auth.users(id) on delete set null;
create index if not exists referrals_referrer_user_id_idx on public.referrals (referrer_user_id);
comment on column public.referrals.referrer_user_id is 'The referrer''s Peach State account (public.usernames.user_id at the time of the referral).';

create or replace function public.referrals_resolve_account()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  new.referrer_handle := lower(btrim(new.referrer_handle, ' @'));
  select u.user_id into new.referrer_user_id from public.usernames u where u.username = new.referrer_handle;
  if new.referrer_user_id is null then
    raise exception 'Referral code "%" is not a Peach State account username', new.referrer_handle
      using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke all on function public.referrals_resolve_account() from public, anon, authenticated;

drop trigger if exists referrals_resolve_account on public.referrals;
create trigger referrals_resolve_account
  before insert or update of referrer_handle on public.referrals
  for each row execute function public.referrals_resolve_account();

-- 3) order_intake: the code a buyer arrived with travels on the paid order, kept only if it is a real account.
alter table public.order_intake
  add column if not exists ref_username text,
  add column if not exists referrer_user_id uuid references auth.users(id) on delete set null;
do $$ begin
  alter table public.order_intake add constraint order_intake_ref_username_len check (ref_username is null or char_length(ref_username) <= 40);
exception when duplicate_object then null; end $$;
grant insert (ref_username) on public.order_intake to anon, authenticated;
comment on column public.order_intake.ref_username is 'Referral code (account username) the buyer arrived with; kept only if it is a real account.';
comment on column public.order_intake.referrer_user_id is 'Account of the referrer (set by the database from ref_username).';

create or replace function public.order_intake_resolve_ref()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  new.ref_username := nullif(lower(btrim(coalesce(new.ref_username, ''), ' @')), '');
  new.referrer_user_id := null;
  if new.ref_username is not null then
    select u.user_id into new.referrer_user_id from public.usernames u where u.username = new.ref_username;
    if new.referrer_user_id is null then new.ref_username := null; end if;
  end if;
  return new;
end; $$;
revoke all on function public.order_intake_resolve_ref() from public, anon, authenticated;
drop trigger if exists order_intake_resolve_ref on public.order_intake;
create trigger order_intake_resolve_ref before insert or update of ref_username on public.order_intake
  for each row execute function public.order_intake_resolve_ref();

-- 4) buy_clicks (checkout starts): a made-up code is dropped; a real one gets its account.
alter table public.buy_clicks add column if not exists ref_user_id uuid references auth.users(id) on delete set null;
create or replace function public.buy_clicks_resolve_ref()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  new.ref_user_id := null;
  new.ref_handle := nullif(lower(btrim(coalesce(new.ref_handle, ''), ' @')), '');
  if new.ref_handle is not null then
    select u.user_id into new.ref_user_id from public.usernames u where u.username = new.ref_handle;
    if new.ref_user_id is null then new.ref_handle := null; end if;
  end if;
  return new;
end; $$;
revoke all on function public.buy_clicks_resolve_ref() from public, anon, authenticated;
drop trigger if exists buy_clicks_resolve_ref on public.buy_clicks;
create trigger buy_clicks_resolve_ref before insert on public.buy_clicks
  for each row execute function public.buy_clicks_resolve_ref();

-- 5) referrals: one row per referred order, created when the owner marks the order done (feature delivered).
alter table public.referrals add column if not exists order_intake_id uuid references public.order_intake(id) on delete set null;
create unique index if not exists referrals_order_intake_id_key on public.referrals (order_intake_id) where order_intake_id is not null;

create or replace function public.order_intake_referral_on_done()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_buyer text; v_name text;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.referrer_user_id is not null then
    select u.username into v_name from public.usernames u where u.user_id = new.referrer_user_id;
    v_buyer := nullif(left(lower(btrim(coalesce(new.player_instagram, ''), ' @')), 40), '');
    if v_name is not null
       and not exists (select 1 from public.referrals r where r.order_intake_id = new.id)
       and not exists (select 1 from public.referrals r where r.referrer_user_id = new.referrer_user_id
                         and v_buyer is not null and r.buyer_handle = v_buyer and r.created_at > now() - interval '60 days') then
      begin
        insert into public.referrals (referrer_handle, referrer_user_id, buyer_handle, channel, order_intake_id, status, note)
        values (v_name, new.referrer_user_id, v_buyer, case when new.source = 'dm_upload' then 'dm' else 'site' end, new.id, 'approved',
                'Order marked done; feature delivered.');
      exception when others then
        return new; -- e.g. the buyer's handle is the referrer's own: no referral
      end;
      begin
        perform public.send_ntfy_alert('PSR referral: $5 to @' || v_name,
          'An order @' || v_name || ' referred is done. Pay them $5 by Venmo or Cash App when they DM you. It''s listed under Referrals on your owner dashboard.',
          'https://peachstaterecruits.com/admin.html#referrals', '["moneybag"]'::jsonb, 3);
      exception when others then null;
      end;
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.order_intake_referral_on_done() from public, anon, authenticated;
drop trigger if exists order_intake_referral_on_done on public.order_intake;
create trigger order_intake_referral_on_done after update of status on public.order_intake
  for each row execute function public.order_intake_referral_on_done();

-- 6) The owner sees, updates and adds referrals on the dashboard (Referrals panel). Row access is owner-only.
drop policy if exists referrals_owner on public.referrals;
create policy referrals_owner on public.referrals for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, update on public.referrals to authenticated;
grant insert (referrer_handle, buyer_handle, channel, status, note, paid_at) on public.referrals to authenticated;
