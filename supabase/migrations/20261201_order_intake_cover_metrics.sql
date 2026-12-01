-- Order form v2: a cover photo and structured metrics. Additive only: two new nullable/defaulted columns,
-- two more columns on the existing anon INSERT grant, and the bucket's image types (already allowed; kept explicit).
-- RLS is unchanged: anyone can insert (status must be 'new'), only the owner (is_admin) can read, update or delete.
--   cover_file : {path,name,size,type} of the one cover photo in the private order-uploads bucket (intake/<id>/cover-...)
--   metrics    : {"items":[{"key","label","value","unit","group"}...],"other":"free text"}; all optional.
-- The older stats text column is still written (a readable summary of the same metrics) so nothing downstream breaks.
alter table public.order_intake add column if not exists cover_file jsonb;
alter table public.order_intake add column if not exists metrics jsonb not null default '{}'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_intake_cover_file_chk') then
    alter table public.order_intake add constraint order_intake_cover_file_chk
      check (cover_file is null or (jsonb_typeof(cover_file) = 'object' and (cover_file->>'path') like 'intake/%' and pg_column_size(cover_file) <= 2000));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'order_intake_metrics_chk') then
    alter table public.order_intake add constraint order_intake_metrics_chk
      check (jsonb_typeof(metrics) = 'object' and pg_column_size(metrics) <= 12000
        and (not metrics ? 'items' or (jsonb_typeof(metrics->'items') = 'array' and jsonb_array_length(metrics->'items') <= 60)));
  end if;
end $$;

grant insert (cover_file, metrics) on public.order_intake to anon, authenticated;

update storage.buckets
set allowed_mime_types = array(select distinct unnest(coalesce(allowed_mime_types, '{}'::text[]) ||
  array['video/mp4','video/quicktime','video/x-m4v','video/webm','image/jpeg','image/png','image/heic','image/heif','image/webp']))
where id = 'order-uploads';
