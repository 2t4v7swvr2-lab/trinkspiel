-- Silvester-Abzeichen: wer vom 31.12.2026, 18 Uhr, bis 1.1.2027, 6 Uhr, mindestens ein Foto eingetragen hat. Wasser zaehlt mit.
-- Kann gefahrlos mehrfach laufen, auch erst nach Silvester. Nichts wird geloescht oder geaendert, es kommt nur ein Zaehler dazu.
create or replace function public.deckel_milestones(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(p.id, coalesce(d.x, '{}') || coalesce(r.x, '{}')) from deckel.players p
    left join (select player_id, jsonb_build_object('bilder', count(*), 'drinks', count(*) filter (where kind <> 'wasser'),
        'silvester', count(*) filter (where created_at >= '2026-12-31 18:00+01' and created_at < '2027-01-01 06:00+01')) x
      from deckel.drinks where group_id = m.group_id group by player_id) d on d.player_id = p.id
    left join (select player_id, jsonb_build_object(
        'luegner', count(*) filter (where game = 'luegner' and win is not null), 'bus', count(*) filter (where game = 'bus' and win is not null),
        'pferde', count(*) filter (where game = 'pferde' and win is not null),
        'picolo', count(*) filter (where mark = 'spiel'), 'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
        'fahrer', count(*) filter (where mark = 'fahrer'), 'glueck', count(*) filter (where mark = 'glueck')) x
      from deckel.results where group_id = m.group_id group by player_id) r on r.player_id = p.id
    where p.group_id = m.group_id), '{}');
end $$;

revoke all on function public.deckel_milestones(text) from public;
grant execute on function public.deckel_milestones(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
