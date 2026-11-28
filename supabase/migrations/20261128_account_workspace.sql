-- Account workspace: Start Here college picks and Recruiting Roadmap worksheets saved to the
-- signed-in recruit's own row, so they follow the player across devices. Private to the owner (RLS).
alter table public.recruit_profiles add column if not exists workspace jsonb not null default '{}'::jsonb;
grant select (workspace), insert (workspace), update (workspace) on public.recruit_profiles to authenticated;

-- Set or clear one workspace key without overwriting the others.
create or replace function public.set_workspace(k text, v jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to save.'; end if;
  if k !~ '^[a-z_]{1,32}$' then raise exception 'Unsupported workspace key.'; end if;
  if v is not null and pg_column_size(v) > 100000 then raise exception 'Workspace entry is too large.'; end if;
  insert into public.recruit_profiles as rp (user_id, workspace)
  values (auth.uid(), case when v is null or v = 'null'::jsonb then '{}'::jsonb else jsonb_build_object(k, v) end)
  on conflict (user_id) do update
    set workspace = case when v is null or v = 'null'::jsonb then rp.workspace - k
                         else coalesce(rp.workspace, '{}'::jsonb) || jsonb_build_object(k, v) end;
end;
$$;
revoke all on function public.set_workspace(text, jsonb) from public, anon;
grant execute on function public.set_workspace(text, jsonb) to authenticated;
