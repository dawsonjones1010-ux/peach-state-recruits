-- Column-level REVOKE does not override a table-level GRANT SELECT in PostgreSQL.
-- The earlier 20261202_hide_player_owner_cols migration therefore left owner_id and
-- owner_email readable. Take SELECT away on the table, then grant it only on the
-- public profile columns. my_player() and admin_players() still read the owner
-- columns as security definer.
revoke select on public.players from public, anon, authenticated;

grant select (
  id, slug, name, sport, "position", grad_year, school, team, location,
  height, weight, measurables, stats, academics, links, report,
  cover_url, video_url, video_poster, post_url, ig_media_id, ig_account,
  views, views_as_of, contact_email, contact_name, published, show_on_home,
  posted_at, created_at, updated_at, sample, sample_note, headline,
  player_instagram, coach_report, featured_rank, feature_date
) on public.players to anon, authenticated;

-- Same for writes: a table-level INSERT/UPDATE grant would still allow those two
-- columns. Player login and the admin editor update public fields; owner_id and
-- owner_email are set only by the player-login service-role function.
revoke insert, update on public.players from public, anon, authenticated;
grant insert (
  id, slug, name, sport, "position", grad_year, school, team, location,
  height, weight, measurables, stats, academics, links, report,
  cover_url, video_url, video_poster, post_url, ig_media_id, ig_account,
  views, views_as_of, contact_email, contact_name, published, show_on_home,
  posted_at, created_at, updated_at, sample, sample_note, headline,
  player_instagram, coach_report, featured_rank, feature_date
) on public.players to authenticated;
grant update (
  id, slug, name, sport, "position", grad_year, school, team, location,
  height, weight, measurables, stats, academics, links, report,
  cover_url, video_url, video_poster, post_url, ig_media_id, ig_account,
  views, views_as_of, contact_email, contact_name, published, show_on_home,
  posted_at, created_at, updated_at, sample, sample_note, headline,
  player_instagram, coach_report, featured_rank, feature_date
) on public.players to authenticated;

-- Truncate is not protected by row security; anon/authenticated should not have it.
revoke truncate on public.players from public, anon, authenticated;
-- Also see 20261202_revoke_anon_player_delete.sql (DELETE is not covered by RLS the way people expect if granted; anon is revoked).
