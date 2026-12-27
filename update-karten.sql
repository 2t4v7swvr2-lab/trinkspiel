-- Spiel "Prost oder Pflicht", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Die Karten stehen in karten.js. Wer das Spiel startet, schickt den gemischten Stapel mit; hier wird er nur geprueft und verteilt.
create table if not exists deckel.cards (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','karte','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  deck jsonb not null default '[]',           -- [{k: Art, t: Text, p: Strafe nach der Antwort, s: Schlucke, a: Antwort, o: [zwei Moeglichkeiten], z: Sekunden, m: 1 = Hoechststrafe}]
  pos int not null default 0,
  who uuid[] not null default '{}',           -- wer fuer {A} und {B} eingesetzt wird
  shown boolean not null default false,       -- Abstimmung aufgeloest oder Strafe aufgedeckt
  broken boolean not null default false,      -- vorzeitig zu Ende, weil Leute ausgestiegen sind
  changed_at timestamptz not null default now()
);
create table if not exists deckel.cards_players (
  group_id uuid not null references deckel.cards on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  turns int not null default 0,               -- wie oft schon als {A} dran
  hits int not null default 0,                -- wie oft davon mit Hoechststrafe
  vote text,                                  -- Spieler-ID oder 0/1
  primary key (group_id, player_id)
);
create index if not exists cards_players_player on deckel.cards_players (player_id);
alter table deckel.cards enable row level security;
alter table deckel.cards_players enable row level security;

create or replace function deckel.cards_wait(p_phase text) returns int language sql immutable set search_path = '' as
$$ select case p_phase when 'karte' then 25 when 'ende' then 60 else 20 end $$;

-- Was ein Handy sehen darf: nur die aktuelle Karte, und Stimmen erst nach dem Aufloesen
create or replace function deckel.cards_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', c.v, 'phase', c.phase, 'step', c.step, 'pos', c.pos, 'n', jsonb_array_length(c.deck), 'broken', c.broken, 'shown', c.shown, 'reveal', true,
    'age', floor(extract(epoch from now() - c.changed_at)), 'wait', deckel.cards_wait(c.phase),
    'host', (select player_id from deckel.cards_players where group_id = c.group_id and not gone order by player_id <> c.host, seat limit 1),
    'card', case when c.phase = 'karte' then c.deck -> c.pos end, 'who', to_jsonb(c.who),
    'mine', (select vote from deckel.cards_players where group_id = c.group_id and player_id = p_me),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'ready', p.vote is not null)
        || case when c.shown and c.phase = 'karte' then jsonb_build_object('n',
            (select count(*) from deckel.cards_players q where q.group_id = c.group_id and not q.gone and q.vote = p.player_id::text),
            'side', case when c.deck -> c.pos ->> 'k' = 'lager' then p.vote end) else '{}' end order by p.seat)
      from deckel.cards_players p where p.group_id = c.group_id), '[]'))
  from deckel.cards c where c.group_id = p_group
$$;

-- Karte p_pos aufdecken und auslosen, wen sie trifft. Dran ist, wer bisher am seltensten dran war.
create or replace function deckel.cards_turn(p_group uuid, p_pos int) returns void
language plpgsql set search_path = '' as $$
declare c jsonb; hard boolean; a uuid; b uuid;
begin
  select deck -> p_pos into c from deckel.cards where group_id = p_group;
  hard := coalesce(c ->> 'm', '') = '1';
  select player_id into a from deckel.cards_players where group_id = p_group and not gone order by case when hard then hits else 0 end, turns, random() limit 1;
  select player_id into b from deckel.cards_players where group_id = p_group and not gone and player_id <> a order by random() limit 1;
  if position('{A}' in c ->> 't') > 0 then
    update deckel.cards_players set turns = turns + 1, hits = hits + hard::int where group_id = p_group and player_id = a;
  end if;
  update deckel.cards_players set vote = null where group_id = p_group;
  update deckel.cards set pos = p_pos, who = array[a, b], shown = false, step = step + 1 where group_id = p_group;
end $$;

-- Nach einer Stimme oder einem Ausstieg: aufloesen, wenn alle abgestimmt haben, oder Schluss, wenn zu wenige da sind
create or replace function deckel.cards_check(p_group uuid) returns void
language plpgsql set search_path = '' as $$
declare c deckel.cards; n int; todo int;
begin
  select * into c from deckel.cards where group_id = p_group;
  if c.phase <> 'karte' then return; end if;
  select count(*), count(*) filter (where vote is null) into n, todo from deckel.cards_players where group_id = p_group and not gone;
  if n < 3 then update deckel.cards set phase = case when n = 0 then 'aus' else 'ende' end, broken = true, step = step + 1 where group_id = p_group;
  elsif todo = 0 and not c.shown and c.deck -> c.pos ->> 'k' in ('wahl','lager') then
    update deckel.cards set shown = true, step = step + 1 where group_id = p_group;
  end if;
end $$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_cards(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.cards where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.cards_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"wait":20,"players":[]}'::jsonb);
end $$;

