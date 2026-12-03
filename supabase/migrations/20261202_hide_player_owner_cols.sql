-- NOTE: This column-level REVOKE is a no-op while table-level SELECT remains.
-- The follow-up 20261202_hide_player_owner_cols_fix.sql is what actually hides the columns.
-- Revoke public/authenticated reads (and writes) of players.owner_id and players.owner_email.
-- Clients find a player's own row with my_player() and admins use admin_players() (see 20261202_player_owner_rpcs.sql).
revoke select (owner_id, owner_email) on public.players from public, anon, authenticated;
revoke update (owner_id, owner_email) on public.players from public, anon, authenticated;
revoke insert (owner_id, owner_email) on public.players from public, anon, authenticated;
revoke references (owner_id, owner_email) on public.players from public, anon, authenticated;
