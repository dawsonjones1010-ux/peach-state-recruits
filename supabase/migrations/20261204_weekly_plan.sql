-- "This week" plan on My Recruiting.
-- 1) public.weekly_plan_progress: one row per item a signed-in person checks off in a given week.
--    Stores only the week (its Monday, Eastern time), an item key such as 'contact:<program id>',
--    'followup:<program id>' or 'video:update', and when it was checked. No player details, no minors' data.
--    Private to the owner: every policy is user_id = auth.uid(). The browser never needs a service-role key.
-- 2) widens the site_events action check with the three passive counts the card sends. (20261204_account_dm_click.sql already
--    carries these three names; this file runs after it, so it repeats account_dm_click to keep that action allowed.)
create table if not exists public.weekly_plan_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  item_key text not null check (char_length(item_key) between 1 and 80 and item_key ~ '^(contact|followup|video):[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now(),
  unique (user_id, week_start, item_key)
);
create index if not exists weekly_plan_progress_user_week on public.weekly_plan_progress(user_id, week_start);
alter table public.weekly_plan_progress enable row level security;
drop policy if exists weekly_plan_progress_own on public.weekly_plan_progress;
create policy weekly_plan_progress_own on public.weekly_plan_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.weekly_plan_progress from public, anon, authenticated;
grant select, insert, delete on public.weekly_plan_progress to authenticated;

alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add','saved_camp_remove',
  'email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved','metric_proof_submitted','metric_removed',
  'fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click','fml_share_open','fml_share_done','home_fml_start',
  'fml_list_click','fml_link_copy','fml_link_open','profile_fml_click','return_panel_click','return_banner_click','fml_start','fml_step',
  'signup_start','signup_success','pkg_section_view','fml_save_prompt','fml_save_click',
  'weekly_plan_view','weekly_plan_item_done','weekly_plan_item_click','account_dm_click'
]));
