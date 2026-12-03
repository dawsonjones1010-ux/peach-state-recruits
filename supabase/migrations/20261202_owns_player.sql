-- After owner_id was revoked from authenticated SELECT, RLS policies that
-- subquery public.players.owner_id failed with permission denied. This
-- security-definer helper lets a signed-in owner pass those checks
-- without exposing owner_id.
create or replace function public.owns_player(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.players p
    where p.id = p_id and p.owner_id = auth.uid()
  );
$$;
revoke all on function public.owns_player(uuid) from public, anon;
grant execute on function public.owns_player(uuid) to authenticated;

alter policy player_scout_links_own on public.player_scout_links
  using (public.owns_player(player_id))
  with check (public.owns_player(player_id));

alter policy player_metrics_owner_read on public.player_metrics
  using (public.owns_player(player_id));

alter policy player_schedule_own on public.player_schedule
  using (public.owns_player(player_id))
  with check (public.owns_player(player_id));

alter policy player_academics_own on public.player_academics
  using (public.owns_player(player_id))
  with check (public.owns_player(player_id));

alter policy "Players read their own package" on public.player_packages
  using (public.owns_player(player_id));

alter policy "Players add their own videos" on public.player_videos
  with check (public.owns_player(player_id));

alter policy "Players delete their own videos" on public.player_videos
  using (public.owns_player(player_id));

alter policy "Players edit their own videos" on public.player_videos
  using (public.owns_player(player_id))
  with check (public.owns_player(player_id));

alter policy "Players read their own videos" on public.player_videos
  using (public.owns_player(player_id));

alter policy coach_quotes_own_select on public.coach_quotes
  using (public.owns_player(player_id));

alter policy coach_quotes_own_delete on public.coach_quotes
  using (public.owns_player(player_id) and (status = any (array['pending_coach'::text, 'declined'::text, 'rejected'::text])));

-- Media library folder: players/<player-id>/...
create or replace function public.owns_player_media_folder(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, storage, pg_temp
as $$
  select exists (
    select 1 from public.players p
    where (storage.foldername(p_name))[1] = 'players'
      and p.id::text = (storage.foldername(p_name))[2]
      and p.owner_id = auth.uid()
  );
$$;
revoke all on function public.owns_player_media_folder(text) from public, anon;
grant execute on function public.owns_player_media_folder(text) to authenticated;

alter policy "Players delete their own files" on storage.objects
  using (bucket_id = 'media' and public.owns_player_media_folder(name));

alter policy "Players read their own files" on storage.objects
  using (bucket_id = 'media' and public.owns_player_media_folder(name));

alter policy "Players replace their own files" on storage.objects
  using (bucket_id = 'media' and public.owns_player_media_folder(name));

alter policy "Players upload to their own folder" on storage.objects
  with check (bucket_id = 'media' and public.owns_player_media_folder(name));
