-- Phone alert (ntfy.sh push) when someone submits the after-payment order form.
-- The ntfy topic lives in private_settings (not in this repo): insert ('ntfy_topic', '<secret topic>').
-- The alert says only the package; no player or buyer details leave the database.
create table if not exists public.private_settings (key text primary key, value text not null);
alter table public.private_settings enable row level security;
revoke all on public.private_settings from anon, authenticated;

create or replace function public.notify_order_intake()
returns trigger language plpgsql security definer set search_path = '' as $$
declare topic text;
begin
  select value into topic from public.private_settings where key = 'ntfy_topic';
  if topic is null or topic = '' then return new; end if;
  perform net.http_post(
    url := 'https://ntfy.sh/',
    body := jsonb_build_object('topic', topic, 'title', 'New order details',
      'message', initcap(new.package) || ' order: details and clips were just sent. Open your owner dashboard.',
      'click', 'https://peachstaterecruits.com/admin.html#orders', 'tags', jsonb_build_array('baseball')),
    headers := '{"Content-Type":"application/json"}'::jsonb);
  return new;
exception when others then return new;  -- an alert problem never blocks the order form
end; $$;
revoke all on function public.notify_order_intake() from public, anon, authenticated;
drop trigger if exists order_intake_notify on public.order_intake;
create trigger order_intake_notify after insert on public.order_intake for each row execute function public.notify_order_intake();
