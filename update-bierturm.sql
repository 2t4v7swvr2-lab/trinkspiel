-- Spiel "Bierturm": hoechster Turm jeder Person. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Runde die Zahl der Kaesten und wie viele davon perfekt sassen.
create table if not exists deckel.bierturm (
  player_id uuid primary key references deckel.players on delete cascade,
  best integer not null check (best between 1 and 5000),
  genau integer not null default 0 check (genau between 0 and best),
  at timestamptz not null default now()       -- bei ganz gleichem Turm steht der aeltere oben
);
alter table deckel.bierturm enable row level security;

create or replace function deckel.bierturm_list(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.player_id, 'best', f.best, 'genau', f.genau) order by f.best desc, f.genau desc, f.at), '[]'::jsonb)
    from deckel.bierturm f join deckel.players p on p.id = f.player_id where p.group_id = p_group;
$$;

create or replace function public.deckel_bierturm(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.bierturm_list(m.group_id);
end $$;

-- Ein niedrigerer Turm aendert nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_bierturm_score(p_token text, p_best integer, p_genau integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_best is null or p_genau is null or p_best not between 1 and 5000 or p_genau not between 0 and p_best then raise exception 'score'; end if;
  insert into deckel.bierturm as f (player_id, best, genau) values (m.id, p_best, p_genau)
    on conflict (player_id) do update set best = excluded.best, genau = excluded.genau, at = now() where (f.best, f.genau) < (excluded.best, excluded.genau);
  return deckel.bierturm_list(m.group_id);
end $$;

revoke all on function deckel.bierturm_list(uuid) from public;
revoke all on function public.deckel_bierturm(text) from public;
revoke all on function public.deckel_bierturm_score(text, integer, integer) from public;
grant execute on function public.deckel_bierturm(text) to anon, authenticated;
grant execute on function public.deckel_bierturm_score(text, integer, integer) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
