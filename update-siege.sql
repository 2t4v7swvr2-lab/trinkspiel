-- Spiele-Rangliste: Siege und Titel aus "Finde den Luegner", Busfahrer und Picolo. Kann gefahrlos mehrfach laufen.
-- Die Spiele selbst und die Punkte fuer Getraenke bleiben unveraendert. Gezaehlt wird ab dem Freischalten.
create table if not exists deckel.results (
  ref uuid not null,                          -- eine Partie
  player_id uuid not null references deckel.players on delete cascade,
  group_id uuid not null references deckel.groups on delete cascade,
  game text not null check (game in ('luegner','bus','picolo')),
  win boolean,                                -- null: Ereignis ohne Partie (Hoechststrafe)
  mark text check (mark in ('luege','spuer','fahrer','strafe')),
  at timestamptz not null default now(),
  primary key (ref, player_id)
);
create index if not exists results_group on deckel.results (group_id, at);
create index if not exists results_player on deckel.results (player_id);
alter table deckel.results enable row level security;

-- Finde den Luegner: Wer unentdeckt luegt, gewinnt. Sind alle Luegner erwischt, gewinnen alle Ehrlichen.
-- Erwischt heisst wie in app.js (isCaught): bei den Stimmen eindeutig unter den ersten k, bei Gleichstand kommt man davon.
create or replace function deckel.liar_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid := gen_random_uuid();
begin
  with p as (select player_id, liar, votes from deckel.liar_players where group_id = new.group_id and not gone),
  n as (select p.*, (select count(*) from p q where p.player_id = any (q.votes)) n from p),
  c as (select n.*, n.n > 0 and (select count(*) from n o where o.n >= n.n) <= new.want caught from n),
  a as (select count(*) filter (where liar and caught) = new.want everyone from c)
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select r, c.player_id, new.group_id, 'luegner', case when c.liar then not c.caught else a.everyone end,
    case when c.liar then case when not c.caught then 'luege' end
      when exists (select 1 from c l where l.liar and l.player_id = any (c.votes)) then 'spuer' end
  from c, a;
  return null;
exception when others then return null;       -- die Rangliste darf nie ein Spiel aufhalten
end $$;
drop trigger if exists liar_result on deckel.liar;
create trigger liar_result after update on deckel.liar for each row
  when (old.phase = 'wahl' and new.phase = 'ende' and not new.broken) execute function deckel.liar_result();

-- Busfahrer: Wer nach der Pyramide die wenigsten Karten hat, gewinnt (bei Gleichstand mehrere). Der Fahrer nie.
create or replace function deckel.bus_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid := gen_random_uuid();
begin
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select r, player_id, new.group_id, 'bus', player_id <> new.driver and cardinality(hand) =
      (select min(cardinality(hand)) from deckel.bus_players where group_id = new.group_id and not gone and player_id <> new.driver),
    case when player_id = new.driver then 'fahrer' end
  from deckel.bus_players where group_id = new.group_id and not gone;
  return null;
exception when others then return null;
end $$;
drop trigger if exists bus_result on deckel.bus;
create trigger bus_result after update on deckel.bus for each row
  when (old.phase = 'pyramide' and new.phase = 'bus') execute function deckel.bus_result();

-- Picolo hat keinen Sieger. Gezaehlt wird nur, wen die Hoechststrafe trifft.
create or replace function deckel.cards_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c jsonb := new.deck -> new.pos; r uuid := gen_random_uuid();
begin
  if coalesce(c ->> 'm', '') <> '1' then return null; end if;
  if c ->> 'k' = 'wahl' then
    if not new.shown then return null; end if;
    insert into deckel.results (ref, player_id, group_id, game, mark)
    select r, x.player_id, new.group_id, 'picolo', 'strafe' from (
      select p.player_id, count(q.player_id) n, max(count(q.player_id)) over () top from deckel.cards_players p
        left join deckel.cards_players q on q.group_id = p.group_id and not q.gone and q.vote = p.player_id::text
        where p.group_id = new.group_id and not p.gone group by p.player_id) x where x.n > 0 and x.n = x.top;
  elsif position('{A}' in c ->> 't') > 0 and new.who[1] is not null then
    insert into deckel.results (ref, player_id, group_id, game, mark) values (r, new.who[1], new.group_id, 'picolo', 'strafe');
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists cards_result on deckel.cards;
create trigger cards_result after update on deckel.cards for each row
  when (new.phase = 'karte' and new.step <> old.step) execute function deckel.cards_result();

-- Partien an einem Handy laufen ohne Server. Das Handy meldet hinterher Namen und Ergebnis; wer die App nicht hat, zaehlt nicht mit.
create or replace function public.deckel_result(p_token text, p_id uuid, p_game text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_game is null or p_game not in ('luegner','picolo') or p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bus_zug'; end if;
  if jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'bus_zug'; end if;
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select distinct on (p.id) p_id, p.id, m.group_id, p_game, case when p_game = 'luegner' then coalesce((x ->> 'win')::boolean, false) end,
    case when p_game = 'picolo' then 'strafe' when x ->> 'mark' in ('luege','spuer') then x ->> 'mark' end
  from jsonb_array_elements(p_rows) x join deckel.players p on p.group_id = m.group_id and p.name = x ->> 'name'
  on conflict do nothing;
end $$;

-- Die Tabelle fuer einen Zeitraum, ohne p_since fuer immer
create or replace function public.deckel_results(p_token text, p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(player_id, d) from (
    select player_id, jsonb_build_object('wins', count(*) filter (where win), 'games', count(win),
      'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
      'bus', count(*) filter (where win and game = 'bus'), 'fahrer', count(*) filter (where mark = 'fahrer'),
      'strafe', count(*) filter (where mark = 'strafe')) d
    from deckel.results where group_id = m.group_id and (p_since is null or at >= p_since) group by player_id) x), '{}');
end $$;

revoke all on function deckel.liar_result() from public;
revoke all on function deckel.bus_result() from public;
revoke all on function deckel.cards_result() from public;
revoke all on function public.deckel_result(text, uuid, text, jsonb) from public;
revoke all on function public.deckel_results(text, timestamptz) from public;
grant execute on function public.deckel_result(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.deckel_results(text, timestamptz) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
