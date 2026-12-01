# Buy step: Instagram handle before Stripe (go-live checklist)

Branch `buyclick-followup`. Nothing here is live until the owner says yes.

## What changed
- `shared.js`: every link to a `buy.stripe.com` payment link (data-pkg buttons and the static buttons on
  `baseball-player-features.html`) opens a small step asking for an Instagram handle. Required, leading `@` stripped,
  validated (letters, numbers, `.`, `_`, max 30, no `..`, no trailing `.`). Then it opens the SAME payment link with
  `?client_reference_id=ig_<handle>` (a `.` is sent as `-` because Stripe drops other characters; the alert function reverses it).
- Saved in new table `public.buy_clicks` (migration `20261201_buy_clicks.sql`, already applied): insert-only for the browser,
  `user_id` set by the database from the login, owner reads it through `admin_buy_clickers()`.
- `site_events` `package_click` still fires when the button is tapped (now carries the account id when signed in; this already
  worked through the DB default, expired login tokens still count as signed out).
- `admin.html`: "Buy-button clickers" section (time ET, Instagram, package, username/email, page; CSV).
- `stripe-payment-alert` (NOT deployed): reads `client_reference_id` first, falls back to the `instagram` custom field.
- `privacy.html`: "Package checkout" paragraph.

## Go-live order (needs the owner's yes)
1. Deploy `stripe-payment-alert` (handles both sources, so safe on its own).
2. Merge `buyclick-followup` to main (Pages deploys). Site now asks for the handle.
3. Remove the required **Instagram** custom field from the three payment links, right after step 2.
   Dashboard: Payment Links -> the link -> Edit -> Custom fields -> remove "Instagram" (key `instagram`) -> Save. Do Basic, Pro, Elite.
   API equivalent per link id: `POST /v1/payment_links/{plink_id}` with `custom_fields=` (empty value clears them).
   Prices, line items and the links themselves do not change.
4. Test with a real payment (or test mode): the alert should read `@handle` from the reference.

If step 3 happens before step 2, or someone opens an old copy of the link (DMs, saved posts), they will not be asked for an
Instagram at Stripe and the alert will show no handle. The order-details form after payment still asks for the player's Instagram.
