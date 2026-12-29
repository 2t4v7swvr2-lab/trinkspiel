-- Fotos ohne Empfang: Die App merkt sich ein Foto und reicht es nach. Es zaehlt dann zu der Zeit, zu der es eingetragen wurde.
-- Kann gefahrlos mehrfach laufen. Vorhandene Eintraege bleiben, wie sie sind. Braucht update-kasten.sql.
alter table deckel.drinks add column if not exists angekommen timestamptz;      -- nur bei nachgereichten Fotos: wann sie wirklich ankamen

-- p_ago: vor wie vielen Sekunden eingetragen wurde (nicht die Uhrzeit, die Uhr des Handys kann falsch gehen). Hoechstens 7 Tage.
create or replace function public.deckel_drink_spaeter(p_token text, p_id uuid, p_kind text, p_label text, p_photo text, p_ago int)
returns int language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; pts int; x int;
  t timestamptz := now() - make_interval(secs => least(greatest(coalesce(p_ago, 0), 0), 604800));
begin
  select * into g from deckel.groups where id = m.group_id for update;
  -- Kam es beim ersten Versuch doch schon an, bleibt alles, wie es ist
  select points into pts from deckel.drinks where id = p_id and player_id = m.id;
  if found then return pts; end if;
  pts := public.deckel_drink(p_token, p_id, p_kind, p_label, p_photo);
  -- Doppelt zaehlt, was in der Happy Hour eingetragen wurde, nicht was in ihr ankommt
  x := case when g.happy->>'kind' = p_kind and t >= (g.happy->>'start')::timestamptz and t < (g.happy->>'ende')::timestamptz then 2 else 1 end;
  pts := (g.points ->> p_kind)::int * x;
  update deckel.drinks set created_at = t, angekommen = now(), mal = x, points = pts where id = p_id;
  return pts;
end $$;

revoke all on function public.deckel_drink_spaeter(text, uuid, text, text, text, int) from public;
grant execute on function public.deckel_drink_spaeter(text, uuid, text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
