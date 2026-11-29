-- Follow-up: the metrics split applies to baseball profiles only (the site is baseball-only).
-- Two unpublished non-baseball rows had custom measurables entries moved by mistake; put them back.
create or replace function public.trg_split_metrics() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb; src text;
begin
  if new.measurables is null or jsonb_typeof(new.measurables) <> 'array' or lower(coalesce(new.sport, 'baseball')) <> 'baseball' then return new; end if;
  src := case when auth.uid() is null then 'publish' when public.is_admin() then 'admin' else 'player' end;
  for m in select x from jsonb_array_elements(new.measurables) x
           where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) not in ('height','weight','bats','throws','position')
  loop
    if btrim(coalesce(m->>'label', '')) <> '' and btrim(coalesce(m->>'value', '')) <> '' then
      perform public._metric_set(new.id, m->>'label', m->>'value', src);
    end if;
  end loop;
  new.measurables := coalesce((select jsonb_agg(x) from jsonb_array_elements(new.measurables) x
           where jsonb_typeof(x) = 'object' and lower(btrim(coalesce(x->>'label', ''))) in ('height','weight','bats','throws','position')), '[]'::jsonb);
  return new;
end $$;

alter table public.players disable trigger players_split_metrics;
update public.players set measurables = measurables || '[{"label":"Status","value":"Florida commit"}]'::jsonb where slug = 'armani-strong' and lower(sport) <> 'baseball';
update public.players set measurables = measurables || '[{"label":"Club","value":"MLS NEXT"}]'::jsonb where slug = 'luca-bocchini' and lower(sport) <> 'baseball';
alter table public.players enable trigger players_split_metrics;
delete from public.player_metrics m using public.players p where p.id = m.player_id and lower(p.sport) <> 'baseball';
