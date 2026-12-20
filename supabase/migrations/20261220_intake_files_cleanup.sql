-- When an order is marked done, delete its uploaded files (bucket order-uploads) through the intake-cleanup
-- edge function, which uses the Storage API so the space is really freed. A daily sweep catches any miss.
-- Applied 2026-12-20 as migration intake_files_cleanup_on_done. The key is generated in the database; it is
-- never stored in this repo.
alter table public.order_intake add column if not exists files_deleted_at timestamptz;
comment on column public.order_intake.files_deleted_at is 'When the uploaded files for this order were deleted from order-uploads (set by the intake-cleanup function once the order is done).';

insert into public.private_settings (key, value)
select 'intake_cleanup_key', encode(extensions.gen_random_bytes(32), 'hex')
where not exists (select 1 from public.private_settings where key = 'intake_cleanup_key');

create or replace function public.cleanup_done_intake_files(p_id uuid default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  k text;
begin
  select value into k from public.private_settings where key = 'intake_cleanup_key';
  if k is null or k = '' then return; end if;
  perform net.http_post(
    url := 'https://eqghenbqsbvifzkzkdwf.supabase.co/functions/v1/intake-cleanup',
    body := case when p_id is null then jsonb_build_object('sweep', true) else jsonb_build_object('id', p_id) end,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cleanup-key', k),
    timeout_milliseconds := 60000
  );
end;
$$;
revoke all on function public.cleanup_done_intake_files(uuid) from public, anon, authenticated;

create or replace function public.order_intake_done_cleanup()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.files_deleted_at is null then
    perform public.cleanup_done_intake_files(new.id);
  end if;
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.order_intake_done_cleanup() from public, anon, authenticated;

drop trigger if exists order_intake_done_cleanup on public.order_intake;
create trigger order_intake_done_cleanup
  after update of status on public.order_intake
  for each row execute function public.order_intake_done_cleanup();

-- Daily safety net at 09:17 UTC: any done order whose files are still there.
select cron.unschedule(jobid) from cron.job where jobname = 'intake-files-cleanup-sweep';
select cron.schedule('intake-files-cleanup-sweep', '17 9 * * *', $$select public.cleanup_done_intake_files(null)$$);
