-- DM upload page (/upload/): buyers who paid in Instagram DMs send a photo, 3 clips and a few player details.
-- NOT APPLIED to production. Additive and low risk; apply before the /upload/ page goes live.
--
-- Reuses public.order_intake and the private order-uploads bucket exactly as the after-payment order form does.
-- The page collects no email or phone, so buyer_email must be allowed to be empty. The existing format check
-- (must look like an email) still applies whenever a value is given, so the order form is unchanged.
-- The page sends the player's name as buyer_name (the only other required contact column), so no extra data is collected.
--   source: where the row came from ('order_form' default, 'dm_upload' from /upload/).
alter table public.order_intake alter column buyer_email drop not null;
alter table public.order_intake add column if not exists source text not null default 'order_form';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_intake_source_chk') then
    alter table public.order_intake add constraint order_intake_source_chk check (source in ('order_form','dm_upload'));
  end if;
end $$;
grant insert (source) on public.order_intake to anon, authenticated;

-- Same ntfy push as the order form, but says it came from the DM upload page. Still no player or buyer details in the alert.
create or replace function public.notify_order_intake()
returns trigger language plpgsql security definer set search_path = '' as $$
declare topic text;
begin
  select value into topic from public.private_settings where key = 'ntfy_topic';
  if topic is null or topic = '' then return new; end if;
  perform net.http_post(
    url := 'https://ntfy.sh/',
    body := jsonb_build_object('topic', topic,
      'title', case when new.source = 'dm_upload' then 'New DM upload' else 'New order details' end,
      'message', case when new.source = 'dm_upload'
        then 'A DM buyer just sent their photo and clips. Open your owner dashboard.'
        else initcap(new.package) || ' order: details and clips were just sent. Open your owner dashboard.' end,
      'click', 'https://peachstaterecruits.com/admin.html#orders', 'tags', jsonb_build_array('baseball')),
    headers := '{"Content-Type":"application/json"}'::jsonb);
  return new;
exception when others then return new;  -- an alert problem never blocks the upload
end; $$;
revoke all on function public.notify_order_intake() from public, anon, authenticated;
