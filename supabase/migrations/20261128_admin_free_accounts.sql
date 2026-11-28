-- Owner dashboard: "Free accounts". One admin-only RPC that lists every account with the free tools it has used.
-- SECURITY DEFINER so it can read auth.users; it refuses anyone who is not in public.admins.
-- Executable by signed-in users only (anon and public revoked); non-admins get an error, never data.
create or replace function public.admin_free_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  rows_json jsonb;
  total int; n24 int; n7 int; n_admin int; n_featured int; n_free int;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Owner only.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(r order by (r->>'created_at') desc), '[]'::jsonb) into rows_json
  from (
    select jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'username', (select n.username from public.usernames n where n.user_id = u.id limit 1),
      'created_at', u.created_at,
      'last_sign_in_at', u.last_sign_in_at,
      'confirmed', u.email_confirmed_at is not null,
      'is_admin', exists (select 1 from public.admins a where a.user_id = u.id),
      'featured_slug', (select p.slug from public.players p where p.owner_id = u.id order by p.created_at limit 1),
      'featured_name', (select p.name from public.players p where p.owner_id = u.id order by p.created_at limit 1),
      'first_name', rp.first_name, 'last_name', rp.last_name, 'grad_year', rp.grad_year, 'position', rp.primary_position,
      'has_profile', rp.user_id is not null,
      'saved_schools', (select count(*) from public.saved_schools s where s.user_id = u.id),
      'saved_camps', (select count(*) from public.saved_camps c where c.user_id = u.id),
      'level_results', (select count(*) from public.level_results l where l.user_id = u.id),
      'email_drafts', (select count(*) from public.email_drafts d where d.user_id = u.id)
    ) as r
    from auth.users u
    left join public.recruit_profiles rp on rp.user_id = u.id
    order by u.created_at desc
    limit 5000
  ) q;

  select count(*),
         count(*) filter (where u.created_at >= now() - interval '24 hours'),
         count(*) filter (where u.created_at >= now() - interval '7 days'),
         count(*) filter (where exists (select 1 from public.admins a where a.user_id = u.id)),
         count(*) filter (where exists (select 1 from public.players p where p.owner_id = u.id)),
         count(*) filter (where not exists (select 1 from public.admins a where a.user_id = u.id)
                            and not exists (select 1 from public.players p where p.owner_id = u.id))
    into total, n24, n7, n_admin, n_featured, n_free
  from auth.users u;

  return jsonb_build_object(
    'total', total, 'new_24h', n24, 'new_7d', n7,
    'admins', n_admin, 'featured_logins', n_featured, 'free', n_free,
    'accounts', rows_json);
end $$;

revoke all on function public.admin_free_accounts() from public, anon;
grant execute on function public.admin_free_accounts() to authenticated;
