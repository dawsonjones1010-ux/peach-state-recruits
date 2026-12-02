-- Combined, additive site_events action allowlist for the Find My Level upgrades, player page upgrades and the return panel.
-- Supersedes 20261201_fml_upgrade_actions.sql, 20261201_profile_fml_click_action.sql and 20261201_return_panel_actions.sql
-- (each only added to the same base list). Nothing is removed or renamed.
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add',
  'saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved',
  'metric_proof_submitted','metric_removed','fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click',
  'fml_share_open','fml_share_done',
  'home_fml_start','fml_list_click','fml_link_copy','fml_link_open',
  'profile_fml_click',
  'return_panel_click','return_banner_click']::text[]));
