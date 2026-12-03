-- Include evidence_kind in the admin metric review queue (pairs with 20261202_metric_evidence.sql).
create or replace function public.admin_metric_queue() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Owner only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'player_name', p.name, 'slug', p.slug, 'label', m.label, 'value', m.value,
        'proof_path', m.proof_path, 'submitted_at', m.submitted_at) order by m.submitted_at) from public.player_metrics m join public.players p on p.id = m.player_id
        where m.status = 'pending'), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x order by (x->>'reviewed_at') desc) from (
        select jsonb_build_object('id', m.id, 'player_name', p.name, 'slug', p.slug, 'label', m.label, 'value', m.value, 'status', m.status,
          'evidence_kind', m.evidence_kind, 'review_note', m.review_note, 'reviewed_at', m.reviewed_at, 'proof_path', m.proof_path) x
        from public.player_metrics m join public.players p on p.id = m.player_id where m.reviewed_at is not null order by m.reviewed_at desc limit 25) q), '[]'::jsonb),
    'counts', jsonb_build_object(
        'pending', (select count(*) from public.player_metrics where status = 'pending'),
        'verified', (select count(*) from public.player_metrics where status = 'verified'),
        'unverified', (select count(*) from public.player_metrics where status in ('unverified','rejected'))));
end $$;
