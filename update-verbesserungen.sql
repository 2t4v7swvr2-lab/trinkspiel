-- Aeltere Fotos nachladen, Getraenke der letzten Tage und Rekorde aller Solo-Spiele. Liest nur, aendert keine Daten und keine andere Funktion.
-- Kann gefahrlos mehrfach laufen.

-- Fotowand: Eintraege ab p_before rueckwaerts, im selben Format wie "feed" in deckel_state. Nur so weit zurueck, wie es die Fotos noch gibt (30 Tage).
create or replace function public.deckel_mehr(p_token text, p_before timestamptz, p_limit int default 200) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n int := least(greatest(coalesce(p_limit, 200), 1), 2000);
begin
  return (with x as (select * from deckel.drinks where group_id = m.group_id and created_at <= p_before and created_at > now() - interval '30 days' order by created_at desc limit n + 1),
    y as (select * from x order by created_at desc limit n)
    select jsonb_build_object('more', (select count(*) from x) > n, 'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id)) order by d.created_at desc) from y d), '[]')));
end $$;

-- Getraenke je Person und Tag (ein Tag geht bis 6 Uhr) fuer die letzten acht Tage
create or replace function public.deckel_tage(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(z.player_id, z.t) from (select y.player_id, jsonb_object_agg(y.d, y.n) t from (
      select player_id, deckel.day_of(created_at) d, count(*) n from deckel.drinks
      where group_id = m.group_id and kind <> 'wasser' and created_at > now() - interval '9 days' and deckel.day_of(created_at) > deckel.day_of(now()) - 8 group by 1, 2) y group by y.player_id) z), '{}');
end $$;

-- Bestwert jeder Person je Spiel, der beste zuerst, dazu die Siege beim Dart
create or replace function public.deckel_rekorde(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); f jsonb; z jsonb;
begin
  select jsonb_agg(jsonb_build_object('id', x.player_id, 'best', x.best) order by x.best desc, x.at) into f
    from deckel.flipper x join deckel.players p on p.id = x.player_id where p.group_id = m.group_id;
  z := deckel.zapfen_list(m.group_id);
  return jsonb_build_object('flipper', coalesce(f, '[]'), 'zapf', z, 'bierturm', deckel.bierturm_list(m.group_id),
    'barkeeper', deckel.solo_list(m.group_id, 'barkeeper'), 'heimweg', deckel.solo_list(m.group_id, 'heimweg'),
    'dart', coalesce((select jsonb_agg(jsonb_build_object('id', w.winner, 'best', w.n) order by w.n desc) from (
      select winner, count(*) n from deckel.dart_result where group_id = m.group_id and winner is not null group by winner) w), '[]'));
end $$;

revoke all on function public.deckel_mehr(text, timestamptz, int) from public;
revoke all on function public.deckel_tage(text) from public;
revoke all on function public.deckel_rekorde(text) from public;
grant execute on function public.deckel_mehr(text, timestamptz, int) to anon, authenticated;
grant execute on function public.deckel_tage(text) to anon, authenticated;
grant execute on function public.deckel_rekorde(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
