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
  owes int not null default 0,                -- so oft darf man noch verteilen
  drunk int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists bus_players_player on deckel.bus_players (player_id);
alter table deckel.bus enable row level security;
alter table deckel.bus_players enable row level security;

create or replace function deckel.bus_deck(p_n int) returns int[] language sql volatile set search_path = '' as
$$ select array_agg(c order by random()) from generate_series(0, 32 * p_n - 1) c $$;

-- Reihe der Pyramide (1 unten bis 5 oben) fuer die n-te Karte, so viele Schlucke zaehlt sie
create or replace function deckel.bus_row(p_n int) returns int language sql immutable set search_path = '' as
$$ select case when p_n <= 5 then 1 when p_n <= 9 then 2 when p_n <= 12 then 3 when p_n <= 14 then 4 else 5 end $$;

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
  b deckel.bus; me deckel.bus_players; playing boolean; idle boolean; lead uuid; n int; c int; r int; s int; good boolean; a int; z int; t uuid;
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
    if n = 0 or (b.phase in ('raten','pyramide') and n < 2) then update deckel.bus set phase = 'aus' where group_id = g;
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
    update deckel.bus set phase = 'raten', round = 1, step = step + 1, deck = deckel.bus_deck(case when n > 4 then 2 else 1 end) where group_id = g;

  elsif p_do = 'guess' and b.phase = 'raten' then
    if me.ok is not null then return deckel.bus_view(g, m.id); end if;
    if p_arg is null or not p_arg = any (case b.round when 1 then array['rot','schwarz'] when 2 then array['hoch','tief']
      when 3 then array['innen','aussen'] else array['0','1','2','3'] end) then raise exception 'bus_zug'; end if;
    c := b.deck[cardinality(b.deck)]; r := c % 8; s := c / 8 % 4;
    a := least(me.hand[1] % 8, me.hand[2] % 8); z := greatest(me.hand[1] % 8, me.hand[2] % 8);
    -- Gleicher Wert zaehlt immer als falsch
    good := case p_arg when 'rot' then s >= 2 when 'schwarz' then s < 2 when 'hoch' then r > me.hand[1] % 8 when 'tief' then r < me.hand[1] % 8
      when 'innen' then r > a and r < z when 'aussen' then r < a or r > z else s = p_arg::int end;
    update deckel.bus set deck = trim_array(deck, 1) where group_id = g;
    update deckel.bus_players set hand = hand || c, ok = good, owes = good::int where group_id = g and player_id = m.id;
    if not good then perform deckel.bus_drink(g, m.id, null, 1); end if;

  elsif p_do = 'give' and b.phase in ('raten','pyramide') then
    if me.owes < 1 then return deckel.bus_view(g, m.id); end if;
    begin t := p_arg::uuid; exception when others then raise exception 'bus_zug'; end;
    if t is null or t = m.id or not exists (select 1 from deckel.bus_players where group_id = g and player_id = t and not gone) then raise exception 'bus_zug'; end if;
    if b.phase = 'pyramide' then                                  -- eine passende Karte ablegen
      select i into n from generate_subscripts(me.hand, 1) i where me.hand[i] % 8 = b.pyr[b.shown] % 8 limit 1;
      update deckel.bus_players set hand = hand[1:n-1] || hand[n+1:] where group_id = g and player_id = m.id;
    end if;
    update deckel.bus_players set owes = owes - 1 where group_id = g and player_id = m.id;
    perform deckel.bus_drink(g, t, m.id, case when b.phase = 'raten' then 1 else deckel.bus_row(b.shown) end);

  elsif p_do = 'drive' and b.phase = 'bus' then
    if b.crash then return deckel.bus_view(g, m.id); end if;
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    if p_arg is null or p_arg not in ('hoch','tief') then raise exception 'bus_zug'; end if;
    a := b.line[b.pos] % 8; r := b.line[b.pos + 1] % 8;
    good := case p_arg when 'hoch' then r > a else r < a end;
    if good then
      update deckel.bus set pos = pos + 1, step = step + 1, phase = case when b.pos = 4 then 'ende' else 'bus' end where group_id = g;
    else
      update deckel.bus set pos = pos + 1, step = step + 1, crash = true, fails = fails + 1 where group_id = g;
      perform deckel.bus_drink(g, b.driver, null, b.pos);
    end if;

  elsif p_do = 'next' and b.phase in ('raten','pyramide') then
    if not idle and (m.id <> lead or exists (select 1 from deckel.bus_players where group_id = g and not gone
      and (owes > 0 or (b.phase = 'raten' and ok is null)))) then raise exception 'bus_warten'; end if;
    -- Wer gerade weg ist, bekommt seine Karte oder legt passende ab, ohne Schlucke
    if b.phase = 'raten' then
      for t in select player_id from deckel.bus_players where group_id = g and not gone and ok is null order by seat loop
        update deckel.bus_players set hand = hand || (select deck[cardinality(deck)] from deckel.bus where group_id = g) where group_id = g and player_id = t;
        update deckel.bus set deck = trim_array(deck, 1) where group_id = g;
      end loop;
    else
      update deckel.bus_players set hand = array(select x from unnest(hand) with ordinality u(x, i) where x % 8 <> b.pyr[b.shown] % 8 order by i)
        where group_id = g and not gone and owes > 0;
    end if;
    update deckel.bus_players set ok = null, owes = 0 where group_id = g;
    if b.phase = 'raten' and b.round < 4 then update deckel.bus set round = round + 1, step = step + 1 where group_id = g;
    elsif b.shown < 15 then
      if b.phase = 'raten' then update deckel.bus set phase = 'pyramide', pyr = deck[1:15], deck = '{}' where group_id = g; end if;
      update deckel.bus set shown = shown + 1, step = step + 1 where group_id = g returning * into b;
      update deckel.bus_players p set owes = (select count(*) from unnest(p.hand) x where x % 8 = b.pyr[b.shown] % 8) where group_id = g and not gone;
    else
      -- Die meisten Karten uebrig, bei Gleichstand entscheidet das Los
      select player_id into t from deckel.bus_players where group_id = g and not gone order by cardinality(hand) desc, random() limit 1;
      update deckel.bus set phase = 'bus', driver = t, line = (deckel.bus_deck(1))[1:5], pos = 1, step = step + 1 where group_id = g;
    end if;

  elsif p_do = 'next' and b.phase = 'bus' and b.crash then
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    update deckel.bus set line = (deckel.bus_deck(1))[1:5], pos = 1, crash = false, step = step + 1 where group_id = g;
  else raise exception 'bus_zug';
  end if;
  update deckel.bus set v = v + 1, changed_at = now() where group_id = g;
  return deckel.bus_view(g, m.id);
end $$;

revoke all on function public.deckel_bus(text, bigint) from public;
revoke all on function public.deckel_bus_do(text, text, text, int) from public;
grant execute on function public.deckel_bus(text, bigint) to anon, authenticated;
grant execute on function public.deckel_bus_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
