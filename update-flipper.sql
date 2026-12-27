-- Spiel "Flipper": hoechster Score jeder Person. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Partie den Score.
create table if not exists deckel.flipper (
  player_id uuid primary key references deckel.players on delete cascade,
  best bigint not null check (best between 1 and 9999999999),
  at timestamptz not null default now()       -- wann der Bestwert gespielt wurde, bei Gleichstand steht der aeltere oben
);
alter table deckel.flipper enable row level security;

create or replace function deckel.flipper_list(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.player_id, 'best', f.best) order by f.best desc, f.at), '[]'::jsonb)
    from deckel.flipper f join deckel.players p on p.id = f.player_id where p.group_id = p_group;
$$;

create or replace function public.deckel_flipper(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.flipper_list(m.group_id);
end $$;

-- Ein schwaecherer Score aendert nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_flipper_score(p_token text, p_points bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_points is null or p_points not between 1 and 9999999999 then raise exception 'score'; end if;
  insert into deckel.flipper as f (player_id, best) values (m.id, p_points)
    on conflict (player_id) do update set best = excluded.best, at = now() where f.best < excluded.best;
  return deckel.flipper_list(m.group_id);
end $$;

revoke all on function deckel.flipper_list(uuid) from public;
revoke all on function public.deckel_flipper(text) from public;
revoke all on function public.deckel_flipper_score(text, bigint) from public;
grant execute on function public.deckel_flipper(text) to anon, authenticated;
grant execute on function public.deckel_flipper_score(text, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
