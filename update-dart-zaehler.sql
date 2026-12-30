-- Dartzaehler zaehlt fuer die Dart-Rangliste. Braucht update-dart-liste.sql. Kann gefahrlos mehrfach laufen, vorhandene Daten bleiben.
-- Eine Zeile je Person aus der Runde: Wer gewinnt, bekommt einen Sieg, alle anderen eine Niederlage. Gaeste ohne App stehen hier nicht.
create table if not exists deckel.dart_zaehler (
  id uuid not null,                           -- Kennung des Spiels, vergibt das Handy
  group_id uuid not null references deckel.groups on delete cascade,
  player uuid not null references deckel.players on delete cascade,
  won boolean not null,
  created_at timestamptz not null default now(),
  primary key (id, player)
);
create index if not exists dart_zaehler_group on deckel.dart_zaehler (group_id);
create index if not exists dart_zaehler_player on deckel.dart_zaehler (player);
alter table deckel.dart_zaehler enable row level security;

-- Ergebnis eines Spiels melden. p_winner ist null, wenn ein Gast gewonnen hat. Ohne p_losers wird das Ergebnis zurueckgenommen.
-- Dieselbe Kennung ersetzt das alte Ergebnis, damit "Letzte Eingabe zuruecknehmen" nichts doppelt zaehlt.
create or replace function public.deckel_dart_zaehler(p_token text, p_id uuid, p_winner uuid, p_losers uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); l uuid[]; w uuid;
begin
  if p_id is null or coalesce(cardinality(p_losers), 0) > 8 then raise exception 'bus_zug'; end if;
  perform pg_advisory_xact_lock(hashtextextended('dartz' || p_id::text, 0));
  if exists (select 1 from deckel.dart_zaehler where id = p_id and group_id <> m.group_id) then raise exception 'bus_zug'; end if;
  delete from deckel.dart_zaehler where id = p_id;
  if coalesce(cardinality(p_losers), 0) = 0 then return; end if;
  select id into w from deckel.players where id = p_winner and group_id = m.group_id;
  select array_agg(id) into l from deckel.players where id = any(p_losers) and group_id = m.group_id and id is distinct from w;
  -- Es muessen mindestens zwei aus der Runde mitgespielt haben
  if coalesce(cardinality(l), 0) + (w is not null)::int < 2 then return; end if;
  insert into deckel.dart_zaehler (id, group_id, player, won) select p_id, m.group_id, x, false from unnest(l) x;
  if w is not null then insert into deckel.dart_zaehler (id, group_id, player, won) values (p_id, m.group_id, w, true); end if;
end $$;

-- Wie in update-dart-liste.sql, dazu die Ergebnisse vom Dartzaehler
create or replace function public.deckel_dart_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('p', x.p, 's', x.s, 'n', x.n)) from (
    select y.p, count(*) filter (where y.w) s, count(*) filter (where not y.w) n from (
      select winner p, true w from deckel.dart_result where group_id = m.group_id
      union all select loser, false from deckel.dart_result where group_id = m.group_id
      union all select player, won from deckel.dart_zaehler where group_id = m.group_id) y group by y.p) x), '[]');
end $$;

revoke all on function public.deckel_dart_zaehler(text, uuid, uuid, uuid[]) from public;
revoke all on function public.deckel_dart_list(text) from public;
grant execute on function public.deckel_dart_zaehler(text, uuid, uuid, uuid[]) to anon, authenticated;
grant execute on function public.deckel_dart_list(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
