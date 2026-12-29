-- Spiel "Dart": 1 gegen 1, jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Ueben, Bot, ein gemeinsames Handy und der Dartzaehler brauchen die Datenbank nicht.
create sequence if not exists deckel.dart_v;
create table if not exists deckel.dart (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references deckel.groups on delete cascade,
  a uuid not null references deckel.players on delete cascade,        -- hat herausgefordert
  b uuid not null references deckel.players on delete cascade,
  v bigint not null default nextval('deckel.dart_v'),                 -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'offen' check (phase in ('offen','spiel','ende')),
  da boolean not null default true,           -- Doppelaus
  first int not null default 1 check (first in (1,2)),                -- wer anfaengt: 1 = a, 2 = b
  turn int not null default 1 check (turn in (1,2)),
  step int not null default 0,                -- so viele Pfeile sind geworfen, schuetzt vor doppeltem Melden
  rest int[] not null default '{501,501}',
  points int[] not null default '{0,0}',
  darts int[] not null default '{0,0}',
  high int[] not null default '{0,0}',
  before int not null default 501,            -- Rest vor dieser Aufnahme, dahin geht es beim Ueberwerfen zurueck
  visit jsonb not null default '[]',          -- Pfeile dieser Aufnahme [[x, y], ...] in mm, Mitte der Scheibe = 0,0, y nach unten
  last jsonb not null default '[]',           -- die letzten 12 Pfeile [[Nummer, x, y], ...], damit das andere Handy sie zeigen kann
  winner int check (winner in (1,2)),
  changed_at timestamptz not null default now(),
  check (a <> b)
);
create index if not exists dart_a on deckel.dart (a);
create index if not exists dart_b on deckel.dart (b);
create index if not exists dart_group on deckel.dart (group_id);
alter table deckel.dart enable row level security;

-- Zahl und Faktor des getroffenen Feldes, gleiche Masse wie in dart.js
create or replace function deckel.dart_field(x float8, y float8) returns int[]
language sql immutable set search_path = '' as $$
  select case when r <= 7.5 then array[25,2] when r <= 17 then array[25,1] when r > 170 then array[0,0]
    else array[(array[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5])[floor(w / 18)::int % 20 + 1], case when r >= 160 then 2 when r between 97 and 107 then 3 else 1 end] end
  from (select sqrt(x * x + y * y) r, case when g < 360 then g else g - 360 end w from (select degrees(atan2(x, -y)) + 9 + case when degrees(atan2(x, -y)) + 9 < 0 then 360 else 0 end g) q) p
$$;

-- Das Spiel, das eine Person gerade angeht: ein laufendes zuerst, sonst die neueste Einladung oder das letzte Ergebnis
create or replace function deckel.dart_of(p_player uuid) returns deckel.dart
language sql stable set search_path = '' as $$
  select d from deckel.dart d where p_player in (d.a, d.b)
    and d.changed_at > now() - case d.phase when 'spiel' then interval '3 hours' else interval '30 minutes' end
  order by d.phase <> 'spiel', d.phase = 'ende', d.changed_at desc limit 1
$$;

create or replace function deckel.dart_view(p_player uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select jsonb_build_object('v', d.v, 'id', d.id, 'phase', d.phase, 'a', d.a, 'b', d.b, 'da', d.da, 'turn', d.turn, 'first', d.first, 'step', d.step,
    'rest', d.rest, 'points', d.points, 'darts', d.darts, 'high', d.high, 'before', d.before, 'visit', d.visit, 'last', d.last, 'winner', d.winner,
    'age', floor(extract(epoch from now() - d.changed_at))) from deckel.dart_of(p_player) d where d.id is not null), '{"v":0,"phase":"aus"}')
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_dart(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); r jsonb := deckel.dart_view(m.id);
begin
  return case when (r->>'v')::bigint = p_v then null else r end;
end $$;

-- fordern (p_player, p_da), annehmen, weg (absagen, ablehnen, aufgeben), wurf (p_step, p_x, p_y), revanche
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
    elsif over or jsonb_array_length(d.visit) = 3 then d.turn := 3 - i; d.visit := '[]'; d.before := d.rest[3 - i]; end if;
    update deckel.dart set phase = d.phase, winner = d.winner, turn = d.turn, step = d.step, rest = d.rest, points = d.points, darts = d.darts, high = d.high,
      before = d.before, visit = d.visit, last = d.last, v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
  else raise exception 'bus_zug';
  end if;
  return deckel.dart_view(m.id);
end $$;

-- deckel_poll wie in update-tempo.sql, dazu das Dartspiel
create or replace function public.deckel_poll(p_token text, p_since timestamptz default null, p_version bigint default 0, p_v jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; t jsonb := public.deckel_team(p_token); h text := md5(coalesce(t::text, ''));
begin
  select coalesce(jsonb_object_agg(x.k, x.v), '{}') into r from (values
    ('state', public.deckel_state(p_token, p_since, p_version)),
    ('bus',   public.deckel_bus(p_token, coalesce((p_v->>'bus')::bigint, -1))),
    ('liar',  public.deckel_liar(p_token, coalesce((p_v->>'liar')::bigint, -1))),
    ('cards', public.deckel_cards(p_token, coalesce((p_v->>'cards')::bigint, -1))),
    ('horse', public.deckel_horse(p_token, coalesce((p_v->>'horse')::bigint, -1))),
    ('dice',  public.deckel_dice(p_token, coalesce((p_v->>'dice')::bigint, -1))),
    ('pyra',  public.deckel_pyra(p_token, coalesce((p_v->>'pyra')::bigint, -1))),
    ('dart',  public.deckel_dart(p_token, coalesce((p_v->>'dart')::bigint, -1)))) x(k, v) where x.v is not null;
  -- Der Team-Abend hat keine eigene Nummer und kann auch leer sein, deshalb der Vergleich ueber die Pruefsumme
  if h is distinct from p_v->>'team' then r := r || jsonb_build_object('team', t, 'teamv', h); end if;
  return r;
end $$;

revoke all on function deckel.dart_field(float8, float8) from public;
revoke all on function deckel.dart_of(uuid) from public;
revoke all on function deckel.dart_view(uuid) from public;
revoke all on function public.deckel_dart(text, bigint) from public;
revoke all on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) from public;
revoke all on function public.deckel_poll(text, timestamptz, bigint, jsonb) from public;
grant execute on function public.deckel_dart(text, bigint) to anon, authenticated;
grant execute on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) to anon, authenticated;
grant execute on function public.deckel_poll(text, timestamptz, bigint, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
