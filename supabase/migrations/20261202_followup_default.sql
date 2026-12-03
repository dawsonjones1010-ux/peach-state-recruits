-- Default a follow-up date of 10 days after the first logged email to a school,
-- when the player doesn't pick one. Nothing is sent automatically.
create or replace function public.log_recruiting_email_sent(
  p_draft_id uuid, p_occurred_on date, p_follow_up_on date default null, p_coach_name text default null
) returns jsonb
language plpgsql security invoker set search_path = public, pg_temp as $$
declare d public.email_drafts; c public.communications; fu date; prior int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_occurred_on is null or p_occurred_on > current_date then raise exception 'Invalid sent date'; end if;
  if p_follow_up_on is not null and p_follow_up_on < p_occurred_on then raise exception 'Follow-up precedes sent date'; end if;
  select * into d from public.email_drafts where id = p_draft_id and user_id = auth.uid() for update;
  if not found or d.program_id is null then raise exception 'Draft not found or no school selected'; end if;
  fu := p_follow_up_on;
  if fu is null then
    select count(*) into prior from public.communications
      where user_id = auth.uid() and program_id = d.program_id and direction = 'sent';
    if prior = 0 then fu := p_occurred_on + 10; end if;
  end if;
  select * into c from public.communications where draft_id = d.id and direction = 'sent' and user_id = auth.uid() order by created_at limit 1;
  if not found then
    insert into public.communications(user_id, program_id, draft_id, direction, kind, channel, coach_name, subject, occurred_on, follow_up_on)
      values(auth.uid(), d.program_id, d.id, 'sent', d.kind, 'email', p_coach_name, d.subject, p_occurred_on, fu) returning * into c;
  end if;
  update public.email_drafts set status = 'sent' where id = d.id returning * into d;
  update public.saved_schools set stage = case when stage = 'researching' then 'contacted' else stage end,
    coach_name = coalesce(nullif(coach_name, ''), nullif(p_coach_name, ''))
    where user_id = auth.uid() and program_id = d.program_id;
  return jsonb_build_object('draft', to_jsonb(d), 'communication', to_jsonb(c));
end $$;
