-- Spiel "Busfahrer", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen.
-- Karten sind Zahlen: c % 8 ist der Wert (0 = 7 bis 7 = Ass), c / 8 % 4 die Farbe (0 Kreuz, 1 Pik, 2 Herz, 3 Karo).
create table if not exists deckel.bus (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','raten','pyramide','bus','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  round int not null default 0,
  deck int[] not null default '{}',
  pyr int[] not null default '{}',
  shown int not null default 0,
  driver uuid,
  line int[] not null default '{}',
  pos int not null default 0,                 -- so viele Karten der Fahrt sind offen
  crash boolean not null default false,
  fails int not null default 0,
  log jsonb not null default '[]',            -- wer trinkt gerade was: [{k: step, to, from, s}]
  changed_at timestamptz not null default now()
);
create table if not exists deckel.bus_players (
  group_id uuid not null references deckel.bus on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  hand int[] not null default '{}',
  ok boolean,                                 -- Ergebnis der aktuellen Frage, null: noch nicht geraten
  owes int not null default 0,                -- so viele Schlucke muss man noch verteilen
  drunk int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists bus_players_player on deckel.bus_players (player_id);
alter table deckel.bus enable row level security;
alter table deckel.bus_players enable row level security;

create or replace function deckel.bus_deck(p_n int) returns int[] language sql volatile set search_path = '' as
$$ select array_agg(c order by random()) from generate_series(0, 32 * p_n - 1) c $$;

-- So viele Schlucke zaehlt die n-te Karte der Pyramide. In jeder Reihe (1 unten bis 5 oben) liegen die Karten abwechselnd
-- hochkant und quer: hochkant zaehlt die Reihe, quer das Doppelte (2, 4, 6, 8). Gleich wie pyrSips in app.js.
create or replace function deckel.bus_row(p_n int) returns int language sql immutable set search_path = '' as
$$ select (array[1,2,1,2,1, 2,4,2,4, 3,6,3, 4,8, 5])[p_n] $$;

create or replace function deckel.bus_drink(p_group uuid, p_to uuid, p_from uuid, p_s int) returns void
language plpgsql set search_path = '' as $$
begin
  update deckel.bus_players set drunk = drunk + p_s where group_id = p_group and player_id = p_to;
  update deckel.bus b set log = coalesce((select jsonb_agg(x) from jsonb_array_elements(b.log) x where (x->>'k')::int >= b.step - 1), '[]')
    || jsonb_build_object('k', b.step, 'to', p_to, 'from', p_from, 's', p_s) where b.group_id = p_group;
end $$;

-- Was ein Handy sehen darf: nie den Stapel, nie verdeckte Karten, nie die Hand der anderen.
create or replace function deckel.bus_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', b.v, 'phase', b.phase, 'step', b.step, 'round', b.round, 'shown', b.shown,
    'age', floor(extract(epoch from now() - b.changed_at)),
    'host', (select player_id from deckel.bus_players where group_id = b.group_id and not gone order by player_id <> b.host, seat limit 1),
    'pyr', to_jsonb(b.pyr[1:b.shown]), 'driver', b.driver, 'line', to_jsonb(b.line[1:b.pos]), 'crash', b.crash, 'fails', b.fails, 'log', b.log,
    'hand', (select to_jsonb(hand) from deckel.bus_players where group_id = b.group_id and player_id = p_me and not gone),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'cards', cardinality(p.hand),
        'ok', p.ok, 'owes', p.owes, 'drunk', p.drunk, 'card', case when b.phase = 'raten' then p.hand[b.round] end) order by p.seat)
      from deckel.bus_players p where p.group_id = b.group_id), '[]'))
  from deckel.bus b where b.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_bus(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.bus where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.bus_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"players":[],"log":[]}'::jsonb);
end $$;

