-- Tempo: eine Anfrage statt acht. Kann gefahrlos mehrfach laufen, aendert keine Daten und keine der anderen Funktionen.
-- deckel_poll fragt auf einmal ab, was die App alle 5 Sekunden wissen will: Rangliste, die sechs Spiele und den Team-Abend.
-- p_v nennt den Stand, den das Handy schon hat, zum Beispiel {"bus": 12, "team": "<md5>"}. Zurueck kommt nur, was sich geaendert hat.
create or replace function public.deckel_poll(p_token text, p_since timestamptz default null, p_version bigint default 0, p_v jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; t jsonb := public.deckel_team(p_token); h text := md5(coalesce(t::text, ''));
begin
  select coalesce(jsonb_object_agg(x.k, x.v), '{}') into r from (values
    ('state', public.deckel_state(p_token, p_since, p_version)),
    ('bus',   public.deckel_bus(p_token, coalesce((p_v->>'bus')::bigint, -1))),
    ('liar',  public.deckel_liar(p_token, coalesce((p_v->>'liar')::bigint, -1))),
    ('cards', public.deckel_cards(p_token, coalesce((p_v->>'cards')::bigint, -1))),
    ('horse', public.deckel_horse(p_token, coalesce((p_v->>'horse')::bigint, -1))),
    ('dice',  public.deckel_dice(p_token, coalesce((p_v->>'dice')::bigint, -1))),
    ('pyra',  public.deckel_pyra(p_token, coalesce((p_v->>'pyra')::bigint, -1)))) x(k, v) where x.v is not null;
  -- Der Team-Abend hat keine eigene Nummer und kann auch leer sein, deshalb der Vergleich ueber die Pruefsumme
  if h is distinct from p_v->>'team' then r := r || jsonb_build_object('team', t, 'teamv', h); end if;
  return r;
end $$;

revoke all on function public.deckel_poll(text, timestamptz, bigint, jsonb) from public;
grant execute on function public.deckel_poll(text, timestamptz, bigint, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
