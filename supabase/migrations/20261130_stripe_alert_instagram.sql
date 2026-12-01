-- Buyer's Instagram handle from the Payment Link's required 'instagram' custom field (normalized: no '@', lowercase).
-- Stored on the alert/dedupe row by the stripe-payment-alert edge function. Owner-only (RLS on, no policies).
alter table public.stripe_alert_events add column if not exists instagram text;