create or replace function public.deckel_bus_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  b deckel.bus; me deckel.bus_players; playing boolean; idle boolean; lead uuid; n int; c int; r int; s int; good boolean; a int; z int; t uuid; d jsonb;
begin
  insert into deckel.bus (group_id) values (g) on conflict do nothing;
  select * into b from deckel.bus where group_id = g for update;
  select * into me from deckel.bus_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - b.changed_at > interval '20 seconds';          -- danach duerfen alle weitermachen
  select player_id into lead from deckel.bus_players where group_id = g and not gone order by player_id <> b.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Erst nach 30 Minuten Stillstand geht ein neues Spiel auf.
    if b.phase not in ('aus','ende') and lead is not null and now() - b.changed_at < interval '30 minutes' then
      return deckel.bus_view(g, m.id); end if;
    delete from deckel.bus_players where group_id = g;
    insert into deckel.bus_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.bus set phase = 'lobby', host = m.id, step = step + 1, round = 0, deck = '{}', pyr = '{}', shown = 0,
      driver = null, line = '{}', pos = 0, crash = false, fails = 0, log = '[]' where group_id = g;

  elsif p_do = 'join' then
    if b.phase <> 'lobby' then raise exception 'bus_laeuft'; end if;
    if playing then return deckel.bus_view(g, m.id); end if;
    select count(*), coalesce(max(seat), 0) + 1 into n, c from deckel.bus_players where group_id = g;
    if n >= 12 then raise exception 'bus_voll'; end if;
    insert into deckel.bus_players (group_id, player_id, seat) values (g, m.id, c);

  elsif p_do = 'leave' then
    if not playing or b.phase in ('aus','ende') then return deckel.bus_view(g, m.id); end if;
    if b.phase = 'lobby' then delete from deckel.bus_players where group_id = g and player_id = m.id;
    else update deckel.bus_players set gone = true, owes = 0 where group_id = g and player_id = m.id; end if;
    select count(*) into n from deckel.bus_players where group_id = g and not gone;
    if n = 0 or (b.phase = 'pyramide' and n < 2) then update deckel.bus set phase = 'aus' where group_id = g;
    elsif b.phase = 'bus' and b.driver = m.id then update deckel.bus set phase = 'ende', step = step + 1 where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.bus set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from b.step then return deckel.bus_view(g, m.id);

  elsif p_do = 'start' then
    if b.phase <> 'lobby' then return deckel.bus_view(g, m.id); end if;
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    select count(*) into n from deckel.bus_players where group_id = g;
    if n < 3 then raise exception 'bus_wenige'; end if;
    -- 32 Karten reichen fuer 4 Leute (16 + 15). Ab 5 kommen zwei Blaetter zusammen, das reicht bis 12 (48 + 15).
    -- Vier zufaellige Karten fuer jeden, dann liegt sofort die erste Karte der Pyramide offen
    update deckel.bus set deck = deckel.bus_deck(case when n > 4 then 2 else 1 end) where group_id = g returning * into b;
    update deckel.bus_players p set hand = b.deck[4 * o.i - 3 : 4 * o.i] from (select player_id, row_number() over (order by seat)::int i
      from deckel.bus_players where group_id = g) o where p.group_id = g and p.player_id = o.player_id;
    update deckel.bus set phase = 'pyramide', pyr = b.deck[4 * n + 1 : 4 * n + 15], deck = '{}', shown = 1, step = step + 1 where group_id = g;

  -- Eine passende Karte legen ist freiwillig. Dass jemand eine hat und behaelt, erfaehrt niemand.
  elsif p_do = 'lay' and b.phase = 'pyramide' then
    select i into n from generate_subscripts(me.hand, 1) i where me.hand[i] % 8 = b.pyr[b.shown] % 8 limit 1;
    if n is null then return deckel.bus_view(g, m.id); end if;
    update deckel.bus_players set hand = hand[1:n-1] || hand[n+1:], owes = owes + deckel.bus_row(b.shown) where group_id = g and player_id = m.id;

  -- Alle offenen Schlucke auf einmal verteilen, auch auf mehrere: {"Spieler": Schlucke, ...}
  elsif p_do = 'give' and b.phase = 'pyramide' then
    if me.owes < 1 then return deckel.bus_view(g, m.id); end if;
    begin
      d := p_arg::jsonb;
      select sum(value::int), bool_and(value::int > 0 and key::uuid <> m.id and exists (select 1 from deckel.bus_players where group_id = g and player_id = key::uuid and not gone))
        into n, good from jsonb_each_text(d);
    exception when others then raise exception 'bus_zug'; end;
    if n is distinct from me.owes or good is not true then raise exception 'bus_zug'; end if;
    update deckel.bus_players set owes = 0 where group_id = g and player_id = m.id;
    perform deckel.bus_drink(g, key::uuid, m.id, value::int) from jsonb_each_text(d);

  elsif p_do = 'drive' and b.phase = 'bus' then
    if b.crash then return deckel.bus_view(g, m.id); end if;
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    if p_arg is null or not p_arg = any (case b.pos when 0 then array['rot','schwarz'] when 1 then array['hoch','tief']
      when 2 then array['innen','aussen'] else array['0','1','2','3'] end) then raise exception 'bus_zug'; end if;
    c := b.line[b.pos + 1]; r := c % 8; s := c / 8 % 4;
    a := least(b.line[1] % 8, b.line[2] % 8); z := greatest(b.line[1] % 8, b.line[2] % 8);
    -- Kommt der gleiche Wert, zaehlen beide Antworten
    good := case p_arg when 'rot' then s >= 2 when 'schwarz' then s < 2 when 'hoch' then r >= b.line[1] % 8 when 'tief' then r <= b.line[1] % 8
      when 'innen' then r >= a and r <= z when 'aussen' then r <= a or r >= z else s = p_arg::int end;
    if good then
      update deckel.bus set pos = pos + 1, step = step + 1, phase = case when b.pos = 3 then 'ende' else 'bus' end where group_id = g;
    else
      update deckel.bus set pos = pos + 1, step = step + 1, crash = true, fails = fails + 1 where group_id = g;
      perform deckel.bus_drink(g, b.driver, null, 1);
    end if;

  elsif p_do = 'next' and b.phase = 'pyramide' then
    if not idle and (m.id <> lead or exists (select 1 from deckel.bus_players where group_id = g and not gone and owes > 0)) then
      raise exception 'bus_warten'; end if;
    -- Gewartet wird nur auf Leute, die gelegt haben und noch verteilen. Sind sie weg, verfallen die Schlucke.
    update deckel.bus_players set owes = 0 where group_id = g;
    if b.shown < 15 then
      update deckel.bus set shown = shown + 1, step = step + 1 where group_id = g;
    else
      -- Die meisten Karten uebrig, bei Gleichstand entscheidet das Los
      select player_id into t from deckel.bus_players where group_id = g and not gone order by cardinality(hand) desc, random() limit 1;
      update deckel.bus set phase = 'bus', driver = t, line = (deckel.bus_deck(1))[1:4], pos = 0, step = step + 1 where group_id = g;
    end if;

  elsif p_do = 'next' and b.phase = 'bus' and b.crash then
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    update deckel.bus set line = (deckel.bus_deck(1))[1:4], pos = 0, crash = false, step = step + 1 where group_id = g;
  else raise exception 'bus_zug';
  end if;
  update deckel.bus set v = v + 1, changed_at = now() where group_id = g;
  return deckel.bus_view(g, m.id);
end $$;

-- Ein Spiel nach den alten Regeln kann nicht weiterlaufen
update deckel.bus set phase = 'aus', v = v + 1 where phase in ('raten','pyramide','bus') and round > 0;
-- Frueher stand in owes die Zahl der passenden Karten
update deckel.bus_players set owes = 0 where owes > 0;

revoke all on function public.deckel_bus(text, bigint) from public;
revoke all on function public.deckel_bus_do(text, text, text, int) from public;
grant execute on function public.deckel_bus(text, bigint) to anon, authenticated;
grant execute on function public.deckel_bus_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
