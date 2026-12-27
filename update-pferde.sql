-- Spiel "Pferderennen", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Karten sind Zahlen: c / 13 ist die Farbe (0 Kreuz, 1 Pik, 2 Herz, 3 Karo), c % 13 der Wert (0 = 2 bis 11 = Koenig). Die Asse (12) sind die Pferde.
create table if not exists deckel.horse (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Rennen
  phase text not null default 'aus' check (phase in ('aus','wetten','rennen')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Rennen, schuetzt vor doppeltem Tippen
  track int[] not null default '{}',          -- sechs verdeckte Karten neben der Bahn
  deck int[] not null default '{}',
  winner int,
  started_at timestamptz,
  ends_at timestamptz,                        -- vorher kennt niemand das Ergebnis
  log jsonb not null default '[]',            -- verteilte Schlucke: [{from, to, s}]
  changed_at timestamptz not null default now()
);
create table if not exists deckel.horse_players (
  group_id uuid not null references deckel.horse on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  bet int check (bet between 0 and 3),
  stake int check (stake between 1 and 5),
  owes int not null default 0,                -- so viele Schlucke darf man noch verteilen
  primary key (group_id, player_id)
);
create index if not exists horse_players_player on deckel.horse_players (player_id);
alter table deckel.horse enable row level security;
alter table deckel.horse_players enable row level security;

-- Das ganze Rennen im Voraus, gleiche Regeln und Zeiten wie raceOf() in app.js:
-- 4 s bis zum Start, 1,5 s je Karte, 2,2 s je Streckenkarte, 1,8 s Zieleinlauf.
create or replace function deckel.horse_race(p_track int[], p_deck int[], out winner int, out secs numeric)
language plpgsql immutable set search_path = '' as $$
declare pos int[] := '{0,0,0,0}'; c int; h int; f int := 0;
begin
  secs := 5.8;
  foreach c in array p_deck loop
    h := c / 13; pos[h + 1] := pos[h + 1] + 1; secs := secs + 1.5;
    if pos[h + 1] = 7 then winner := h; return; end if;
    if f < 6 and least(pos[1], pos[2], pos[3], pos[4]) > f then
      f := f + 1; h := p_track[f] / 13; pos[h + 1] := pos[h + 1] - 1; secs := secs + 2.2;
    end if;
  end loop;
end $$;

-- Nach dem Start sind die Wetten fest. Deshalb bekommen alle Handys das ganze Rennen und zeigen es zur selben Zeit.
create or replace function deckel.horse_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', h.v, 'phase', h.phase, 'step', h.step,
    'age', floor(extract(epoch from now() - greatest(h.changed_at, h.ends_at))),
    't', floor(1000 * extract(epoch from now() - h.started_at)), 'track', to_jsonb(h.track), 'deck', to_jsonb(h.deck), 'log', h.log,
    'host', (select player_id from deckel.horse_players where group_id = h.group_id and not gone order by player_id <> h.host, seat limit 1),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'h', p.bet, 's', p.stake, 'owes', p.owes) order by p.seat)
      from deckel.horse_players p where p.group_id = h.group_id), '[]'))
  from deckel.horse h where h.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_horse(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.horse where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.horse_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"players":[],"log":[]}'::jsonb);
end $$;

