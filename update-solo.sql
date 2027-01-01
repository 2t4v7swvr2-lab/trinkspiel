-- Solo-Spiele mit Bestenliste (zuerst "Barkeeper"): hoechster Score jeder Person je Spiel. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Partie den Score. Ein weiteres Solo-Spiel braucht nur einen Namen in der Liste unten.
create table if not exists deckel.solo (
  player_id uuid not null references deckel.players on delete cascade,
  game text not null,
  best bigint not null check (best between 1 and 9999999999),
  at timestamptz not null default now(),      -- wann der Bestwert gespielt wurde, bei Gleichstand steht der aeltere oben
  primary key (player_id, game)
);
alter table deckel.solo enable row level security;

create or replace function deckel.solo_game(p_game text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if p_game is null or p_game not in ('barkeeper', 'bierturm', 'heimweg', 'zapfen') then raise exception 'spiel'; end if;
  return p_game;
end $$;

create or replace function deckel.solo_list(p_group uuid, p_game text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.player_id, 'best', s.best) order by s.best desc, s.at), '[]'::jsonb)
    from deckel.solo s join deckel.players p on p.id = s.player_id where p.group_id = p_group and s.game = p_game;
$$;

create or replace function public.deckel_solo(p_token text, p_game text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.solo_list(m.group_id, deckel.solo_game(p_game));
end $$;

-- Ein schwaecherer Score aendert nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_solo_score(p_token text, p_game text, p_points bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g text := deckel.solo_game(p_game);
begin
  if p_points is null or p_points not between 1 and 9999999999 then raise exception 'score'; end if;
  insert into deckel.solo as s (player_id, game, best) values (m.id, g, p_points)
    on conflict (player_id, game) do update set best = excluded.best, at = now() where s.best < excluded.best;
  return deckel.solo_list(m.group_id, g);
end $$;

revoke all on table deckel.solo from public;
revoke all on function deckel.solo_game(text) from public;
revoke all on function deckel.solo_list(uuid, text) from public;
revoke all on function public.deckel_solo(text, text) from public;
revoke all on function public.deckel_solo_score(text, text, bigint) from public;
grant execute on function public.deckel_solo(text, text) to anon, authenticated;
grant execute on function public.deckel_solo_score(text, text, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
