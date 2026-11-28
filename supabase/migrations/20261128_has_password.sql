-- account.html: a signed-in user who has never set a password (opened a one-time login link and left) must set one
-- before reaching the profile editor. This reports only whether the caller's own account has a password.
create or replace function public.has_password()
returns boolean
language sql
stable
security definer
set search_path = auth, public, pg_temp
as $$
  select coalesce((select u.encrypted_password <> '' from auth.users u where u.id = auth.uid()), false);
$$;
revoke all on function public.has_password() from public, anon;
grant execute on function public.has_password() to authenticated;