create or replace function public.deckel_horse_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  h deckel.horse; me deckel.horse_players; playing boolean; idle boolean; done boolean; lead uuid; n int; s int; d int[]; r record; gifts jsonb;
begin
  insert into deckel.horse (group_id) values (g) on conflict do nothing;
  select * into h from deckel.horse where group_id = g for update;
  select * into me from deckel.horse_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  done := h.phase = 'rennen' and now() >= h.ends_at;
  idle := now() - greatest(h.changed_at, h.ends_at) > interval '20 seconds';      -- danach duerfen alle weitermachen
  select player_id into lead from deckel.horse_players where group_id = g and not gone order by player_id <> h.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Ein fertiges Rennen gilt nach 3 Minuten als vorbei, offene Wetten nach 30.
    if h.phase <> 'aus' and lead is not null and now() - greatest(h.changed_at, h.ends_at) < (case when done then interval '3 minutes' else interval '30 minutes' end) then
      return deckel.horse_view(g, m.id); end if;
    delete from deckel.horse_players where group_id = g;
    insert into deckel.horse_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.horse set phase = 'wetten', host = m.id, step = step + 1, track = '{}', deck = '{}', winner = null, started_at = null, ends_at = null, log = '[]' where group_id = g;

  elsif p_do = 'join' then
    -- Geht auch mitten im Rennen, gesetzt wird dann beim naechsten
    if h.phase = 'aus' then raise exception 'bus_zug'; end if;
    if playing then return deckel.horse_view(g, m.id); end if;
    select count(*) filter (where not gone), coalesce(max(seat), 0) + 1 into n, s from deckel.horse_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.horse_players (group_id, player_id, seat) values (g, m.id, s) on conflict (group_id, player_id) do update set gone = false;

  elsif p_do = 'leave' then
    if not playing or h.phase = 'aus' then return deckel.horse_view(g, m.id); end if;
    if h.phase = 'wetten' then delete from deckel.horse_players where group_id = g and player_id = m.id;
    else update deckel.horse_players set gone = true, owes = 0 where group_id = g and player_id = m.id; end if;
    if not exists (select 1 from deckel.horse_players where group_id = g and not gone) then update deckel.horse set phase = 'aus' where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.horse set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from h.step then return deckel.horse_view(g, m.id);

  elsif p_do = 'bet' and h.phase = 'wetten' then
    if p_arg is null or p_arg !~ '^[0-3]:[1-5]$' then raise exception 'bus_zug'; end if;
    update deckel.horse_players set bet = left(p_arg, 1)::int, stake = right(p_arg, 1)::int where group_id = g and player_id = m.id;

  elsif p_do = 'start' and h.phase = 'wetten' then
    select count(bet), count(*) - count(bet) into n, s from deckel.horse_players where group_id = g and not gone;
    if n < 2 then raise exception 'pferd_wenige'; end if;
    if not idle and (m.id <> lead or s > 0) then raise exception 'bus_warten'; end if;
    select array_agg(c order by random()) into d from generate_series(0, 51) c where c % 13 <> 12;
    select * into r from deckel.horse_race(d[1:6], d[7:48]);
    update deckel.horse set phase = 'rennen', step = step + 1, track = d[1:6], deck = d[7:48], winner = r.winner, log = '[]',
      started_at = now(), ends_at = now() + make_interval(secs => r.secs::float8) where group_id = g;
    -- Wer richtig liegt, verteilt den doppelten Einsatz
    update deckel.horse_players set owes = case when bet = r.winner then 2 * stake else 0 end where group_id = g;
    begin
      insert into deckel.results (ref, player_id, group_id, game, win)
        select x.ref, p.player_id, g, 'pferde', p.bet = r.winner from (select gen_random_uuid() ref) x, deckel.horse_players p where p.group_id = g and not p.gone and p.bet is not null;
    exception when others then null;          -- die Rangliste darf nie ein Spiel aufhalten
    end;

  elsif p_do = 'give' and done then
    if me.owes < 1 then return deckel.horse_view(g, m.id); end if;
    -- p_arg: "Spieler-ID:Schlucke,Spieler-ID:Schlucke"
    if p_arg is null or p_arg !~ '^[0-9a-f-]{36}:[0-9]{1,2}(,[0-9a-f-]{36}:[0-9]{1,2}){0,9}$' then raise exception 'bus_zug'; end if;
    select jsonb_agg(jsonb_build_object('from', m.id, 'to', p.player_id, 's', x.s)), sum(x.s), count(*) - count(distinct p.player_id) into gifts, n, s
      from (select split_part(y, ':', 1) id, split_part(y, ':', 2)::int s from unnest(string_to_array(p_arg, ',')) y) x
      join deckel.horse_players p on p.group_id = g and not p.gone and p.player_id <> m.id and p.player_id::text = x.id where x.s > 0;
    if n is distinct from me.owes or s > 0 then raise exception 'liar_wahl'; end if;      -- jemand ist gerade ausgestiegen
    update deckel.horse_players set owes = 0 where group_id = g and player_id = m.id;
    update deckel.horse set log = log || gifts where group_id = g;

  elsif p_do = 'next' and done then
    if not idle and (m.id <> lead or exists (select 1 from deckel.horse_players where group_id = g and not gone and owes > 0)) then raise exception 'bus_warten'; end if;
    delete from deckel.horse_players where group_id = g and gone;
    update deckel.horse_players set bet = null, stake = null, owes = 0 where group_id = g;
    update deckel.horse set phase = 'wetten', step = step + 1, track = '{}', deck = '{}', winner = null, started_at = null, ends_at = null, log = '[]' where group_id = g;
  else raise exception 'bus_zug';
  end if;
  -- Mitten im Rennen beendet: Es zaehlt nicht fuer die Rangliste (at = Startzeit, beides now() beim Start)
  if h.phase = 'rennen' and not done and (select phase from deckel.horse where group_id = g) = 'aus' then
    delete from deckel.results where group_id = g and game = 'pferde' and at = h.started_at;
  end if;
  update deckel.horse set v = v + 1, changed_at = now() where group_id = g;
  return deckel.horse_view(g, m.id);
