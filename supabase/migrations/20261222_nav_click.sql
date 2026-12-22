-- Dec 22: the site header on every page logs taps as site_events action 'nav_click', detail '<place>.<item>'
-- (place: bar, tools, menu; e.g. bar.players, tools.fml, menu.get_featured, bar.tools when the Free tools dropdown opens).
-- Same list as before plus 'nav_click'.
alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add','saved_camp_remove',
  'email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved','metric_proof_submitted','metric_removed',
  'fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click','fml_share_open','fml_share_done','home_fml_start',
  'fml_list_click','fml_link_copy','fml_link_open','profile_fml_click','return_panel_click','return_banner_click','fml_start','fml_step',
  'signup_start','signup_success','pkg_section_view','fml_save_prompt','fml_save_click','weekly_plan_view','weekly_plan_item_done',
  'weekly_plan_item_click','account_dm_click','fml_journey_click','fml_retest_reminder','evidence_view','evidence_me_set','evidence_email_click',
  'email_fact_added','getbar_click','bio_click','ref_land','ref_link_made','ref_link_copy','checkout_start','share_click','guide_click','nav_click'
]::text[]));
