-- Additive: allow four new click/open actions for the Find My Level upgrades. Nothing is removed or renamed.
--   home_fml_start : homepage "grad year + position" start tapped (detail = position-gradyear, e.g. ss-2028)
--   fml_list_click : a college or camp link in the result's "Colleges and camps for your level" section (detail = college, camp, colleges_all, camps_all)
--   fml_link_copy  : "Copy link" / "Send to myself" on the saved result link (detail = copy, share)
--   fml_link_open  : a saved result link was opened (detail = link). The link itself (#r=...) never leaves the browser.
-- Not applied yet: run when the branch is approved to go live.
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add',
  'saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved',
  'metric_proof_submitted','metric_removed','fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click',
  'fml_share_open','fml_share_done',
  'home_fml_start','fml_list_click','fml_link_copy','fml_link_open']::text[]));
