-- Team-Abend: zwei bis sechs ausgeloste Teams fuer einen Abend. Kann gefahrlos mehrfach laufen.
-- Gezaehlt wird aus den vorhandenen Getraenken und Spielsiegen, an denen aendert sich nichts. Braucht update-siege.sql und update-groesse.sql.
create table if not exists deckel.teams (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references deckel.groups on delete cascade,
  host uuid references deckel.players on delete set null,
  draw int not null default 1,                -- wievielte Auslosung, damit jedes Handy jede einmal zeigt
  started_at timestamptz not null default now(),
  until timestamptz not null,                 -- 6 Uhr morgens
  ended_at timestamptz                        -- vorher von Hand beendet
);
create index if not exists teams_group on deckel.teams (group_id, started_at desc);
create table if not exists deckel.team_players (
  team_id uuid not null references deckel.teams on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  side int not null check (side between 0 and 5),
  since timestamptz not null default now(),   -- Nachzuegler zaehlen ab hier
  primary key (team_id, player_id)
);
create index if not exists team_players_player on deckel.team_players (player_id);
-- seit v76 gehen bis zu sechs Teams
alter table deckel.teams add column if not exists teams int not null default 2 check (teams between 2 and 6);
alter table deckel.team_players drop constraint if exists team_players_side_check;
alter table deckel.team_players add constraint team_players_side_check check (side between 0 and 5);
alter table deckel.teams enable row level security;
alter table deckel.team_players enable row level security;

-- Der laufende oder zuletzt beendete Team-Abend, sonst null. Ein Spielsieg zaehlt "win" Punkte.
create or replace function deckel.team_view(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'draw', t.draw, 'host', t.host, 'win', 3, 'teams', t.teams, 'start', t.started_at,
    'end', case when t.stop <= now() then t.stop end,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'side', p.side,
        'pts', (select coalesce(sum(d.points), 0) from deckel.drinks d where d.player_id = p.player_id and d.created_at >= p.since and d.created_at <= t.stop),
        'wins', (select count(*) from deckel.results r where r.player_id = p.player_id and r.win and r.at >= p.since and r.at <= t.stop))
      order by p.since, md5(p.player_id::text || t.draw)) from deckel.team_players p where p.team_id = t.id), '[]'))
  from (select x.*, least(x.ended_at, x.until) stop from deckel.teams x where x.group_id = p_group order by x.started_at desc limit 1) t
  where t.stop > now() - interval '12 hours';
$$;

create or replace function public.deckel_team(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.team_view(m.group_id);
end $$;

-- los: auslosen, dazu: Nachzuegler (beides darf jeder); neu: noch mal mischen, aus: beenden (nur wer gestartet hat und Tom)
create or replace function public.deckel_team_do(p_token text, p_do text, p_arg text, p_teams int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t deckel.teams; who uuid[]; flip int := floor(random() * 60); x uuid; a int;
begin
  perform 1 from deckel.groups where id = m.group_id for update;       -- zwei Handys gleichzeitig: eins wartet
  select * into t from deckel.teams where group_id = m.group_id and ended_at is null and until > now() order by started_at desc limit 1;
  if p_do in ('los', 'dazu') then
    select coalesce(array_agg(p.id order by random()), '{}') into who from deckel.players p
      where p.group_id = m.group_id and p.id::text = any (string_to_array(coalesce(p_arg, ''), ','));
  end if;
  if p_do = 'los' then
    if t.id is not null then raise exception 'team_laeuft'; end if;
    if p_teams is null or p_teams not between 2 and 6 or cardinality(who) < p_teams then raise exception 'team_wenige'; end if;
    insert into deckel.teams (group_id, host, teams, until)
      values (m.group_id, m.id, p_teams, ((deckel.day_of(now()) + 1)::timestamp + interval '6 hours') at time zone 'Europe/Berlin') returning * into t;
    insert into deckel.team_players (team_id, player_id, side) select t.id, u.id, (u.n + flip) % p_teams from unnest(who) with ordinality u (id, n);
    return deckel.team_view(m.group_id);
  end if;
  if t.id is null then raise exception 'team_aus'; end if;
  if p_do = 'dazu' then
    foreach x in array who loop
      continue when exists (select 1 from deckel.team_players where team_id = t.id and player_id = x);
      select z.side into a from generate_series(0, t.teams - 1) z (side) order by      -- das kleinste Team, bei Gleichstand entscheidet das Los
        (select count(*) from deckel.team_players p where p.team_id = t.id and p.side = z.side), random() limit 1;
      insert into deckel.team_players (team_id, player_id, side) values (t.id, x, a);
    end loop;
    return deckel.team_view(m.group_id);
  end if;
  if not m.is_admin and t.host is distinct from m.id then raise exception 'team_recht'; end if;
  if p_do = 'neu' then
    if exists (select 1 from jsonb_array_elements(deckel.team_view(m.group_id) -> 'players') p where (p ->> 'pts')::bigint > 0 or (p ->> 'wins')::int > 0) then raise exception 'team_punkte'; end if;
    update deckel.team_players p set side = (o.n + flip) % t.teams, since = now()
      from (select player_id, row_number() over (order by random()) n from deckel.team_players where team_id = t.id) o where p.team_id = t.id and p.player_id = o.player_id;
    update deckel.teams set draw = draw + 1 where id = t.id;
  elsif p_do = 'aus' then
    update deckel.teams set ended_at = now() where id = t.id;
  end if;
  return deckel.team_view(m.group_id);
end $$;

-- Aufruf ohne Teamzahl: zwei Teams (so ruft auch die App bis v75 an)
create or replace function public.deckel_team_do(p_token text, p_do text, p_arg text default null) returns jsonb
language sql security definer set search_path = '' as $$ select public.deckel_team_do(p_token, p_do, p_arg, 2) $$;

revoke all on function deckel.team_view(uuid) from public;
revoke all on function public.deckel_team(text) from public;
revoke all on function public.deckel_team_do(text, text, text, int) from public;
revoke all on function public.deckel_team_do(text, text, text) from public;
grant execute on function public.deckel_team(text) to anon, authenticated;
grant execute on function public.deckel_team_do(text, text, text, int) to anon, authenticated;
grant execute on function public.deckel_team_do(text, text, text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
