-- Referrals are logged from the order sheet after payment (order form or upload page, "Who referred you?"),
-- so they no longer depend on the Stripe webhook. Applied live 2026-12-21 as referrals_logged_from_order_sheet.
-- 1) A signed-in buyer can't name their own account.
create or replace function public.order_intake_resolve_ref()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  new.ref_username := nullif(lower(btrim(coalesce(new.ref_username, ''), ' @')), '');
  new.referrer_user_id := null;
  if new.ref_username is not null then
    select u.user_id into new.referrer_user_id from public.usernames u where u.username = new.ref_username;
    if new.referrer_user_id is null or new.referrer_user_id = auth.uid() then
      new.ref_username := null; new.referrer_user_id := null;
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.order_intake_resolve_ref() from public, anon, authenticated;

-- 2) As soon as the paid order's details arrive: a $5 referral, status 'pending' (waiting for delivery).
create or replace function public.order_intake_referral_logged()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_buyer text; v_name text;
begin
  if new.referrer_user_id is null then return new; end if;
  select u.username into v_name from public.usernames u where u.user_id = new.referrer_user_id;
  v_buyer := nullif(left(lower(btrim(coalesce(new.player_instagram, ''), ' @')), 40), '');
  if v_name is null
     or exists (select 1 from public.referrals r where r.order_intake_id = new.id)
     or exists (select 1 from public.referrals r where r.referrer_user_id = new.referrer_user_id
                  and v_buyer is not null and r.buyer_handle = v_buyer and r.status <> 'void'
                  and r.created_at > now() - interval '60 days') then
    return new;
  end if;
  begin
    insert into public.referrals (referrer_handle, referrer_user_id, buyer_handle, channel, order_intake_id, status, note)
    values (v_name, new.referrer_user_id, v_buyer, case when new.source = 'dm_upload' then 'dm' else 'site' end, new.id, 'pending',
            'Logged from the order sheet; payable once the feature is delivered.');
  exception when others then null; -- e.g. the buyer's handle is the referrer's own: no referral
  end;
  return new;
end; $$;
revoke all on function public.order_intake_referral_logged() from public, anon, authenticated;
drop trigger if exists order_intake_referral_logged on public.order_intake;
create trigger order_intake_referral_logged after insert on public.order_intake
  for each row execute function public.order_intake_referral_logged();

-- 3) Order marked done (feature delivered): the waiting referral becomes payable ('approved'), with an alert.
--    Orders from before this change get their referral created here, as before.
create or replace function public.order_intake_referral_on_done()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_buyer text; v_name text; v_ref bigint; v_status text; v_pay boolean := false;
begin
  if not (new.status = 'done' and old.status is distinct from 'done' and new.referrer_user_id is not null) then return new; end if;
  select u.username into v_name from public.usernames u where u.user_id = new.referrer_user_id;
  if v_name is null then return new; end if;
  select r.id, r.status into v_ref, v_status from public.referrals r where r.order_intake_id = new.id;
  if v_ref is not null then
    if v_status = 'pending' then
      update public.referrals set status = 'approved', note = 'Order marked done; feature delivered.' where id = v_ref;
      v_pay := true;
    end if;
  else
    v_buyer := nullif(left(lower(btrim(coalesce(new.player_instagram, ''), ' @')), 40), '');
    if not exists (select 1 from public.referrals r where r.referrer_user_id = new.referrer_user_id
                     and v_buyer is not null and r.buyer_handle = v_buyer and r.status <> 'void'
                     and r.created_at > now() - interval '60 days') then
      begin
        insert into public.referrals (referrer_handle, referrer_user_id, buyer_handle, channel, order_intake_id, status, note)
        values (v_name, new.referrer_user_id, v_buyer, case when new.source = 'dm_upload' then 'dm' else 'site' end, new.id, 'approved',
                'Order marked done; feature delivered.');
        v_pay := true;
      exception when others then return new;
      end;
    end if;
  end if;
  if v_pay then
    begin
      perform public.send_ntfy_alert('PSR referral: $5 to @' || v_name,
        'An order @' || v_name || ' referred is done. Pay them $5 by Venmo or Cash App within 7 days of their DM (a parent or guardian if they''re under 18). It''s under Referrals on your owner dashboard.',
        'https://peachstaterecruits.com/admin.html#referrals', '["moneybag"]'::jsonb, 3);
    exception when others then null;
    end;
  end if;
  return new;
exception when others then
  return new;
end; $$;
revoke all on function public.order_intake_referral_on_done() from public, anon, authenticated;
