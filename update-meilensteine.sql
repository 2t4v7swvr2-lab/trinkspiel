-- Meilensteine und Abzeichen im Profil. Kann gefahrlos mehrfach laufen.
-- Nichts wird geloescht: Getraenke, Fotos, Punkte und Siege bleiben, wie sie sind. Braucht update-siege.sql.
-- Neue Ereignisse: 'spiel' = eine Partie Picolo gespielt, 'glueck' = Busfahrt beim ersten Versuch geschafft
alter table deckel.results drop constraint if exists results_mark_check;
alter table deckel.results add constraint results_mark_check check (mark in ('luege','spuer','fahrer','strafe','spiel','glueck'));

-- Picolo zaehlt als gespielt, sobald die zehnte Karte liegt. So zaehlt auch ein Stapel, den niemand zu Ende spielt.
create or replace function deckel.cards_played() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid := gen_random_uuid();
begin
  insert into deckel.results (ref, player_id, group_id, game, mark)
    select r, player_id, new.group_id, 'picolo', 'spiel' from deckel.cards_players where group_id = new.group_id and not gone;
  return null;
exception when others then return null;       -- Abzeichen duerfen nie ein Spiel aufhalten
end $$;
drop trigger if exists cards_played on deckel.cards;
create trigger cards_played after update on deckel.cards for each row
  when (new.phase = 'karte' and new.pos = 9 and old.pos <> 9) execute function deckel.cards_played();

-- Alle vier Fragen der Busfahrt richtig, ohne einen einzigen Fehler
create or replace function deckel.bus_lucky() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into deckel.results (ref, player_id, group_id, game, mark) values (gen_random_uuid(), new.driver, new.group_id, 'bus', 'glueck');
  return null;
exception when others then return null;
end $$;
drop trigger if exists bus_lucky on deckel.bus;
create trigger bus_lucky after update on deckel.bus for each row
  when (old.phase = 'bus' and new.phase = 'ende' and new.pos = 4 and new.fails = 0) execute function deckel.bus_lucky();

-- Wie in update-siege.sql, dazu meldet Picolo an einem Handy jetzt auch die gespielte Partie
create or replace function public.deckel_result(p_token text, p_id uuid, p_game text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_game is null or p_game not in ('luegner','picolo') or p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bus_zug'; end if;
  if jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'bus_zug'; end if;
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select distinct on (p.id) p_id, p.id, m.group_id, p_game, case when p_game = 'luegner' then coalesce((x ->> 'win')::boolean, false) end,
    case when p_game = 'picolo' then case when x ->> 'mark' = 'spiel' then 'spiel' else 'strafe' end when x ->> 'mark' in ('luege','spuer') then x ->> 'mark' end
  from jsonb_array_elements(p_rows) x join deckel.players p on p.group_id = m.group_id and p.name = x ->> 'name'
  on conflict do nothing;
end $$;

-- Die Zaehler fuer alle in der Runde, immer ueber die ganze Zeit. Jeder Eintrag hatte ein Foto, auch wenn es nach 30 Tagen geloescht ist.
create or replace function public.deckel_milestones(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(p.id, coalesce(d.x, '{}') || coalesce(r.x, '{}')) from deckel.players p
    left join (select player_id, jsonb_build_object('bilder', count(*), 'drinks', count(*) filter (where kind <> 'wasser')) x
      from deckel.drinks where group_id = m.group_id group by player_id) d on d.player_id = p.id
    left join (select player_id, jsonb_build_object(
        'luegner', count(*) filter (where game = 'luegner' and win is not null), 'bus', count(*) filter (where game = 'bus' and win is not null),
        'picolo', count(*) filter (where mark = 'spiel'), 'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
        'fahrer', count(*) filter (where mark = 'fahrer'), 'glueck', count(*) filter (where mark = 'glueck')) x
      from deckel.results where group_id = m.group_id group by player_id) r on r.player_id = p.id
    where p.group_id = m.group_id), '{}');
end $$;

revoke all on function deckel.cards_played() from public;
revoke all on function deckel.bus_lucky() from public;
revoke all on function public.deckel_result(text, uuid, text, jsonb) from public;
revoke all on function public.deckel_milestones(text) from public;
grant execute on function public.deckel_result(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.deckel_milestones(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
