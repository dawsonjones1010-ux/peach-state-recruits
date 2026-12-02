-- Optional "Additional information" on DM upload page (/upload/) and order_intake.
-- Nullable text, capped at 2000 characters. Anon/authenticated may insert it (same as other intake fields).
-- The New DM upload phone alert includes this text only when it is non-empty; otherwise the alert is unchanged.
alter table public.order_intake add column if not exists additional_info text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_intake_additional_info_chk') then
    alter table public.order_intake add constraint order_intake_additional_info_chk
      check (additional_info is null or char_length(additional_info) <= 2000);
  end if;
end $$;

grant insert (additional_info) on public.order_intake to anon, authenticated;

create or replace function public.notify_order_intake()
returns trigger language plpgsql security definer set search_path = '' as $$
declare topic text;
        info text;
        msg text;
begin
  select value into topic from public.private_settings where key = 'ntfy_topic';
  if topic is null or topic = '' then return new; end if;
  info := nullif(trim(both from coalesce(new.additional_info, '')), '');
  if new.source = 'dm_upload' then
    msg := 'A DM buyer just sent their photo and clips. Open your owner dashboard.';
    if info is not null then
      msg := msg || E'\n\nAdditional information: ' || left(info, 2000);
    end if;
  else
    msg := initcap(new.package) || ' order: details and clips were just sent. Open your owner dashboard.';
  end if;
  perform net.http_post(
    url := 'https://ntfy.sh/',
    body := jsonb_build_object('topic', topic,
      'title', case when new.source = 'dm_upload' then 'New DM upload' else 'New order details' end,
      'message', msg,
      'click', 'https://peachstaterecruits.com/admin.html#orders', 'tags', jsonb_build_array('baseball')),
    headers := '{"Content-Type":"application/json"}'::jsonb);
  return new;
exception when others then return new;  -- an alert problem never blocks the upload
end; $$;
revoke all on function public.notify_order_intake() from public, anon, authenticated;
