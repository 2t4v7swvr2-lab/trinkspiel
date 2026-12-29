-- Dart-Rangliste: Siege und Niederlagen, nur Spiele gegen andere aus der Runde (zwei Handys oder ein gemeinsames).
-- Ueben, Bot und Dartzaehler zaehlen nicht. Braucht update-dart.sql. Kann gefahrlos mehrfach laufen, vorhandene Daten bleiben.
create table if not exists deckel.dart_result (
  id uuid primary key,                        -- Kennung des Spiels, damit es nur einmal zaehlt
  group_id uuid not null references deckel.groups on delete cascade,
  winner uuid not null references deckel.players on delete cascade,
  loser uuid not null references deckel.players on delete cascade,
  created_at timestamptz not null default now(),
  check (winner <> loser)
);
create index if not exists dart_result_group on deckel.dart_result (group_id);
create index if not exists dart_result_winner on deckel.dart_result (winner);
create index if not exists dart_result_loser on deckel.dart_result (loser);
alter table deckel.dart_result enable row level security;

-- Wie in update-dart.sql, dazu wird das Ergebnis gemerkt
create or replace function public.deckel_dart_do(p_token text, p_do text, p_id uuid default null, p_player uuid default null, p_da boolean default true,
  p_step int default null, p_x float8 default null, p_y float8 default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); d deckel.dart; o deckel.dart; i int; f int[]; p int; r int; s int; over boolean; wins boolean;
begin
  -- Alles in einer Runde nacheinander, sonst koennten zwei Einladungen gleichzeitig ueber Kreuz laufen
  perform pg_advisory_xact_lock(hashtextextended('dart' || m.group_id::text, 0));
  delete from deckel.dart where group_id = m.group_id and changed_at < now() - interval '3 hours';

  if p_do = 'fordern' then
    if p_player is null or p_player = m.id or not exists (select 1 from deckel.players where id = p_player and group_id = m.group_id) then raise exception 'dart_wer'; end if;
    o := deckel.dart_of(p_player);
    if o.phase = 'spiel' and m.id not in (o.a, o.b) then raise exception 'dart_besetzt'; end if;
    -- Beide laden sich gegenseitig ein: dann geht es sofort los
    select * into d from deckel.dart where a = p_player and b = m.id and phase = 'offen' and changed_at > now() - interval '30 minutes' order by changed_at desc limit 1;
    if d.id is not null then
      delete from deckel.dart where a = m.id or (b = m.id and phase <> 'offen');
      update deckel.dart set phase = 'spiel', v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
      return deckel.dart_view(m.id);
    end if;
    delete from deckel.dart where a = m.id or (b = m.id and phase <> 'offen');
    insert into deckel.dart (group_id, a, b, da) values (m.group_id, m.id, p_player, coalesce(p_da, true));
    return deckel.dart_view(m.id);
  end if;

  select * into d from deckel.dart where id = p_id and m.id in (a, b) for update;
  if d.id is null then return deckel.dart_view(m.id); end if;                 -- schon vorbei: den neuen Stand zeigen
  i := case when d.a = m.id then 1 else 2 end;

  if p_do = 'weg' then
    -- Wer ein laufendes Spiel aufgibt, verliert. Vor dem ersten Pfeil zaehlt es nicht.
    if d.phase = 'spiel' and d.step > 0 then
      insert into deckel.dart_result (id, group_id, winner, loser) values (d.id, d.group_id, case when i = 1 then d.b else d.a end, m.id) on conflict (id) do nothing;
    end if;
    delete from deckel.dart where id = d.id;

  elsif p_do = 'annehmen' then
    if d.phase <> 'offen' or i = 1 then return deckel.dart_view(m.id); end if;
    o := deckel.dart_of(d.a);
    if o.phase = 'spiel' then raise exception 'dart_besetzt'; end if;
    delete from deckel.dart where id <> d.id and (a = m.id or (b = m.id and phase <> 'offen'));
    update deckel.dart set phase = 'spiel', v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;

  elsif p_do = 'revanche' then
    if d.phase <> 'ende' then return deckel.dart_view(m.id); end if;
    o := deckel.dart_of(case when i = 1 then d.b else d.a end);
    if o.phase = 'spiel' then raise exception 'dart_besetzt'; end if;
    -- Neue Einladung an dieselbe Person, es faengt an, wer zuletzt nicht angefangen hat
    delete from deckel.dart where id = d.id or a = m.id;
    insert into deckel.dart (group_id, a, b, da, first, turn) values (m.group_id, m.id, case when i = 1 then d.b else d.a end, d.da,
      case when (d.first = 1) = (i = 1) then 2 else 1 end, case when (d.first = 1) = (i = 1) then 2 else 1 end);

  elsif p_do = 'wurf' then
    if d.phase <> 'spiel' or p_step is distinct from d.step then return deckel.dart_view(m.id); end if;     -- schon gemeldet
    if d.turn <> i then raise exception 'bus_warten'; end if;
    if p_x is null or p_y is null or not (abs(p_x) < 3000 and abs(p_y) < 3000) then raise exception 'bus_zug'; end if;
    f := deckel.dart_field(p_x, p_y); p := f[1] * f[2]; r := d.rest[i] - p;
    wins := r = 0 and (not d.da or f[2] = 2);
    over := not wins and r < case when d.da then 2 else 1 end;
    s := d.before - d.rest[i];                                                 -- Punkte dieser Aufnahme vor diesem Pfeil
    d.visit := d.visit || jsonb_build_array(jsonb_build_array(p_x, p_y));
    d.last := d.last || jsonb_build_array(jsonb_build_array(d.step + 1, p_x, p_y));
    if jsonb_array_length(d.last) > 12 then d.last := d.last - 0; end if;
    d.darts[i] := d.darts[i] + 1; d.step := d.step + 1;
    if over then d.rest[i] := d.before; d.points[i] := d.points[i] - s;
    else d.rest[i] := r; d.points[i] := d.points[i] + p; d.high[i] := greatest(d.high[i], s + p); end if;
    if wins then d.phase := 'ende'; d.winner := i;
      insert into deckel.dart_result (id, group_id, winner, loser) values (d.id, d.group_id, m.id, case when i = 1 then d.b else d.a end) on conflict (id) do nothing;
    elsif over or jsonb_array_length(d.visit) = 3 then d.turn := 3 - i; d.visit := '[]'; d.before := d.rest[3 - i]; end if;
    update deckel.dart set phase = d.phase, winner = d.winner, turn = d.turn, step = d.step, rest = d.rest, points = d.points, darts = d.darts, high = d.high,
      before = d.before, visit = d.visit, last = d.last, v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
  else raise exception 'bus_zug';
  end if;
  return deckel.dart_view(m.id);
