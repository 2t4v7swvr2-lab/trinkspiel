-- Spiel "Würfelspiel" mit sechs Glaesern, jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
create table if not exists deckel.dice (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','spiel')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Zug, schuetzt vor doppeltem Tippen
  glasses boolean[] not null default '{f,f,f,f,f,f}',
  turn uuid,                                  -- wer dran ist
  stage text not null default 'wurf' check (stage in ('wurf','leer','voll')),      -- wuerfeln, auffuellen oder austrinken
  roll int check (roll between 1 and 6),
  again int not null default 0,               -- so viele Glaeser hat die Person in diesem Zug schon getrunken
  changed_at timestamptz not null default now()
);
create table if not exists deckel.dice_players (
  group_id uuid not null references deckel.dice on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  drunk int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists dice_players_player on deckel.dice_players (player_id);
alter table deckel.dice enable row level security;
alter table deckel.dice_players enable row level security;

-- Wer nach p_turn an der Reihe ist
create or replace function deckel.dice_next(p_group uuid, p_turn uuid) returns uuid
language sql stable set search_path = '' as $$
  select player_id from deckel.dice_players p where group_id = p_group and not gone and player_id is distinct from p_turn
  order by seat <= coalesce((select seat from deckel.dice_players where group_id = p_group and player_id = p_turn), 0), seat limit 1
$$;

create or replace function deckel.dice_view(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', d.v, 'phase', d.phase, 'step', d.step, 'age', floor(extract(epoch from now() - d.changed_at)),
    'full', to_jsonb(d.glasses), 'stage', d.stage, 'roll', d.roll, 'again', d.again,
    -- Wurde die Person geloescht, ist der Naechste dran
    'turn', coalesce((select player_id from deckel.dice_players where group_id = d.group_id and not gone and player_id = d.turn), deckel.dice_next(d.group_id, d.turn)),
    'host', (select player_id from deckel.dice_players where group_id = d.group_id and not gone order by player_id <> d.host, seat limit 1),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'n', p.drunk) order by p.seat)
      from deckel.dice_players p where p.group_id = d.group_id), '[]'))
  from deckel.dice d where d.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_dice(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.dice where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.dice_view(m.group_id), '{"v":0,"phase":"aus","age":0,"players":[]}'::jsonb);
end $$;

create or replace function public.deckel_dice_do(p_token text, p_do text, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  d deckel.dice; playing boolean; idle boolean; lead uuid; cur uuid; n int; s int;
begin
  insert into deckel.dice (group_id) values (g) on conflict do nothing;
  select * into d from deckel.dice where group_id = g for update;
  playing := exists (select 1 from deckel.dice_players where group_id = g and player_id = m.id and not gone);
  idle := now() - d.changed_at > interval '20 seconds';      -- danach darf jemand anders weitermachen
  select player_id into lead from deckel.dice_players where group_id = g and not gone order by player_id <> d.host, seat limit 1;
  select player_id into cur from deckel.dice_players where group_id = g and not gone and player_id = d.turn;
  cur := coalesce(cur, deckel.dice_next(g, d.turn));

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Nach 30 Minuten Stillstand gilt es als vorbei.
    if d.phase <> 'aus' and lead is not null and now() - d.changed_at < interval '30 minutes' then return deckel.dice_view(g); end if;
    delete from deckel.dice_players where group_id = g;
    insert into deckel.dice_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.dice set phase = 'lobby', host = m.id, step = step + 1, turn = null, stage = 'wurf', roll = null, again = 0, glasses = '{f,f,f,f,f,f}' where group_id = g;

  elsif p_do = 'join' then
    if d.phase = 'aus' then raise exception 'bus_zug'; end if;
    if playing then return deckel.dice_view(g); end if;
    select count(*) filter (where not gone), coalesce(max(seat), 0) + 1 into n, s from deckel.dice_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.dice_players (group_id, player_id, seat) values (g, m.id, s) on conflict (group_id, player_id) do update set gone = false;

  elsif p_do = 'leave' then
    if not playing or d.phase = 'aus' then return deckel.dice_view(g); end if;
    if d.phase = 'spiel' and cur = m.id then
      update deckel.dice set turn = deckel.dice_next(g, m.id), stage = 'wurf', roll = null, again = 0, step = step + 1 where group_id = g; end if;
    update deckel.dice_players set gone = true where group_id = g and player_id = m.id;
    select count(*) into n from deckel.dice_players where group_id = g and not gone;
    -- Allein geht es nicht weiter, dann wird wieder gewartet
    if n = 0 then update deckel.dice set phase = 'aus' where group_id = g;
    elsif n = 1 and d.phase = 'spiel' then update deckel.dice set phase = 'lobby', step = step + 1 where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.dice set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from d.step then return deckel.dice_view(g);

  elsif p_do = 'start' and d.phase = 'lobby' then
    if m.id <> lead and not idle then raise exception 'bus_recht'; end if;
    delete from deckel.dice_players where group_id = g and gone;
    if (select count(*) from deckel.dice_players where group_id = g) < 2 then raise exception 'wurf_wenige'; end if;
    update deckel.dice_players set drunk = 0 where group_id = g;
    update deckel.dice set phase = 'spiel', step = step + 1, turn = lead, stage = 'wurf', roll = null, again = 0, glasses = '{f,f,f,f,f,f}' where group_id = g;

  elsif p_do = 'skip' and d.phase = 'spiel' then
    if not idle then raise exception 'bus_warten'; end if;
    update deckel.dice set turn = deckel.dice_next(g, cur), stage = 'wurf', roll = null, again = 0, step = step + 1 where group_id = g;

  elsif d.phase <> 'spiel' then raise exception 'bus_zug';
  elsif cur is distinct from m.id then raise exception 'bus_warten';

  elsif p_do = 'roll' and d.stage = 'wurf' then
    n := floor(random() * 6)::int + 1;
    update deckel.dice set turn = m.id, roll = n, stage = case when d.glasses[n] then 'voll' else 'leer' end, step = step + 1 where group_id = g;

  elsif p_do = 'fill' and d.stage = 'leer' then
    d.glasses[d.roll] := true;
    update deckel.dice set glasses = d.glasses, turn = deckel.dice_next(g, m.id), stage = 'wurf', again = 0, step = step + 1 where group_id = g;

  elsif p_do = 'drink' and d.stage = 'voll' then
    d.glasses[d.roll] := false;
    update deckel.dice_players set drunk = drunk + 1 where group_id = g and player_id = m.id;
    update deckel.dice set glasses = d.glasses, stage = 'wurf', again = again + 1, step = step + 1 where group_id = g;
  else raise exception 'bus_zug';
  end if;
  update deckel.dice set v = v + 1, changed_at = now() where group_id = g;
  return deckel.dice_view(g);
end $$;

revoke all on function public.deckel_dice(text, bigint) from public;
revoke all on function public.deckel_dice_do(text, text, int) from public;
grant execute on function public.deckel_dice(text, bigint) to anon, authenticated;
grant execute on function public.deckel_dice_do(text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