create or replace function public.deckel_cards_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  c deckel.cards; me deckel.cards_players; playing boolean; idle boolean; lead uuid; n int; s int; k text; d jsonb;
begin
  insert into deckel.cards (group_id) values (g) on conflict do nothing;
  select * into c from deckel.cards where group_id = g for update;
  select * into me from deckel.cards_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - c.changed_at > make_interval(secs => deckel.cards_wait(c.phase));
  select player_id into lead from deckel.cards_players where group_id = g and not gone order by player_id <> c.host, seat limit 1;
  k := case when c.phase = 'karte' then c.deck -> c.pos ->> 'k' end;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Erst nach 30 Minuten Stillstand geht ein neues Spiel auf.
    if c.phase not in ('aus','ende') and lead is not null and now() - c.changed_at < interval '30 minutes' then
      return deckel.cards_view(g, m.id); end if;
    -- Direkt nach einem Spiel bleiben die Leute zusammen
    delete from deckel.cards_players where group_id = g and (gone or c.phase <> 'ende' or now() - c.changed_at >= interval '30 minutes');
    select count(*), coalesce(max(seat), 0) + 1 into n, s from deckel.cards_players where group_id = g and player_id <> m.id;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.cards_players (group_id, player_id, seat) values (g, m.id, s) on conflict do nothing;
    update deckel.cards_players set turns = 0, hits = 0, vote = null where group_id = g;
    update deckel.cards set phase = 'lobby', host = m.id, step = step + 1, deck = '[]', pos = 0, who = '{}', shown = false, broken = false where group_id = g;

  elsif p_do = 'join' then
    -- Mitspielen geht auch mitten im Spiel
    if c.phase not in ('lobby','karte') then raise exception 'bus_zug'; end if;
    if playing then return deckel.cards_view(g, m.id); end if;
    select count(*) filter (where not gone), coalesce(max(seat), 0) + 1 into n, s from deckel.cards_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.cards_players (group_id, player_id, seat, turns, hits)
      select g, m.id, s, coalesce(min(turns), 0), coalesce(min(hits), 0) from deckel.cards_players where group_id = g and not gone
      on conflict (group_id, player_id) do update set gone = false, vote = null,
        turns = greatest(cards_players.turns, excluded.turns), hits = greatest(cards_players.hits, excluded.hits);

  elsif p_do = 'leave' then
    if not playing or c.phase in ('aus','ende') then return deckel.cards_view(g, m.id); end if;
    if c.phase = 'lobby' then
      delete from deckel.cards_players where group_id = g and player_id = m.id;
      if not exists (select 1 from deckel.cards_players where group_id = g) then update deckel.cards set phase = 'aus' where group_id = g; end if;
    else
      update deckel.cards_players set gone = true, vote = null where group_id = g and player_id = m.id;
      perform deckel.cards_check(g);
    end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.cards set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from c.step then return deckel.cards_view(g, m.id);

  elsif p_do = 'start' and c.phase in ('lobby','ende') then
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    delete from deckel.cards_players where group_id = g and gone;
    select count(*) into n from deckel.cards_players where group_id = g;
    if n < 3 then raise exception 'bus_wenige'; end if;
    if p_arg is null or octet_length(p_arg) > 60000 then raise exception 'bus_zug'; end if;
    begin d := p_arg::jsonb; exception when others then raise exception 'bus_zug'; end;
    if jsonb_typeof(d) <> 'array' then raise exception 'bus_zug'; end if;
    if jsonb_array_length(d) not between 1 and 100 or exists (select 1 from jsonb_array_elements(d) x where
         coalesce(x ->> 'k', '') not in ('wahl','lager','frage','aufgabe') or coalesce(length(x ->> 't'), 0) not between 1 and 400
         or (x ->> 'k' = 'lager' and coalesce(jsonb_typeof(x -> 'o'), '') <> 'array')) then raise exception 'bus_zug'; end if;
    update deckel.cards_players set turns = 0, hits = 0 where group_id = g;
    update deckel.cards set phase = 'karte', deck = d, broken = false where group_id = g;
    perform deckel.cards_turn(g, 0);

  elsif p_do = 'vote' and k in ('wahl','lager') and not c.shown then
    if k = 'lager' then if p_arg is null or p_arg not in ('0','1') then raise exception 'bus_zug'; end if;
    elsif not exists (select 1 from deckel.cards_players where group_id = g and not gone and player_id::text = p_arg) then raise exception 'liar_wahl'; end if;
    update deckel.cards_players set vote = p_arg where group_id = g and player_id = m.id;
    perform deckel.cards_check(g);

  elsif p_do = 'reveal' and k in ('frage','aufgabe') then
    -- Es wurde geantwortet, jetzt sehen alle die Strafe. step bleibt gleich, sonst zaehlt cards_result die Hoechststrafe doppelt.
    if c.shown then return deckel.cards_view(g, m.id); end if;
    update deckel.cards set shown = true where group_id = g;

  elsif p_do = 'next' and c.phase = 'karte' then
    if k in ('wahl','lager') and not c.shown then
      -- Ohne jemanden aufloesen, der nicht mehr reagiert
      if not idle or me.vote is null then raise exception 'bus_warten'; end if;
      update deckel.cards set shown = true, step = step + 1 where group_id = g;
    elsif c.pos + 1 >= jsonb_array_length(c.deck) then update deckel.cards set phase = 'ende', step = step + 1 where group_id = g;
    else perform deckel.cards_turn(g, c.pos + 1);
    end if;
  else raise exception 'bus_zug';
  end if;
  update deckel.cards set v = v + 1, changed_at = now() where group_id = g;
  return deckel.cards_view(g, m.id);
end $$;

revoke all on function public.deckel_cards(text, bigint) from public;
revoke all on function public.deckel_cards_do(text, text, text, int) from public;
grant execute on function public.deckel_cards(text, bigint) to anon, authenticated;
grant execute on function public.deckel_cards_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
