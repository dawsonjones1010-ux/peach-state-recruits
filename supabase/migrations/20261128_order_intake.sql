-- After-payment order details: the buyer sends the player's info and clips. Anyone can submit
-- (checkout happens on Stripe first); only the owner can read. Clips go to a private bucket.
create table if not exists public.order_intake (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  package text not null check (package in ('basic','pro','elite','other')),
  buyer_name text not null check (char_length(buyer_name) between 1 and 120),
  buyer_email text not null check (buyer_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(buyer_email) <= 200),
  buyer_phone text check (char_length(buyer_phone) <= 40),
  player_name text not null check (char_length(player_name) between 1 and 120),
  grad_year int check (grad_year between 2024 and 2045),
  position text check (char_length(position) <= 60),
  school text check (char_length(school) <= 160),
  team text check (char_length(team) <= 160),
  location text check (char_length(location) <= 160),
  height text check (char_length(height) <= 20),
  weight text check (char_length(weight) <= 20),
  player_instagram text check (char_length(player_instagram) <= 60),
  stats text check (char_length(stats) <= 3000),
  clip_links text check (char_length(clip_links) <= 3000),
  notes text check (char_length(notes) <= 3000),
  files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 20),
  parent_ok boolean not null default false,
  status text not null default 'new' check (status in ('new','in_progress','done'))
);
alter table public.order_intake enable row level security;
revoke all on public.order_intake from anon, authenticated;
grant insert (package, buyer_name, buyer_email, buyer_phone, player_name, grad_year, position, school, team, location,
  height, weight, player_instagram, stats, clip_links, notes, files, parent_ok) on public.order_intake to anon, authenticated;
grant select, update, delete on public.order_intake to authenticated;
drop policy if exists order_intake_submit on public.order_intake;
create policy order_intake_submit on public.order_intake for insert to anon, authenticated with check (status = 'new');
drop policy if exists order_intake_owner on public.order_intake;
create policy order_intake_owner on public.order_intake for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-uploads', 'order-uploads', false, 52428800, array['video/mp4','video/quicktime','video/x-m4v','video/webm','image/jpeg','image/png','image/heic','image/heif','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists order_uploads_insert on storage.objects;
create policy order_uploads_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'order-uploads' and name like 'intake/%');
drop policy if exists order_uploads_owner on storage.objects;
create policy order_uploads_owner on storage.objects for select to authenticated
  using (bucket_id = 'order-uploads' and public.is_admin());
drop policy if exists order_uploads_owner_delete on storage.objects;
create policy order_uploads_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'order-uploads' and public.is_admin());
