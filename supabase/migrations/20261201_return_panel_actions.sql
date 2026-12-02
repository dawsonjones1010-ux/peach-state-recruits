-- Allow "Pick up where you left off" panel and homepage-banner clicks.
-- Apply this when the return panel goes live; inserts are rejected until then.
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add',
  'saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved',
  'metric_proof_submitted','metric_removed','fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click',
  'fml_share_open','fml_share_done','return_panel_click','return_banner_click']::text[]));