end $$;

-- Ergebnis von einem gemeinsamen Handy. Nur wer selbst mitgespielt hat, darf es melden.
create or replace function public.deckel_dart_result(p_token text, p_id uuid, p_winner uuid, p_loser uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_winner is null or p_loser is null or p_winner = p_loser or m.id not in (p_winner, p_loser)
    or (select count(*) from deckel.players where id in (p_winner, p_loser) and group_id = m.group_id) <> 2 then raise exception 'bus_zug'; end if;
  insert into deckel.dart_result (id, group_id, winner, loser) values (p_id, m.group_id, p_winner, p_loser) on conflict (id) do nothing;
end $$;

-- Siege (s) und Niederlagen (n) je Person (p), nur wer schon gespielt hat
create or replace function public.deckel_dart_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('p', x.p, 's', x.s, 'n', x.n)) from (
    select y.p, count(*) filter (where y.w) s, count(*) filter (where not y.w) n from (
      select winner p, true w from deckel.dart_result where group_id = m.group_id
      union all select loser, false from deckel.dart_result where group_id = m.group_id) y group by y.p) x), '[]');
end $$;

-- Gerade erst beendete Spiele von vor dieser Aenderung nachtragen
insert into deckel.dart_result (id, group_id, winner, loser)
  select id, group_id, case winner when 1 then a else b end, case winner when 1 then b else a end from deckel.dart where phase = 'ende' and winner is not null
  on conflict (id) do nothing;

revoke all on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) from public;
revoke all on function public.deckel_dart_result(text, uuid, uuid, uuid) from public;
revoke all on function public.deckel_dart_list(text) from public;
grant execute on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) to anon, authenticated;
grant execute on function public.deckel_dart_result(text, uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.deckel_dart_list(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
