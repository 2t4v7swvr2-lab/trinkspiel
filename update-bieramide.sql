-- Spiel "Bieramide", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Karten wie bei Busfahrer: c % 8 ist der Wert (0 = 7 bis 7 = Ass), c / 8 % 4 die Farbe.
create table if not exists deckel.pyra (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','spiel','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  cards int[] not null default '{}',          -- die 15 Karten der Pyramide, von unten nach oben
  shown int not null default 0,
  log jsonb not null default '[]',            -- wer hat wem etwas gegeben: [{k: step, to, from, s}]
  changed_at timestamptz not null default now()
);
create table if not exists deckel.pyra_players (
  group_id uuid not null references deckel.pyra on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  hand int[] not null default '{}',           -- vier Karten, sie bleiben das ganze Spiel
  hits int not null default 0,                -- so viele davon passen zur Karte, die gerade offen liegt
  owes int not null default 0,                -- so viele Schlucke muss man noch verteilen
  ex boolean,                                 -- Spitze: false muss exen, true hat geext
  drunk int not null default 0,
  given int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists pyra_players_player on deckel.pyra_players (player_id);
alter table deckel.pyra enable row level security;
alter table deckel.pyra_players enable row level security;

-- In welcher Reihe (1 unten bis 5 oben) liegt die n-te Karte? Die Reihe ist zugleich die Zahl der Schlucke. Gleich wie PYROW in app.js.
create or replace function deckel.pyra_row(p_n int) returns int language sql immutable set search_path = '' as
$$ select (array[1,1,1,1,1, 2,2,2,2, 3,3,3, 4,4, 5])[p_n] $$;

-- Was ein Handy sehen darf: nie verdeckte Karten, nie die Hand der anderen.
create or replace function deckel.pyra_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', b.v, 'phase', b.phase, 'step', b.step, 'shown', b.shown, 'cards', to_jsonb(b.cards[1:b.shown]), 'log', b.log,
    'age', floor(extract(epoch from now() - b.changed_at)),
    'host', (select player_id from deckel.pyra_players where group_id = b.group_id and not gone order by player_id <> b.host, seat limit 1),
    'hand', (select to_jsonb(hand) from deckel.pyra_players where group_id = b.group_id and player_id = p_me and not gone),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'hits', p.hits, 'owes', p.owes, 'ex', p.ex,
        'drunk', p.drunk, 'given', p.given) order by p.seat)
      from deckel.pyra_players p where p.group_id = b.group_id), '[]'))
  from deckel.pyra b where b.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_pyra(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.pyra where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.pyra_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"players":[],"log":[]}'::jsonb);
end $$;

