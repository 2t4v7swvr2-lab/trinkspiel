-- Team-Abend: Wer im Siegerteam ist oder die meisten Punkte von allen hat, bekommt seine eigenen Punkte des Abends zusaetzlich als Chips fuers Casino.
-- Die Punkte in der Rangliste bleiben. Kann gefahrlos mehrfach laufen. Braucht update-team.sql, update-casino.sql und pg_cron.
-- chips: null = noch nicht abgerechnet, sonst {Spieler: Chips}. Abende, die beim ersten Lauf schon vorbei sind, gehen leer aus.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'deckel' and table_name = 'teams' and column_name = 'chips') then
    alter table deckel.teams add column chips jsonb;
    update deckel.teams set chips = '{}' where least(ended_at, until) <= now();
  end if;
end $$;

-- Rechnet einen beendeten Team-Abend genau einmal ab. Gleiche Punkte wie in der App: Getraenke plus 3 je Spielsieg.
-- Teilen sich mehrere, aber nicht alle Teams den ersten Platz, bekommen sie alle ihre Chips. Haben alle gleich viel, hat kein Team gewonnen.
-- Wer die meisten Punkte von allen hat, bekommt seine immer als Chips, auch im Verliererteam und bei Gleichstand (einmal, nie doppelt).
-- Reihenfolge der Sperren wie im Casino: erst die Casino-Sperre der Runde, dann alles andere.
create or replace function deckel.team_lohn(p_team uuid) returns void
language plpgsql set search_path = '' as $$
declare t deckel.teams; wer record; aus jsonb;
begin
  select * into t from deckel.teams where id = p_team;
  if t.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('casino' || t.group_id::text, 0));
  select * into t from deckel.teams where id = p_team and chips is null and least(ended_at, until) <= now() for update;
  if t.id is null then return; end if;
  with p as (
    select x.player_id, x.side,
      (select coalesce(sum(d.points), 0) from deckel.drinks d where d.player_id = x.player_id and d.created_at >= x.since and d.created_at <= least(t.ended_at, t.until))
      + 3 * (select count(*) from deckel.results r where r.player_id = x.player_id and r.win and r.at >= x.since and r.at <= least(t.ended_at, t.until)) n
    from deckel.team_players x where x.team_id = t.id),
  s as (select z.side, coalesce(sum(p.n), 0) n from generate_series(0, t.teams - 1) z (side) left join p on p.side = z.side group by z.side)
  select coalesce(jsonb_object_agg(p.player_id, p.n), '{}') into aus from p join s on s.side = p.side
    where p.n > 0 and ((s.n = (select max(n) from s) and exists (select 1 from s x where x.n < s.n)) or p.n = (select max(n) from p));
  for wer in select key::uuid id, value::bigint n from jsonb_each_text(aus) loop
    perform deckel.casino_auf(t.group_id, wer.id);
    perform deckel.casino_gib(wer.id, wer.n);
  end loop;
  update deckel.teams set chips = aus where id = t.id;
  if aus <> '{}' then update deckel.casino set v = nextval('deckel.casino_v') where group_id = t.group_id; end if;
end $$;

-- Fuer die Abende, die von selbst um 6 Uhr enden
create or replace function deckel.team_lohn_alle() returns void
language plpgsql set search_path = '' as $$
declare x uuid;
begin
  for x in select id from deckel.teams where chips is null and least(ended_at, until) <= now() order by group_id, started_at loop
    perform deckel.team_lohn(x);
  end loop;
end $$;

-- wie in update-team.sql, dazu die Chips
create or replace function deckel.team_view(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'draw', t.draw, 'host', t.host, 'win', 3, 'teams', t.teams, 'start', t.started_at,
    'end', case when t.stop <= now() then t.stop end, 'chips', t.chips,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'side', p.side,
        'pts', (select coalesce(sum(d.points), 0) from deckel.drinks d where d.player_id = p.player_id and d.created_at >= p.since and d.created_at <= t.stop),
        'wins', (select count(*) from deckel.results r where r.player_id = p.player_id and r.win and r.at >= p.since and r.at <= t.stop))
      order by p.since, md5(p.player_id::text || t.draw)) from deckel.team_players p where p.team_id = t.id), '[]'))
  from (select x.*, least(x.ended_at, x.until) stop from deckel.teams x where x.group_id = p_group order by x.started_at desc limit 1) t
  where t.stop > now() - interval '12 hours';
$$;

create or replace function public.deckel_team_do(p_token text, p_do text, p_arg text, p_teams int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t deckel.teams; who uuid[]; flip int := floor(random() * 60); x uuid; a int;
begin
  if p_do = 'aus' then perform pg_advisory_xact_lock(hashtextextended('casino' || m.group_id::text, 0)); end if;      -- vor der Sperre der Runde, wie im Casino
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
    perform deckel.team_lohn(t.id);
  end if;
  return deckel.team_view(m.group_id);
end $$;

revoke all on function deckel.team_lohn(uuid) from public;
revoke all on function deckel.team_lohn_alle() from public;
revoke all on function deckel.team_view(uuid) from public;
revoke all on function public.deckel_team_do(text, text, text, int) from public;
grant execute on function public.deckel_team_do(text, text, text, int) to anon, authenticated;
-- 6 Uhr in Berlin ist 4 Uhr (Sommer) oder 5 Uhr (Winter) UTC
select cron.schedule('deckel-team-chips', '0,1,5 4,5 * * *', 'select deckel.team_lohn_alle()');
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
