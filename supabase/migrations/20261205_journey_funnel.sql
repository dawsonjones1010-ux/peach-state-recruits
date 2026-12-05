-- Journey funnel: how many people completed the whole sequence
-- Find My Level result -> account -> saved school -> email draft -> came back on a later day -> paid membership.
-- One row per person, steps counted only when every earlier step is done (not separate totals).
-- A person is a browser (visitor_id) joined to an account wherever an event carries both ids.

alter table public.site_events drop constraint if exists site_events_action_check;
alter table public.site_events add constraint site_events_action_check check (action is null or action = any (array[
  'fml_result','fml_share','fml_offer_click','college_email_click','email_handoff','email_drafted','email_opened','package_click','camp_click',
  'account_created','sign_in','password_set','profile_saved','workspace_saved','saved_school_add','saved_school_remove','saved_camp_add',
  'saved_camp_remove','email_draft_saved','level_saved','player_profile_edit','video_added','video_removed','metric_saved','metric_proof_submitted',
  'metric_removed','fml_unlock_click','fml_getfeatured_dm','fml_getfeatured_order','home_route','mr_next_click','fml_share_open','fml_share_done',
  'home_fml_start','fml_list_click','fml_link_copy','fml_link_open','profile_fml_click','return_panel_click','return_banner_click','fml_start',
  'fml_step','signup_start','signup_success','pkg_section_view','fml_save_prompt','fml_save_click','weekly_plan_view','weekly_plan_item_done',
  'weekly_plan_item_click','account_dm_click','fml_journey_click','fml_retest_reminder']::text[]));

create or replace function public.admin_journey_funnel(p_days integer default 30)
returns jsonb language plpgsql stable security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare d int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return (
    with since as (select now() - make_interval(days => d) as t),
    ev as (
      select se.* from public.site_events se
      where not se.is_bot
        and (se.user_id is null or not exists (select 1 from public.admins a where a.user_id = se.user_id))
        and (se.visitor_id is null or not exists (select 1 from public.excluded_visitors x where x.visitor_id = se.visitor_id))
    ),
    -- first Find My Level result per browser in the window
    r as (
      select e.visitor_id, min(e.created_at) as t0 from ev e, since s
      where e.action = 'fml_result' and e.visitor_id is not null and e.created_at >= s.t group by e.visitor_id
    ),
    -- the account this browser used (first one seen with both ids)
    link as (
      select distinct on (e.visitor_id) e.visitor_id, e.user_id from ev e
      where e.visitor_id is not null and e.user_id is not null order by e.visitor_id, e.created_at
    ),
    p as (
      select r.visitor_id, r.t0, l.user_id from r left join link l using (visitor_id)
    ),
    s as (
      select p.*,
        (p.user_id is not null) as s_account,
        (p.user_id is not null and exists (select 1 from public.saved_schools x where x.user_id = p.user_id and x.created_at >= p.t0 - interval '10 minutes')) as s_saved,
        (p.user_id is not null and exists (select 1 from public.email_drafts x where x.user_id = p.user_id and x.created_at >= p.t0 - interval '10 minutes')) as s_draft,
        exists (select 1 from ev e where (e.visitor_id = p.visitor_id or (p.user_id is not null and e.user_id = p.user_id))
                 and (e.created_at at time zone 'America/New_York')::date > (p.t0 at time zone 'America/New_York')::date) as s_return
      from p
    )
    select jsonb_build_object(
      'days', d,
      'note', 'Each step counts people who also did every step before it. Paid membership is not launched yet.',
      'steps', jsonb_build_array(
        jsonb_build_object('key','result','label','Got a Find My Level result','n',(select count(*) from s)),
        jsonb_build_object('key','account','label','Made or used an account','n',(select count(*) from s where s_account)),
        jsonb_build_object('key','saved','label','Saved a school','n',(select count(*) from s where s_account and s_saved)),
        jsonb_build_object('key','draft','label','Prepared a coach email','n',(select count(*) from s where s_account and s_saved and s_draft)),
        jsonb_build_object('key','return','label','Came back on a later day','n',(select count(*) from s where s_account and s_saved and s_draft and s_return)),
        jsonb_build_object('key','paid','label','Paid membership','n',null)
      ),
      'any_order', jsonb_build_object(
        'account',(select count(*) from s where s_account),'saved',(select count(*) from s where s_saved),
        'draft',(select count(*) from s where s_draft),'return',(select count(*) from s where s_return)),
      'journey_clicks', coalesce((select jsonb_object_agg(detail, n) from (
        select e.detail, count(distinct e.visitor_id) n from ev e, since x where e.action = 'fml_journey_click' and e.created_at >= x.t group by e.detail) q), '{}'::jsonb)
    ));
end $function$;
revoke all on function public.admin_journey_funnel(integer) from public, anon;
grant execute on function public.admin_journey_funnel(integer) to authenticated;
