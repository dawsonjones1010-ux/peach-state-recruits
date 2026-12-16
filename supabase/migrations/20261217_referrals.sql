-- Referral program: a past buyer shares https://peachstaterecruits.com/?ref=<their Instagram handle>.
-- When someone they sent pays for a feature, the referrer earns $5. The buyer pays the normal price; nothing changes in Stripe.
-- The site carries the referrer in the same Stripe client_reference_id as the buyer (ig_<buyer>--ref-<referrer>);
-- the stripe-payment-alert function (service role) inserts a 'pending' row here. Nothing pays out automatically:
-- the owner approves a row once the feature is delivered, pays by Venmo or Cash App, then marks it paid.
-- Additive only: a new table, one new nullable column on buy_clicks, and ref_land added to the site_events action list.

create table if not exists public.referrals (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  referrer_handle text not null check (char_length(referrer_handle) between 1 and 30 and referrer_handle ~ '^[a-z0-9._]+$'),
  buyer_handle text check (buyer_handle is null or (char_length(buyer_handle) between 1 and 40)),
  channel text not null check (channel in ('site', 'dm')),
  stripe_session_id text unique,
  amount_cents int not null default 500 check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'void')),
  paid_at timestamptz,
  note text check (note is null or char_length(note) <= 300),
  constraint referrals_not_self check (buyer_handle is null or buyer_handle <> referrer_handle)
);
create index if not exists referrals_status_idx on public.referrals (status, referrer_handle);

-- RLS on with no policies: only the service role (edge function) and the owner functions below can touch it.
alter table public.referrals enable row level security;
revoke all on public.referrals from public, anon, authenticated;

-- Which referrer (if any) was on the device when a buy button was tapped. Same handle rules as ig_handle.
alter table public.buy_clicks add column if not exists ref_handle text check (
  ref_handle is null or (char_length(ref_handle) between 1 and 30 and ref_handle ~ '^[a-z0-9._]+$'
  and ref_handle !~ '\.\.' and ref_handle !~ '\.$'));
grant insert (visitor_id, package, page, ig_handle, ref_handle, device, ua) on public.buy_clicks to anon, authenticated;

-- ref_land: someone opened the site through a referral link (detail = the referrer handle). Keeps every existing action.
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add',
  'saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved','metric_proof_submitted',
  'metric_removed','fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click','fml_share_open','fml_share_done',
  'home_fml_start','fml_list_click','fml_link_copy','fml_link_open','profile_fml_click','return_panel_click','return_banner_click','fml_start',
  'fml_step','signup_start','signup_success','pkg_section_view','fml_save_prompt','fml_save_click','weekly_plan_view','weekly_plan_item_done',
  'weekly_plan_item_click','account_dm_click','fml_journey_click','fml_retest_reminder',
  'evidence_view','evidence_me_set','evidence_email_click','email_fact_added',
  'getbar_click','bio_click','ref_land']::text[]));

-- ---- Owner-only functions for the admin page ----
create or replace function public.admin_referrals()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'owed', coalesce((select jsonb_agg(o order by o.total_cents desc, o.referrer) from (
        select referrer_handle as referrer, count(*) as count, sum(amount_cents) as total_cents
        from public.referrals where status = 'approved' group by referrer_handle) o), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(r order by r.created_at desc) from (
        select id, created_at, referrer_handle, buyer_handle, channel, amount_cents, status, paid_at, note
        from public.referrals where status <> 'void' or created_at > now() - interval '90 days'
        order by created_at desc limit 300) r), '[]'::jsonb));
end $$;

-- Approve (feature delivered), void (refund or mistake), or set back to pending. Paid rows are changed only by mark-paid.
create or replace function public.admin_referral_set_status(p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  if p_status not in ('pending', 'approved', 'void') then raise exception 'Bad status.'; end if;
  update public.referrals set status = p_status where id = p_id and status <> 'paid';
end $$;

-- After paying a referrer by Venmo or Cash App: every approved row of theirs becomes paid.
create or replace function public.admin_referrals_mark_paid(p_referrer text)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  update public.referrals set status = 'paid', paid_at = now()
   where referrer_handle = lower(p_referrer) and status = 'approved';
  get diagnostics n = row_count;
  return n;
end $$;

-- DM sales (paid outside the site): the owner records "referred by @x" by hand.
create or replace function public.admin_referral_add_dm(p_referrer text, p_buyer text, p_note text default null)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare rid bigint;
  r text := lower(regexp_replace(trim(coalesce(p_referrer, '')), '^@+', ''));
  b text := nullif(lower(regexp_replace(trim(coalesce(p_buyer, '')), '^@+', '')), '');
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  if r = '' then raise exception 'Enter the referrer''s Instagram handle.'; end if;
  if b = r then raise exception 'A buyer can''t refer themselves.'; end if;
  insert into public.referrals (referrer_handle, buyer_handle, channel, note)
  values (r, b, 'dm', nullif(trim(coalesce(p_note, '')), '')) returning id into rid;
  return rid;
end $$;

revoke all on function public.admin_referrals() from public, anon;
revoke all on function public.admin_referral_set_status(bigint, text) from public, anon;
revoke all on function public.admin_referrals_mark_paid(text) from public, anon;
revoke all on function public.admin_referral_add_dm(text, text, text) from public, anon;
grant execute on function public.admin_referrals() to authenticated;
grant execute on function public.admin_referral_set_status(bigint, text) to authenticated;
grant execute on function public.admin_referrals_mark_paid(text) to authenticated;
grant execute on function public.admin_referral_add_dm(text, text, text) to authenticated;
