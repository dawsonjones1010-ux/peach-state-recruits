-- Dedupe table for the stripe-payment-alert edge function (one phone push per Stripe event).
-- Owner-only data, no policies: only the service role (the edge function) can touch it.
create table if not exists public.stripe_alert_events (
  event_id text primary key,
  created_at timestamptz not null default now()
);
alter table public.stripe_alert_events enable row level security;
revoke all on public.stripe_alert_events from anon, authenticated;
-- Webhook signing secret goes in private_settings ('stripe_webhook_secret') if not set as the STRIPE_WEBHOOK_SECRET function secret.

-- Fallback sender used by the edge function when ntfy.sh rate-limits the shared edge IPs (HTTP 429).
-- Sends through pg_net from the database, the same route as the order-form alert. Service role only.
create or replace function public.send_ntfy_alert(p_title text, p_message text, p_click text, p_tags jsonb default '[]'::jsonb, p_priority int default 3)
returns bigint language plpgsql security definer set search_path = '' as $$
declare topic text;
begin
  select value into topic from public.private_settings where key = 'ntfy_topic';
  if topic is null or topic = '' then return null; end if;
  return net.http_post(
    url := 'https://ntfy.sh/',
    body := jsonb_build_object('topic', topic, 'title', p_title, 'message', p_message, 'click', p_click, 'tags', p_tags, 'priority', p_priority),
    headers := '{"Content-Type":"application/json"}'::jsonb);
end; $$;
revoke all on function public.send_ntfy_alert(text, text, text, jsonb, int) from public, anon, authenticated;
grant execute on function public.send_ntfy_alert(text, text, text, jsonb, int) to service_role;
