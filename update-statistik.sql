-- Statistik im Profil: Getraenke je Tag und Stunde fuer eine Person der Runde und fuer einen selbst zum Vergleich.
-- Liest nur, aendert keine Daten und keine andere Funktion. Kann gefahrlos mehrfach laufen.
create or replace function public.deckel_stats(p_token text, p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('p', x.player_id, 'd', x.d, 'h', x.h, 'n', x.n, 's', x.s) order by x.d, x.h) from (
    select d.player_id, deckel.day_of(d.created_at) d, extract(hour from d.created_at at time zone 'Europe/Berlin')::int h, count(*) n, sum(d.points) s
    from deckel.drinks d where d.group_id = m.group_id and d.kind <> 'wasser' and d.player_id in (p_player, m.id) group by 1, 2, 3) x), '[]');
end $$;

revoke all on function public.deckel_stats(text, uuid) from public;
grant execute on function public.deckel_stats(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