create or replace function public.deckel_pyra_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  b deckel.pyra; me deckel.pyra_players; playing boolean; idle boolean; lead uuid; n int; c int; r int; good boolean; d jsonb; k int[];
begin
  insert into deckel.pyra (group_id) values (g) on conflict do nothing;
  select * into b from deckel.pyra where group_id = g for update;
  select * into me from deckel.pyra_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - b.changed_at > interval '20 seconds';          -- danach geht es auch ohne Leute weiter, die nicht reagieren
  select player_id into lead from deckel.pyra_players where group_id = g and not gone order by player_id <> b.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Nach 30 Minuten Stillstand gilt es als vorbei.
    if b.phase not in ('aus','ende') and lead is not null and now() - b.changed_at < interval '30 minutes' then
      return deckel.pyra_view(g, m.id); end if;
    delete from deckel.pyra_players where group_id = g;
    insert into deckel.pyra_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.pyra set phase = 'lobby', host = m.id, step = step + 1, cards = '{}', shown = 0, log = '[]' where group_id = g;

  elsif p_do = 'join' then
    if b.phase <> 'lobby' then raise exception 'bus_laeuft'; end if;
    if playing then return deckel.pyra_view(g, m.id); end if;
    select count(*), coalesce(max(seat), 0) + 1 into n, c from deckel.pyra_players where group_id = g;
    if n >= 12 then raise exception 'bus_voll'; end if;
    insert into deckel.pyra_players (group_id, player_id, seat) values (g, m.id, c);

  elsif p_do = 'leave' then
    if not playing or b.phase in ('aus','ende') then return deckel.pyra_view(g, m.id); end if;
    if b.phase = 'lobby' then delete from deckel.pyra_players where group_id = g and player_id = m.id;
    else update deckel.pyra_players set gone = true, hits = 0, owes = 0, ex = null where group_id = g and player_id = m.id; end if;
    select count(*) into n from deckel.pyra_players where group_id = g and not gone;
    if n = 0 or (b.phase = 'spiel' and n < 2) then update deckel.pyra set phase = 'aus' where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.pyra set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from b.step then return deckel.pyra_view(g, m.id);

  elsif p_do = 'start' then
    if b.phase <> 'lobby' then return deckel.pyra_view(g, m.id); end if;
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    select count(*) into n from deckel.pyra_players where group_id = g;
    if n < 3 then raise exception 'bus_wenige'; end if;
    -- 32 Karten reichen fuer 4 Leute (16 + 15). Ab 5 kommen zwei Blaetter zusammen, das reicht bis 12 (48 + 15).
    select array_agg(x order by random()) into k from generate_series(0, case when n > 4 then 63 else 31 end) x;
    update deckel.pyra_players p set hand = k[4 * o.i - 3 : 4 * o.i], hits = 0, owes = 0, ex = null, drunk = 0, given = 0
      from (select player_id, row_number() over (order by seat)::int i from deckel.pyra_players where group_id = g) o where p.group_id = g and p.player_id = o.player_id;
    update deckel.pyra set phase = 'spiel', cards = k[4 * n + 1 : 4 * n + 15], shown = 0, log = '[]', step = step + 1 where group_id = g;

  -- Alle offenen Schlucke auf einmal verteilen, auch auf mehrere: {"Spieler": Schlucke, ...}
  elsif p_do = 'give' and b.phase = 'spiel' then
    if me.owes < 1 then return deckel.pyra_view(g, m.id); end if;
    begin
      d := p_arg::jsonb;
      select sum(value::int), bool_and(value::int > 0 and key::uuid <> m.id and exists (select 1 from deckel.pyra_players where group_id = g and player_id = key::uuid and not gone))
        into n, good from jsonb_each_text(d);
    exception when others then raise exception 'bus_zug'; end;
    if n is distinct from me.owes or good is not true then raise exception 'bus_zug'; end if;
    update deckel.pyra_players set owes = 0, given = given + n where group_id = g and player_id = m.id;
    update deckel.pyra_players p set drunk = p.drunk + x.value::int from jsonb_each_text(d) x where p.group_id = g and p.player_id = x.key::uuid;
    update deckel.pyra set log = log || (select jsonb_agg(jsonb_build_object('k', b.step, 'to', key, 'from', m.id, 's', value::int)) from jsonb_each_text(d)) where group_id = g;

  elsif p_do = 'ex' and b.phase = 'spiel' then
    if me.ex is distinct from false then return deckel.pyra_view(g, m.id); end if;
    update deckel.pyra_players set ex = true where group_id = g and player_id = m.id;

  elsif p_do = 'next' and b.phase = 'spiel' then
    if not idle and (m.id <> lead or exists (select 1 from deckel.pyra_players where group_id = g and not gone and (owes > 0 or ex = false))) then
      raise exception 'bus_warten'; end if;
    if b.shown < 15 then
      c := b.cards[b.shown + 1] % 8; r := deckel.pyra_row(b.shown + 1);
      -- Nicht verteilte Schlucke verfallen. Doppelt zaehlt doppelt, nur geext wird hoechstens einmal.
      update deckel.pyra_players p set hits = h.n, owes = case when r in (2, 4) then h.n * r else 0 end,
          drunk = p.drunk + case when r in (1, 3) then h.n * r else 0 end, ex = case when r = 5 and h.n > 0 then false end
        from (select player_id, (select count(*)::int from unnest(hand) x where x % 8 = c) n from deckel.pyra_players where group_id = g and not gone) h
        where p.group_id = g and p.player_id = h.player_id;
      -- Die vorige Karte bleibt im Protokoll, falls jemand sie verpasst hat
      update deckel.pyra set shown = shown + 1, step = step + 1,
        log = coalesce((select jsonb_agg(x) from jsonb_array_elements(log) x where (x->>'k')::int >= b.step), '[]') where group_id = g;
    else update deckel.pyra set phase = 'ende', step = step + 1 where group_id = g; end if;
  else raise exception 'bus_zug';
  end if;
  update deckel.pyra set v = v + 1, changed_at = now() where group_id = g;
  return deckel.pyra_view(g, m.id);
end $$;

revoke all on function public.deckel_pyra(text, bigint) from public;
revoke all on function public.deckel_pyra_do(text, text, text, int) from public;
grant execute on function public.deckel_pyra(text, bigint) to anon, authenticated;
grant execute on function public.deckel_pyra_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