end $$;

-- Spiele-Rangliste und Meilensteine kennen jetzt auch das Pferderennen. Bisherige Ergebnisse bleiben, wie sie sind.
alter table deckel.results drop constraint if exists results_game_check;
alter table deckel.results add constraint results_game_check check (game in ('luegner','bus','picolo','pferde'));

-- Partien an einem Handy, jetzt auch vom Pferderennen
create or replace function public.deckel_result(p_token text, p_id uuid, p_game text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_game is null or p_game not in ('luegner','picolo','pferde') or p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bus_zug'; end if;
  if jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'bus_zug'; end if;
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select distinct on (p.id) p_id, p.id, m.group_id, p_game, case when p_game <> 'picolo' then coalesce((x ->> 'win')::boolean, false) end,
    case when p_game = 'picolo' then case when x ->> 'mark' = 'spiel' then 'spiel' else 'strafe' end when p_game = 'luegner' and x ->> 'mark' in ('luege','spuer') then x ->> 'mark' end
  from jsonb_array_elements(p_rows) x join deckel.players p on p.group_id = m.group_id and p.name = x ->> 'name'
  on conflict do nothing;
end $$;

-- Die Tabelle fuer einen Zeitraum, dazu Siege beim Pferderennen
create or replace function public.deckel_results(p_token text, p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(player_id, d) from (
    select player_id, jsonb_build_object('wins', count(*) filter (where win), 'games', count(win),
      'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
      'bus', count(*) filter (where win and game = 'bus'), 'fahrer', count(*) filter (where mark = 'fahrer'),
      'pferde', count(*) filter (where win and game = 'pferde'),
      'strafe', count(*) filter (where mark = 'strafe')) d
    from deckel.results where group_id = m.group_id and (p_since is null or at >= p_since) group by player_id) x), '{}');
end $$;

-- Die Zaehler fuer die Meilensteine, dazu gespielte Rennen
create or replace function public.deckel_milestones(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(p.id, coalesce(d.x, '{}') || coalesce(r.x, '{}')) from deckel.players p
    left join (select player_id, jsonb_build_object('bilder', count(*), 'drinks', count(*) filter (where kind <> 'wasser')) x
      from deckel.drinks where group_id = m.group_id group by player_id) d on d.player_id = p.id
    left join (select player_id, jsonb_build_object(
        'luegner', count(*) filter (where game = 'luegner' and win is not null), 'bus', count(*) filter (where game = 'bus' and win is not null),
        'pferde', count(*) filter (where game = 'pferde' and win is not null),
        'picolo', count(*) filter (where mark = 'spiel'), 'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
        'fahrer', count(*) filter (where mark = 'fahrer'), 'glueck', count(*) filter (where mark = 'glueck')) x
      from deckel.results where group_id = m.group_id group by player_id) r on r.player_id = p.id
    where p.group_id = m.group_id), '{}');
end $$;

revoke all on function public.deckel_horse(text, bigint) from public;
revoke all on function public.deckel_horse_do(text, text, text, int) from public;
revoke all on function public.deckel_result(text, uuid, text, jsonb) from public;
revoke all on function public.deckel_results(text, timestamptz) from public;
revoke all on function public.deckel_milestones(text) from public;
grant execute on function public.deckel_horse(text, bigint) to anon, authenticated;
grant execute on function public.deckel_horse_do(text, text, text, int) to anon, authenticated;
grant execute on function public.deckel_result(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.deckel_results(text, timestamptz) to anon, authenticated;
grant execute on function public.deckel_milestones(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
