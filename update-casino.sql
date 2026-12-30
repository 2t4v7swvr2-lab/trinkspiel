-- Casino: Poker, Roulette, Blackjack, Slots und Shop. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Chips, Karten und Zufall gibt es nur hier. Jeder Tisch fuehrt ein Protokoll der laufenden Runde (log), die Handys spielen es nach.
-- Karte = Zahl von 0 bis 51: % 13 ist der Wert (0 = Zwei, 12 = Ass), / 13 die Farbe. Regeln wie in gambeln-kern.js.
create sequence if not exists deckel.casino_v;
create table if not exists deckel.casino (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default nextval('deckel.casino_v'),
  jack int not null default 500,              -- der Jackpot am Automaten, einer fuer die ganze Runde
  zug int not null default 0,
  licht uuid references deckel.players on delete set null,
  licht_bis timestamptz
);
create table if not exists deckel.casino_konto (
  player_id uuid primary key references deckel.players on delete cascade,
  group_id uuid not null references deckel.groups on delete cascade,
  chips bigint not null default 100 check (chips >= 0),
  monat int not null,                         -- bis zu diesem Monat sind die 100 Chips schon gutgeschrieben (Jahr * 12 + Monat)
  hab jsonb not null default '{}',            -- gekaufte Sachen {ware: 1}
  traegt jsonb not null default '{}',         -- was davon an ist {kopf, rahmen, titel, goldname, karten, foto, konfetti}
  fleck_bis timestamptz, spitz text, spitz_bis timestamptz,
  zug int not null default 0, letzter jsonb   -- der letzte Zug am Automaten, falls die Antwort verloren geht
);
create index if not exists casino_konto_group on deckel.casino_konto (group_id);
create table if not exists deckel.casino_kasten (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references deckel.groups on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  at timestamptz not null default now()
);
create index if not exists casino_kasten_group on deckel.casino_kasten (group_id, at);
create index if not exists casino_kasten_player on deckel.casino_kasten (player_id);
create table if not exists deckel.casino_tisch (
  group_id uuid not null references deckel.groups on delete cascade,
  spiel text not null,                        -- poker, roulette, black oder solo-<Spieler> (Blackjack allein)
  v bigint not null default nextval('deckel.casino_v'),
  runde int not null default 0,
  phase text not null default 'lobby' check (phase in ('lobby','setzen','spiel','pause')),
  log jsonb not null default '[]',
  deck int[] not null default '{}', mitte int[] not null default '{}',      -- Stapel; Karten in der Mitte oder der Bank
  geber int not null default -1, hoch bigint not null default 0, schritt bigint not null default 0,
  zug int not null default -1, strasse int not null default 0, sb int not null default 1, nr int not null default 0,
  frist timestamptz, changed_at timestamptz not null default now(),
  primary key (group_id, spiel)
);
create table if not exists deckel.casino_sitz (
  group_id uuid not null, spiel text not null,
  player_id uuid not null references deckel.players on delete cascade,
  platz int not null,                         -- in der Runde 0, 1, 2 ...; wer wartet, hat eine hohe Nummer
  wartet boolean not null default true,       -- spielt erst ab der naechsten Runde mit
  geht boolean not null default false,        -- ist aufgestanden, bleibt bis zum Ende der Runde stehen
  stack bigint not null default 0,            -- Chips auf dem Pokertisch
  karten int[] not null default '{}',
  einsatz bigint not null default 0, gesamt bigint not null default 0,
  raus boolean not null default false, dran boolean not null default false,
  bereit boolean not null default false, faul int not null default 0,       -- so oft hintereinander nicht reagiert
  wette jsonb not null default '{}',
  primary key (group_id, spiel, player_id),
  foreign key (group_id, spiel) references deckel.casino_tisch on delete cascade
);
create index if not exists casino_sitz_player on deckel.casino_sitz (player_id);
alter table deckel.casino enable row level security;
alter table deckel.casino_konto enable row level security;
alter table deckel.casino_kasten enable row level security;
alter table deckel.casino_tisch enable row level security;
alter table deckel.casino_sitz enable row level security;

-- ---------- Regeln ----------
create or replace function deckel.casino_monat() returns int language sql stable set search_path = '' as
$$ select (extract(year from now() at time zone 'Europe/Berlin') * 12 + extract(month from now() at time zone 'Europe/Berlin'))::int $$;

create or replace function deckel.casino_stapel() returns int[] language sql volatile set search_path = '' as
$$ select array_agg(x order by gen_random_uuid()) from generate_series(0, 51) x $$;

create or replace function deckel.casino_zufall(n int) returns int language sql volatile set search_path = '' as
$$ select (('x' || substr(md5(gen_random_uuid()::text), 1, 12))::bit(48)::bigint % n)::int $$;

-- Hoechste Karte einer Strasse, -1 ohne. m[1] = Zwei ... m[13] = Ass
create or replace function deckel.casino_strasse(m int[]) returns int language plpgsql immutable set search_path = '' as $$
begin
  for h in reverse 13..5 loop
    if m[h] > 0 and m[h-1] > 0 and m[h-2] > 0 and m[h-3] > 0 and m[h-4] > 0 then return h - 1; end if;
  end loop;
  return case when m[13] > 0 and m[1] > 0 and m[2] > 0 and m[3] > 0 and m[4] > 0 then 3 else -1 end;
end $$;

-- Wert der besten fuenf aus sieben Karten als eine Zahl, groesser ist besser
create or replace function deckel.casino_wert(k int[]) returns bigint language plpgsql immutable set search_path = '' as $$
declare z int[] := array_fill(0, array[13]); f int[] := array_fill(0, array[4]); m int[]; s int; h int; a int[]; w int[]; g int[]; r bigint := 0; x int;
begin
  foreach x in array k loop z[x % 13 + 1] := z[x % 13 + 1] + 1; f[x / 13 + 1] := f[x / 13 + 1] + 1; end loop;
  s := (select i from generate_series(1, 4) i where f[i] >= 5 limit 1);
  if s is not null then
    m := array_fill(0, array[13]); foreach x in array k loop if x / 13 + 1 = s then m[x % 13 + 1] := 1; end if; end loop;
    h := deckel.casino_strasse(m); if h >= 0 then a := array[8, h]; end if;
  end if;
  if a is null then
    -- Werte, haeufigste zuerst, dann hoechste zuerst
    select array_agg(i - 1 order by z[i] desc, i desc), array_agg(z[i] order by z[i] desc, i desc) into w, g from generate_series(1, 13) i where z[i] > 0;
    h := deckel.casino_strasse(z);
    if g[1] = 4 then a := array[7, w[1]] || (select max(e) from unnest(w[2:]) e);
    elsif g[1] = 3 and g[2] >= 2 then a := array[6, w[1], w[2]];
    elsif s is not null then a := array[5] || (select array_agg(i - 1 order by i desc) from (select i from generate_series(1, 13) i where m[i] > 0 order by i desc limit 5) q);
    elsif h >= 0 then a := array[4, h];
    elsif g[1] = 3 then a := array[3] || w[1:3];
    elsif g[1] = 2 and g[2] = 2 then a := array[2, w[1], w[2]] || (select max(e) from unnest(w[3:]) e);
    elsif g[1] = 2 then a := array[1] || w[1:4];
    else a := array[0] || w[1:5]; end if;
  end if;
  for i in 1..6 loop r := r * 13 + coalesce(a[i], 0); end loop;
  return r;
end $$;

-- Blackjack: {Punkte, 1 = ein Ass zaehlt als 11}
create or replace function deckel.casino_bj(k int[]) returns int[] language plpgsql immutable set search_path = '' as $$
declare s int := 0; a int := 0; x int;
begin
  foreach x in array k loop if x % 13 = 12 then a := a + 1; s := s + 11; else s := s + least(10, x % 13 + 2); end if; end loop;
  while s > 21 and a > 0 loop s := s - 10; a := a - 1; end loop;
  return array[s, case when a > 0 then 1 else 0 end];
end $$;

-- Roulette: was das Feld zahlt, wenn es bei Zahl n gewinnt (37 = 00, 38 = Krug), 0 = verloren, null = gibt es nicht
create or replace function deckel.casino_feld(f text, n int) returns int language sql immutable set search_path = '' as $$
  select case when f ~ '^n([0-9]|[12][0-9]|3[0-7])$' then case when substr(f, 2)::int = n then 35 else 0 end
    when f in ('d1','d2','d3') then case when n between 1 and 36 and (n - 1) / 12 + 1 = substr(f, 2)::int then 2 else 0 end
    when f in ('s1','s2','s3') then case when n between 1 and 36 and (n - 1) % 3 + 1 = substr(f, 2)::int then 2 else 0 end
    when f in ('rot','schwarz','gerade','ungerade','tief','hoch') then case when n between 1 and 36 and case f
      when 'rot' then n in (1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36) when 'schwarz' then n not in (1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36)
      when 'gerade' then n % 2 = 0 when 'ungerade' then n % 2 = 1 when 'tief' then n < 19 else n > 18 end then 1 else 0 end end
$$;

-- Shop: Art und Preis, gleich wie WARE in gambeln-kern.js
create or replace function deckel.casino_ware(w text, out art text, out preis int) language sql immutable set search_path = '' as $$
  select a, p from (values ('zylinder','kopf',400), ('hoerner','kopf',450), ('schein','kopf',500), ('krone','kopf',900), ('neon','rahmen',700), ('feuer','rahmen',1200), ('gold','rahmen',1500),
    ('goldname','an',800), ('titel','titel',1000), ('konfetti','an',550), ('karten','an',600), ('foto','an',650), ('tomate','streich',150), ('licht','streich',250), ('spitz','streich',300)) x(n, a, p) where n = w
$$;

-- ---------- Konten ----------
-- Die 100 Chips je Monat rechnet jede Abfrage dazu, gebucht werden sie beim naechsten Spielzug
create or replace function deckel.casino_hat(k deckel.casino_konto) returns bigint language sql stable set search_path = '' as
$$ select k.chips + 100 * greatest(0, deckel.casino_monat() - k.monat) $$;

create or replace function deckel.casino_auf(p_group uuid, p_player uuid) returns deckel.casino_konto language plpgsql set search_path = '' as $$
declare k deckel.casino_konto;
begin
  insert into deckel.casino (group_id) values (p_group) on conflict do nothing;
  insert into deckel.casino_konto (player_id, group_id, monat) values (p_player, p_group, deckel.casino_monat()) on conflict do nothing;
  update deckel.casino_konto x set chips = deckel.casino_hat(x), monat = greatest(x.monat, deckel.casino_monat()) where player_id = p_player returning * into k;
  return k;
end $$;

create or replace function deckel.casino_gib(p_player uuid, n bigint) returns void language sql set search_path = '' as
$$ update deckel.casino_konto set chips = chips + n where player_id = p_player $$;

create or replace function deckel.casino_log(p_group uuid, p_spiel text, e jsonb) returns void language sql set search_path = '' as
$$ update deckel.casino_tisch set log = log || jsonb_build_array(e) where group_id = p_group and spiel = p_spiel $$;

-- ---------- Was ein Handy sieht ----------
-- Ein Tisch: nie fremde Karten, nie der Stapel, nie die verdeckte Karte der Bank
create or replace function deckel.casino_sicht(p_group uuid, p_spiel text, p_me uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select jsonb_build_object('spiel', p_spiel, 'v', t.v, 'phase', t.phase, 'runde', t.runde, 'log', t.log,
    'rest', extract(epoch from t.frist - now()), 'alt', extract(epoch from now() - t.changed_at),
    'sitze', coalesce((select jsonb_agg(jsonb_build_object('id', s.player_id, 'wartet', s.wartet, 'bereit', s.bereit, 'geht', s.geht) order by s.platz) from deckel.casino_sitz s
      where s.group_id = t.group_id and s.spiel = t.spiel and not s.geht), '[]'),
    'hand', (select to_jsonb(s.karten) from deckel.casino_sitz s where s.group_id = t.group_id and s.spiel = t.spiel and s.player_id = p_me and p_spiel = 'poker'),
    'chips', (select deckel.casino_hat(k) from deckel.casino_konto k where k.player_id = p_me))
    from deckel.casino_tisch t where t.group_id = p_group and t.spiel = p_spiel),
    jsonb_build_object('spiel', p_spiel, 'v', 0, 'phase', 'aus', 'runde', 0, 'log', '[]'::jsonb, 'sitze', '[]'::jsonb))
$$;

-- Die ganze Runde: Chips, was alle tragen, Streiche, Tische
create or replace function deckel.casino_alle(p_group uuid, p_me uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('v', coalesce(c.v, 0) * 100 + deckel.casino_monat() % 100, 'jack', coalesce(c.jack, 500), 'zug', coalesce(m.zug, 0), 'hab', coalesce(m.hab, '{}'), 'konto', coalesce(deckel.casino_hat(m), 100),
    'licht', case when c.licht_bis > now() then jsonb_build_object('id', c.licht, 'rest', extract(epoch from c.licht_bis - now())) end,
    'kasten', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'player', x.player_id, 'at', x.at) order by x.at desc) from deckel.casino_kasten x where x.group_id = p_group and (x.player_id = p_me or x.at > now() - interval '7 days')), '[]'),
    'leute', coalesce((select jsonb_object_agg(p.id, jsonb_build_object('c', coalesce(deckel.casino_hat(k), 100)
          + coalesce((select sum(s.stack + case when t.phase = 'spiel' then s.gesamt else 0 end) from deckel.casino_sitz s join deckel.casino_tisch t using (group_id, spiel) where s.player_id = p.id and s.spiel = 'poker'), 0),
        't', coalesce(k.traegt, '{}')) || case when k.fleck_bis > now() then jsonb_build_object('f', extract(epoch from k.fleck_bis - now())) else '{}' end
          || case when k.spitz_bis > now() then jsonb_build_object('s', k.spitz, 'sr', extract(epoch from k.spitz_bis - now())) else '{}' end)
      from deckel.players p left join deckel.casino_konto k on k.player_id = p.id where p.group_id = p_group), '{}'),
    'tische', coalesce((select jsonb_object_agg(t.spiel, jsonb_build_object('phase', t.phase, 'da', (select jsonb_agg(s.player_id order by s.platz) from deckel.casino_sitz s where s.group_id = t.group_id and s.spiel = t.spiel and not s.geht)))
      from deckel.casino_tisch t where t.group_id = p_group and t.changed_at > now() - interval '10 minutes' and (t.spiel not like 'solo%' or t.spiel = 'solo-' || p_me)
        and exists (select 1 from deckel.casino_sitz s where s.group_id = t.group_id and s.spiel = t.spiel and not s.geht)), '{}'))
  from (select 1) e left join deckel.casino c on c.group_id = p_group left join deckel.casino_konto m on m.player_id = p_me
$$;

-- ---------- Tische ----------
-- Bricht eine Runde ab: Jeder bekommt zurueck, was er in dieser Runde gesetzt hat
create or replace function deckel.casino_abbruch(p_group uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch;
begin
  select * into t from deckel.casino_tisch where group_id = p_group and spiel = p_spiel;
  if t.phase in ('setzen','spiel') then
    if p_spiel = 'poker' then update deckel.casino_sitz set stack = stack + gesamt where group_id = p_group and spiel = p_spiel;
    else update deckel.casino_konto k set chips = k.chips + s.einsatz from deckel.casino_sitz s where s.group_id = p_group and s.spiel = p_spiel and k.player_id = s.player_id and (not s.geht or p_spiel = 'roulette'); end if;
  end if;
  update deckel.casino_konto k set chips = k.chips + s.stack from deckel.casino_sitz s where s.group_id = p_group and s.spiel = p_spiel and k.player_id = s.player_id and s.stack > 0;
  delete from deckel.casino_tisch where group_id = p_group and spiel = p_spiel;
end $$;

-- Verlassene Tische: nach zehn Minuten ohne Zug geht alles zurueck
create or replace function deckel.casino_putzen(p_group uuid) returns void language plpgsql set search_path = '' as $$
declare s text;
begin
  for s in select spiel from deckel.casino_tisch t where group_id = p_group and (changed_at < now() - interval '10 minutes' or not exists (select 1 from deckel.casino_sitz x where x.group_id = t.group_id and x.spiel = t.spiel and not x.geht)) loop
    perform deckel.casino_abbruch(p_group, s); end loop;
end $$;

-- Pott samt Nebenpoetten aufteilen, das Haus nimmt sich 10 Prozent von allem, worum gespielt wurde
create or replace function deckel.casino_poker_ende(g uuid) returns void language plpgsql set search_path = '' as $$
declare
  t deckel.casino_tisch; ids uuid[]; n bigint[]; w bigint[]; st bigint[] := '{}'; gew bigint[]; drin boolean[]; um int[]; m int; z bigint; spielt bigint := 0; haus bigint := 0; weg bigint := 0; stufe bigint; topf bigint; ab bigint; je bigint; ueber int; best bigint; i int; offen int; haende jsonb;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = 'poker';
  select array_agg(player_id order by platz), array_agg(gesamt order by platz), array_agg(not raus order by platz), array_agg(0::bigint order by platz), array_agg(0::bigint order by platz) into ids, n, drin, st, gew
    from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet;
  m := cardinality(ids); offen := (select count(*) from unnest(drin) d where d);
  if offen > 1 then
    select array_agg(case when raus then -1 else deckel.casino_wert(karten || t.mitte) end order by platz), jsonb_object_agg(player_id, to_jsonb(karten)) filter (where not raus) into w, haende
      from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet;
  end if;
  z := coalesce((select x from unnest(n) x order by x desc offset 1 limit 1), 0);
  spielt := (select sum(least(x, z)) from unnest(n) x); if spielt >= 10 then haus := spielt / 10; end if;
  loop
    stufe := (select min(x) from unnest(n) x where x > 0); exit when stufe is null;
    topf := 0; um := '{}';
    for i in 1..m loop if n[i] > 0 then n[i] := n[i] - stufe; topf := topf + stufe; um := um || i; end if; end loop;
    if cardinality(um) = 1 then st[um[1]] := st[um[1]] + topf; continue; end if;             -- nicht mitgegangen: Einsatz zurueck
    um := coalesce((select array_agg(x order by x) from unnest(um) x where drin[x]), (select array_agg(x) from generate_series(1, m) x where drin[x]));
    if cardinality(um) > 1 then best := (select max(w[x]) from unnest(um) x); um := (select array_agg(x order by x) from unnest(um) x where w[x] = best); end if;
    ab := least(haus - weg, topf - cardinality(um)); if ab > 0 then topf := topf - ab; weg := weg + ab; end if;
    je := topf / cardinality(um); ueber := topf - je * cardinality(um);
    foreach i in array um loop st[i] := st[i] + je + case when ueber > 0 then 1 else 0 end; gew[i] := gew[i] + je + case when ueber > 0 then 1 else 0 end; ueber := ueber - 1; end loop;
  end loop;
  update deckel.casino_sitz s set stack = s.stack + st[s.platz + 1], einsatz = 0, gesamt = 0, bereit = false where s.group_id = g and s.spiel = 'poker' and not s.wartet;
  perform deckel.casino_log(g, 'poker', jsonb_build_object('t', 'ende', 'haus', weg, 'h', coalesce(haende, '{}'),
    'g', (select jsonb_agg(jsonb_build_object('id', ids[x], 'n', gew[x]) order by gew[x] desc, x) from generate_series(1, m) x where gew[x] > 0),
    's', (select jsonb_object_agg(player_id, stack) from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet)));
  update deckel.casino_tisch set phase = 'pause', frist = now() + interval '25 seconds' where group_id = g and spiel = 'poker';
end $$;

-- Wer ist als Naechstes dran? Sonst kommen Karten, sonst ist Schluss. Wie weiter() in gambeln-kern.js.
create or replace function deckel.casino_poker_weiter(g uuid) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz; m int; kann int; c int; neu int[];
begin
  select count(*) into m from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet;
  if m <> (select max(platz) + 1 from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet) then perform deckel.casino_abbruch(g, 'poker'); return; end if;      -- jemand wurde aus der Runde geloescht
  loop
    select * into t from deckel.casino_tisch where group_id = g and spiel = 'poker';
    select count(*), count(*) filter (where stack > 0) into c, kann from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet and not raus;
    if c <= 1 then perform deckel.casino_poker_ende(g); return; end if;
    for i in 1..m loop
      select * into s from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet and platz = (t.zug + i) % m;
      if not s.raus and s.stack > 0 and (s.einsatz < t.hoch or (not s.dran and kann > 1)) then
        update deckel.casino_tisch set zug = s.platz, frist = now() + interval '40 seconds' where group_id = g and spiel = 'poker'; return; end if;
    end loop;
    if t.strasse = 3 then perform deckel.casino_poker_ende(g); return; end if;
    neu := t.deck[2 : case when t.strasse = 0 then 4 else 2 end];                            -- die oberste Karte wird weggelegt
    update deckel.casino_tisch set strasse = strasse + 1, mitte = mitte || neu, deck = deck[cardinality(neu) + 2 :], hoch = 0, schritt = sb * 2, zug = geber where group_id = g and spiel = 'poker';
    update deckel.casino_sitz set einsatz = 0, dran = false where group_id = g and spiel = 'poker';
    perform deckel.casino_log(g, 'poker', jsonb_build_object('t', 'karten', 'k', neu));
  end loop;
end $$;

-- Die Bank spielt zu Ende und zahlt aus
create or replace function deckel.casino_black_ende(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; b int[]; p int[]; s deckel.casino_sitz; a int[]; x bigint; e jsonb := '{}';
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel; b := t.mitte; p := deckel.casino_bj(b);
  if exists (select 1 from deckel.casino_sitz q where q.group_id = g and q.spiel = p_spiel and not q.wartet and not q.raus and (deckel.casino_bj(q.karten))[1] <= 21 and not (cardinality(q.karten) = 2 and (deckel.casino_bj(q.karten))[1] = 21)) then
    while p[1] < 17 or (p[1] = 17 and p[2] = 1) loop b := b || t.deck[1]; t.deck := t.deck[2:]; p := deckel.casino_bj(b); end loop;
  end if;
  for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and einsatz > 0 order by platz loop
    a := deckel.casino_bj(s.karten);
    x := case when s.raus or a[1] > 21 or (cardinality(b) = 2 and p[1] = 21) then -s.einsatz when cardinality(s.karten) = 2 and a[1] = 21 then greatest(1, s.einsatz * 6 / 5)
      when p[1] > 21 or a[1] > p[1] then s.einsatz else -s.einsatz end;
    if x > 0 then perform deckel.casino_gib(s.player_id, s.einsatz + x); end if;
    e := e || jsonb_build_object(s.player_id, x);
  end loop;
  update deckel.casino_sitz set einsatz = 0, bereit = false where group_id = g and spiel = p_spiel;
  update deckel.casino_tisch set mitte = b, phase = 'pause', frist = case when p_spiel = 'black' then now() + interval '30 seconds' end where group_id = g and spiel = p_spiel;
  perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'ende', 'b', b, 'g', e));
end $$;

create or replace function deckel.casino_black_weiter(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare z int;
begin
  select platz into z from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not raus and einsatz > 0 and (deckel.casino_bj(karten))[1] < 21
    and platz > (select zug from deckel.casino_tisch where group_id = g and spiel = p_spiel) order by platz limit 1;
  if z is null then perform deckel.casino_black_ende(g, p_spiel);
  else update deckel.casino_tisch set zug = z, frist = case when p_spiel = 'black' then now() + interval '35 seconds' end where group_id = g and spiel = p_spiel; end if;
end $$;

-- Alle Einsaetze liegen: Karten geben oder die Kugel werfen
create or replace function deckel.casino_ab(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare d int[]; m int; i int := 0; s record; n int; x bigint; e jsonb := '{}';
begin
  if p_spiel = 'roulette' then
    n := deckel.casino_zufall(39);
    for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and einsatz > 0 loop
      select sum(value::bigint * case when deckel.casino_feld(key, n) > 0 then deckel.casino_feld(key, n) else -1 end), sum(case when deckel.casino_feld(key, n) > 0 then value::bigint * (deckel.casino_feld(key, n) + 1) else 0 end)
        into x, s.stack from jsonb_each_text(s.wette);
      perform deckel.casino_gib(s.player_id, s.stack); e := e || jsonb_build_object(s.player_id, x);
    end loop;
    update deckel.casino_sitz set einsatz = 0, bereit = false where group_id = g and spiel = p_spiel;
    update deckel.casino_tisch set phase = 'pause', frist = now() + interval '45 seconds' where group_id = g and spiel = p_spiel;
    perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'kugel', 'zahl', n, 'g', e)); return;
  end if;
  d := deckel.casino_stapel(); select count(*) into m from deckel.casino_sitz where group_id = g and spiel = p_spiel and einsatz > 0;
  for s in select player_id from deckel.casino_sitz where group_id = g and spiel = p_spiel and einsatz > 0 order by platz loop
    i := i + 1; update deckel.casino_sitz set karten = array[d[i], d[m + 1 + i]] where group_id = g and spiel = p_spiel and player_id = s.player_id;
    e := e || jsonb_build_object(s.player_id, array[d[i], d[m + 1 + i]]);
  end loop;
  update deckel.casino_tisch set phase = 'spiel', zug = -1, mitte = array[d[m + 1], d[2 * m + 2]], deck = d[2 * m + 3 :] where group_id = g and spiel = p_spiel;
  perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'geben', 'h', e, 'b', d[m + 1]));
  perform deckel.casino_black_weiter(g, p_spiel);
end $$;

-- Neue Runde: wer gegangen oder pleite ist, steht auf, wer wartet, setzt sich dazu
create or replace function deckel.casino_runde(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; m int; d int[]; alt uuid; k int; gr int; kb int; da jsonb;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  -- Der Naechste nach dem Geber gibt, auch wenn dazwischen jemand aufsteht
  select player_id into alt from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not geht and stack > 0 order by platz <= t.geber, platz limit 1;
  if p_spiel = 'poker' then
    update deckel.casino_konto c set chips = c.chips + s.stack from deckel.casino_sitz s where s.group_id = g and s.spiel = p_spiel and s.geht and c.player_id = s.player_id;
    delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and (geht or (not wartet and stack = 0));
    -- Ohne Mitspieler bleiben die Chips auf dem Konto
    update deckel.casino_sitz s set stack = c.chips from deckel.casino_konto c where s.group_id = g and s.spiel = p_spiel and s.wartet and c.player_id = s.player_id;
    update deckel.casino_konto c set chips = 0 from deckel.casino_sitz s where s.group_id = g and s.spiel = p_spiel and s.wartet and c.player_id = s.player_id;
    delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and stack = 0;
  else delete from deckel.casino_sitz s using deckel.casino_konto c where s.group_id = g and s.spiel = p_spiel and c.player_id = s.player_id and (s.geht or c.chips = 0); end if;
  update deckel.casino_sitz s set platz = q.i, wartet = false, bereit = false, raus = false, dran = false, einsatz = 0, gesamt = 0, karten = '{}', wette = '{}'
    from (select player_id, row_number() over (order by platz)::int - 1 i from deckel.casino_sitz where group_id = g and spiel = p_spiel) q where s.group_id = g and s.spiel = p_spiel and s.player_id = q.player_id;
  select count(*), jsonb_agg(player_id order by platz) into m, da from deckel.casino_sitz where group_id = g and spiel = p_spiel;
  if m < (case when p_spiel in ('poker','roulette') then 2 else 1 end) then
    if p_spiel = 'poker' then update deckel.casino_konto c set chips = c.chips + s.stack from deckel.casino_sitz s where s.group_id = g and s.spiel = p_spiel and c.player_id = s.player_id; end if;
    if m = 0 then delete from deckel.casino_tisch where group_id = g and spiel = p_spiel; return; end if;
    update deckel.casino_sitz set stack = 0, wartet = true where group_id = g and spiel = p_spiel;
    update deckel.casino_tisch set phase = 'lobby', log = '[]', frist = null, nr = 0 where group_id = g and spiel = p_spiel; return;
  end if;
  if p_spiel <> 'poker' then
    update deckel.casino_tisch set runde = runde + 1, phase = 'setzen', log = jsonb_build_array(jsonb_build_object('t', 'start', 'da', da)), mitte = '{}', deck = '{}', zug = -1,
      frist = case when p_spiel like 'solo%' then null else now() + interval '60 seconds' end where group_id = g and spiel = p_spiel; return;
  end if;
  k := coalesce((select platz from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = alt), deckel.casino_zufall(m));     -- der Geber
  kb := 1 + t.nr / 5; d := deckel.casino_stapel();
  update deckel.casino_sitz set karten = array[d[platz + 1], d[m + platz + 1]] where group_id = g and spiel = p_spiel;
  update deckel.casino_tisch set runde = runde + 1, nr = nr + 1, phase = 'spiel', geber = k, mitte = '{}', deck = d[2 * m + 1 :], strasse = 0, sb = kb, hoch = kb * 2, schritt = kb * 2,
    zug = case when m = 2 then (k + 1) % m else (k + 2) % m end,
    log = jsonb_build_array(jsonb_build_object('t', 'start', 'sb', kb, 'geber', k, 'steigt', nr > 0 and nr % 5 = 0, 's', (select jsonb_agg(jsonb_build_object('id', player_id, 'stack', stack) order by platz) from deckel.casino_sitz where group_id = g and spiel = p_spiel)))
    where group_id = g and spiel = p_spiel;
  k := case when m = 2 then k else (k + 1) % m end; gr := (k + 1) % m;
  update deckel.casino_sitz s set einsatz = q.n, gesamt = q.n, stack = s.stack - q.n from (select player_id, least(stack, case when platz = k then kb else kb * 2 end) n from deckel.casino_sitz where group_id = g and spiel = p_spiel and platz in (k, gr)) q
    where s.group_id = g and s.spiel = p_spiel and s.player_id = q.player_id;
  perform deckel.casino_poker_weiter(g);
end $$;

-- Jemand steht auf. Beim Poker gehen die Chips vom Tisch sofort zurueck aufs Konto, was im Pott liegt, bleibt dort.
create or replace function deckel.casino_weg(g uuid, p_spiel text, p_player uuid) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = p_player and not geht; if not found then return; end if;
  if s.wartet or t.phase in ('lobby','pause') or (t.phase = 'setzen' and s.einsatz = 0) then
    perform deckel.casino_gib(p_player, s.stack); delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = p_player;
    if not s.wartet then perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'raus', 'id', p_player)); end if;
  elsif p_spiel = 'roulette' then update deckel.casino_sitz set geht = true where group_id = g and spiel = p_spiel and player_id = p_player;       -- der Einsatz bleibt liegen und zaehlt
  else
    perform deckel.casino_gib(p_player, s.stack); update deckel.casino_sitz set geht = true, raus = true, stack = 0 where group_id = g and spiel = p_spiel and player_id = p_player;
    if not s.raus then
      perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'raus', 'id', p_player));
      if t.phase = 'spiel' then
        if p_spiel = 'poker' then if t.zug = s.platz or (select count(*) from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not raus) = 1 then perform deckel.casino_poker_weiter(g); end if;
        elsif t.zug = s.platz then perform deckel.casino_black_weiter(g, p_spiel); end if;
      end if;
    end if;
  end if;
  select count(*) into t.nr from deckel.casino_sitz where group_id = g and spiel = p_spiel and not geht;
  if t.nr = 0 then perform deckel.casino_abbruch(g, p_spiel); return; end if;
  perform deckel.casino_schritt(g, p_spiel);
end $$;

-- Warten alle nur noch aufeinander? Dann geht es von selbst weiter.
create or replace function deckel.casino_schritt(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare p text; ab int; fehlt int;
begin
  select phase into p from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  select count(*) filter (where einsatz > 0), count(*) filter (where einsatz = 0 and not raus and not geht) into ab, fehlt from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet;
  if p = 'setzen' and fehlt = 0 and ab > 0 then perform deckel.casino_ab(g, p_spiel);
  elsif p = 'pause' and not exists (select 1 from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not geht and not bereit) then perform deckel.casino_runde(g, p_spiel); end if;
end $$;

-- Ein Zug beim Poker: pass, mit oder auf (Erhoehen auf n)
create or replace function deckel.casino_poker_tat(g uuid, p_art text, p_auf bigint) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz; n bigint; z bigint;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = 'poker';
  select * into s from deckel.casino_sitz where group_id = g and spiel = 'poker' and not wartet and platz = t.zug;
  if p_art = 'pass' then update deckel.casino_sitz set raus = true, dran = true where group_id = g and spiel = 'poker' and player_id = s.player_id; z := 0;
  else
    if p_art = 'mit' or p_auf <= t.hoch then p_art := 'mit'; z := t.hoch; else z := least(greatest(p_auf, least(s.stack + s.einsatz, t.hoch + t.schritt)), s.stack + s.einsatz); end if;
    n := least(s.stack, z - s.einsatz);
    update deckel.casino_sitz set dran = true, stack = stack - n, einsatz = einsatz + n, gesamt = gesamt + n where group_id = g and spiel = 'poker' and player_id = s.player_id;
    if s.einsatz + n > t.hoch then
      update deckel.casino_tisch set schritt = greatest(schritt, s.einsatz + n - hoch), hoch = s.einsatz + n where group_id = g and spiel = 'poker';
      update deckel.casino_sitz set dran = false where group_id = g and spiel = 'poker' and player_id <> s.player_id;
    end if;
  end if;
  perform deckel.casino_log(g, 'poker', jsonb_build_object('t', 'tat', 'id', s.player_id, 'art', p_art, 'auf', z));
  perform deckel.casino_poker_weiter(g);
end $$;

create or replace function deckel.casino_black_tat(g uuid, p_spiel text, p_was text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz; k int[]; e jsonb;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and platz = t.zug; k := s.karten;
  if p_was = 'doppelt' then
    if cardinality(k) <> 2 or (deckel.casino_bj(k))[1] not in (10, 11) or (select chips from deckel.casino_konto where player_id = s.player_id) < s.einsatz then raise exception 'bus_zug'; end if;
    perform deckel.casino_gib(s.player_id, -s.einsatz); update deckel.casino_sitz set einsatz = einsatz * 2 where group_id = g and spiel = p_spiel and player_id = s.player_id;
  elsif p_was not in ('karte', 'stehen') then raise exception 'bus_zug'; end if;
  e := jsonb_build_object('t', 'tat', 'id', s.player_id, 'was', p_was);
  if p_was <> 'stehen' then
    e := e || jsonb_build_object('c', t.deck[1]); k := k || t.deck[1]; update deckel.casino_sitz set karten = k where group_id = g and spiel = p_spiel and player_id = s.player_id;
    update deckel.casino_tisch set deck = deck[2:], frist = case when p_spiel = 'black' then now() + interval '35 seconds' end where group_id = g and spiel = p_spiel;
  end if;
  perform deckel.casino_log(g, p_spiel, e);
  if p_was <> 'karte' or (deckel.casino_bj(k))[1] >= 21 then perform deckel.casino_black_weiter(g, p_spiel); end if;
end $$;

-- Die Zeit ist um: wer nicht reagiert, passt, bleibt stehen oder setzt aus. Beim zweiten Mal hintereinander steht er auf.
create or replace function deckel.casino_zeit(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  if t.phase = 'spiel' then
    select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and platz = t.zug;
    if not found then perform deckel.casino_abbruch(g, p_spiel); return; end if;              -- wurde aus der Runde geloescht
    if s.faul >= 1 then perform deckel.casino_weg(g, p_spiel, s.player_id); return; end if;
    update deckel.casino_sitz set faul = faul + 1 where group_id = g and spiel = p_spiel and player_id = s.player_id;
    if p_spiel = 'poker' then perform deckel.casino_poker_tat(g, case when s.einsatz >= t.hoch then 'mit' else 'pass' end, 0); else perform deckel.casino_black_tat(g, p_spiel, 'stehen'); end if;
  elsif t.phase = 'setzen' then
    for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not geht and einsatz = 0 and not raus loop
      if s.faul >= 1 then delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = s.player_id; perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'raus', 'id', s.player_id));
      else update deckel.casino_sitz set faul = faul + 1, raus = true where group_id = g and spiel = p_spiel and player_id = s.player_id; end if;
    end loop;
    if exists (select 1 from deckel.casino_sitz where group_id = g and spiel = p_spiel and einsatz > 0) then perform deckel.casino_ab(g, p_spiel); else perform deckel.casino_runde(g, p_spiel); end if;
  elsif t.phase = 'pause' then
    for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not geht and not bereit loop
      if s.faul >= 1 then perform deckel.casino_gib(s.player_id, s.stack); delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = s.player_id;
      else update deckel.casino_sitz set faul = faul + 1 where group_id = g and spiel = p_spiel and player_id = s.player_id; end if;
    end loop;
    perform deckel.casino_runde(g, p_spiel);
  end if;
end $$;

-- ---------- Was die App aufruft ----------
create or replace function public.deckel_casino(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.casino where group_id = m.group_id;
  if coalesce(n, 0) * 100 + deckel.casino_monat() % 100 = p_v then return null; end if;
  return deckel.casino_alle(m.group_id, m.id);
end $$;

create or replace function public.deckel_casino_tisch(p_token text, p_spiel text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); s text := case when p_spiel = 'solo' then 'solo-' || m.id else p_spiel end; n bigint;
begin
  select v into n from deckel.casino_tisch where group_id = m.group_id and spiel = s;
  if coalesce(n, 0) = p_v then return null; end if;
  return deckel.casino_sicht(m.group_id, s, m.id);
end $$;

-- platz (hinsetzen), los, satz (n oder {feld: n}), tat, bereit, zeit, weg. p_v: der Stand, den das Handy kennt. Ein veralteter Tipp zeigt nur den neuen Stand.
create or replace function public.deckel_casino_do(p_token text, p_spiel text, p_do text, p_arg jsonb default '{}', p_v bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g uuid := m.group_id; sp text := case when p_spiel = 'solo' then 'solo-' || m.id else p_spiel end; t deckel.casino_tisch; s deckel.casino_sitz; k deckel.casino_konto; n bigint; c int; gut boolean;
begin
  if p_spiel not in ('poker','roulette','black','solo') then raise exception 'bus_zug'; end if;
  perform pg_advisory_xact_lock(hashtextextended('casino' || g::text, 0));
  k := deckel.casino_auf(g, m.id); perform deckel.casino_putzen(g);
  select * into t from deckel.casino_tisch where group_id = g and spiel = sp;
  select * into s from deckel.casino_sitz where group_id = g and spiel = sp and player_id = m.id;

  if p_do = 'platz' then
    if s.player_id is not null then
      if s.geht then raise exception 'casino_gleich'; end if;
      return deckel.casino_sicht(g, sp, m.id); end if;
    if (select chips from deckel.casino_konto where player_id = m.id) < 1 then raise exception 'casino_pleite'; end if;
    if t.spiel is null then insert into deckel.casino_tisch (group_id, spiel) values (g, sp) returning * into t; end if;
    select count(*) into c from deckel.casino_sitz where group_id = g and spiel = sp;
    if c >= (case when p_spiel = 'black' then 4 when p_spiel = 'solo' then 1 else 6 end) then raise exception 'casino_voll'; end if;
    insert into deckel.casino_sitz (group_id, spiel, player_id, platz) values (g, sp, m.id, 100 + coalesce((select max(platz) from deckel.casino_sitz where group_id = g and spiel = sp), 0));
    if p_spiel = 'solo' then perform deckel.casino_runde(g, sp); end if;
  elsif s.player_id is null or s.geht then return deckel.casino_sicht(g, sp, m.id);
  elsif p_do = 'weg' then perform deckel.casino_weg(g, sp, m.id);
  elsif p_do = 'zeit' then
    if t.frist is null or t.frist > now() then return deckel.casino_sicht(g, sp, m.id); end if;
    perform deckel.casino_zeit(g, sp);
  elsif p_do = 'los' then
    if t.phase <> 'lobby' then return deckel.casino_sicht(g, sp, m.id); end if;
    if (select count(*) from deckel.casino_sitz where group_id = g and spiel = sp) < 2 then raise exception 'casino_wenige'; end if;
    -- Wer zuerst am Tisch sass, beginnt. Nach 20 Sekunden darf es jeder.
    if m.id <> (select player_id from deckel.casino_sitz where group_id = g and spiel = sp order by platz limit 1) and t.changed_at > now() - interval '20 seconds' then raise exception 'bus_warten'; end if;
    perform deckel.casino_runde(g, sp);
  elsif s.wartet then return deckel.casino_sicht(g, sp, m.id);
  elsif p_do = 'bereit' then
    if t.phase <> 'pause' or p_v is distinct from t.runde::bigint then return deckel.casino_sicht(g, sp, m.id); end if;
    update deckel.casino_sitz set bereit = true, faul = 0 where group_id = g and spiel = sp and player_id = m.id;
    perform deckel.casino_schritt(g, sp);
  elsif p_do = 'satz' then
    if t.phase <> 'setzen' or s.einsatz > 0 or s.raus or p_v is distinct from t.runde::bigint then return deckel.casino_sicht(g, sp, m.id); end if;
    begin
      if p_spiel = 'roulette' then
        select sum(value::bigint), bool_and(value::bigint > 0 and deckel.casino_feld(key, 0) is not null) into n, gut from jsonb_each_text(p_arg->'e');
      else n := (p_arg->>'n')::bigint; gut := true; end if;
    exception when others then raise exception 'bus_zug'; end;
    if gut is not true or n is null or n < 1 or n > (select chips from deckel.casino_konto where player_id = m.id) then raise exception 'bus_zug'; end if;
    perform deckel.casino_gib(m.id, -n);
    update deckel.casino_sitz set einsatz = n, wette = coalesce(p_arg->'e', '{}'), faul = 0 where group_id = g and spiel = sp and player_id = m.id;
    perform deckel.casino_log(g, sp, jsonb_build_object('t', 'satz', 'id', m.id) || case when p_spiel = 'roulette' then jsonb_build_object('e', p_arg->'e') else jsonb_build_object('n', n) end);
    perform deckel.casino_schritt(g, sp);
  elsif p_do = 'tat' then
    if t.phase <> 'spiel' or p_v is distinct from t.runde::bigint * 1000 + jsonb_array_length(t.log) or s.platz <> t.zug then return deckel.casino_sicht(g, sp, m.id); end if;
    update deckel.casino_sitz set faul = 0 where group_id = g and spiel = sp and player_id = m.id;
    if p_spiel = 'poker' then
      if p_arg->>'art' not in ('pass','mit','auf') or (p_arg->>'art' = 'auf' and coalesce(p_arg->>'auf', '') !~ '^[0-9]{1,15}$') then raise exception 'bus_zug'; end if;
      perform deckel.casino_poker_tat(g, p_arg->>'art', case when p_arg->>'art' = 'auf' then (p_arg->>'auf')::bigint else 0 end);
    else perform deckel.casino_black_tat(g, sp, p_arg->>'art'); end if;
  else raise exception 'bus_zug';
  end if;
  update deckel.casino_tisch set v = nextval('deckel.casino_v'), changed_at = now() where group_id = g and spiel = sp;
  update deckel.casino set v = nextval('deckel.casino_v') where group_id = g;
  return deckel.casino_sicht(g, sp, m.id);
end $$;

-- Automat. p_nr: so viele Zuege kennt das Handy schon. Ging die letzte Antwort verloren, kommt sie noch einmal, ohne neu zu ziehen.
create or replace function public.deckel_casino_slots(p_token text, p_einsatz bigint, p_nr int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); k deckel.casino_konto; c deckel.casino; h int[]; g bigint := 0; j int; l int[]; a text; r jsonb; sieben boolean := false;
  rolle constant text[] := array['kbgkbmkgbkcgbkmbgkcs', 'bkgmbkgkbcgkbkmgbksc', 'gkbkcbgkmbkgsbkgmbkc'];
begin
  perform pg_advisory_xact_lock(hashtextextended('casino' || m.group_id::text, 0));
  k := deckel.casino_auf(m.group_id, m.id);
  if p_nr = k.zug - 1 and k.letzter is not null then return k.letzter; end if;
  if p_nr is distinct from k.zug then raise exception 'casino_alt'; end if;
  if p_einsatz is null or p_einsatz < 1 or p_einsatz > k.chips then raise exception 'bus_zug'; end if;
  select * into c from deckel.casino where group_id = m.group_id;
  if p_einsatz >= 10 then c.zug := c.zug + 1; if c.zug % 4 = 0 then c.jack := c.jack + 1; end if; end if;
  h := array[deckel.casino_zufall(20), deckel.casino_zufall(20), deckel.casino_zufall(20)]; j := c.jack;
  foreach l slice 1 in array array[[1,1,1],[0,0,0],[2,2,2],[0,1,2],[2,1,0]] loop
    a := substr(rolle[1], (h[1] + l[1]) % 20 + 1, 1);
    if a = substr(rolle[2], (h[2] + l[2]) % 20 + 1, 1) and a = substr(rolle[3], (h[3] + l[3]) % 20 + 1, 1) then
      g := g + p_einsatz * case a when 'k' then 1 when 'b' then 3 when 'g' then 4 when 'm' then 15 when 'c' then 25 else 100 end; sieben := sieben or a = 's'; end if;
  end loop;
  sieben := sieben and p_einsatz >= 10; if sieben then g := g + c.jack; c.jack := 500; end if;
  r := jsonb_build_object('h', h, 'n', g, 'jack', j, 'nun', c.jack, 'gross', sieben, 'zug', k.zug + 1, 'chips', k.chips - p_einsatz + g);
  update deckel.casino_konto set chips = chips - p_einsatz + g, zug = zug + 1, letzter = r where player_id = m.id;
  update deckel.casino set v = nextval('deckel.casino_v'), jack = c.jack, zug = c.zug where group_id = m.group_id;
  return r;
end $$;

-- Shop: kauf (p_ware, bei Streichen p_ziel, bei Titel und Spitzname p_text), an, aus, titel (aendern), kasten
create or replace function public.deckel_casino_shop(p_token text, p_do text, p_ware text default null, p_ziel uuid default null, p_text text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g uuid := m.group_id; k deckel.casino_konto; w record; x text := btrim(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]]|\s+', ' ', 'g'));
begin
  perform pg_advisory_xact_lock(hashtextextended('casino' || g::text, 0));
  k := deckel.casino_auf(g, m.id); perform deckel.casino_putzen(g); select * into k from deckel.casino_konto where player_id = m.id;
  if p_do = 'kasten' then
    if k.chips < 5000 then raise exception 'casino_chips'; end if;
    perform deckel.casino_gib(m.id, -5000); insert into deckel.casino_kasten (group_id, player_id) values (g, m.id);
  else
    select * into w from deckel.casino_ware(p_ware); if w.art is null then raise exception 'bus_zug'; end if;
    if w.art = 'titel' and p_do in ('kauf','titel') and char_length(x) not between 1 and 22 then raise exception 'casino_text'; end if;
    if p_do = 'kauf' then
      if k.hab ? p_ware then return deckel.casino_alle(g, m.id); end if;                       -- schon gekauft (Antwort ging verloren)
      if k.chips < w.preis then raise exception 'casino_chips'; end if;
      if p_ware in ('tomate','spitz') then
        if p_ziel is null or p_ziel = m.id or not exists (select 1 from deckel.players where id = p_ziel and group_id = g) then raise exception 'dart_wer'; end if;
        perform deckel.casino_auf(g, p_ziel);
        if p_ware = 'tomate' then update deckel.casino_konto set fleck_bis = now() + interval '1 hour' where player_id = p_ziel;
        else
          if char_length(x) not between 1 and 16 then raise exception 'casino_text'; end if;
          if exists (select 1 from deckel.players where group_id = g and lower(name) = lower(x)) or exists (select 1 from deckel.casino_konto where group_id = g and player_id <> p_ziel and spitz_bis > now() and lower(spitz) = lower(x)) then raise exception 'casino_name'; end if;
          update deckel.casino_konto set spitz = x, spitz_bis = now() + interval '24 hours' where player_id = p_ziel;
        end if;
      elsif p_ware = 'licht' then
        if exists (select 1 from deckel.casino where group_id = g and licht is not null and licht_bis > now()) then raise exception 'casino_licht'; end if;
        update deckel.casino set licht = m.id, licht_bis = now() + interval '1 hour' where group_id = g;
      end if;
      perform deckel.casino_gib(m.id, -w.preis);
      if w.art <> 'streich' then update deckel.casino_konto set hab = hab || jsonb_build_object(p_ware, 1) where player_id = m.id; end if;
    elsif not k.hab ? p_ware then raise exception 'bus_zug'; end if;
    if w.art <> 'streich' and p_do in ('kauf','an','titel') then
      update deckel.casino_konto set traegt = traegt || case when w.art in ('kopf','rahmen') then jsonb_build_object(w.art, p_ware) when w.art = 'titel' then case when p_do = 'an' then '{}' else jsonb_build_object('titel', x) end else jsonb_build_object(p_ware, 1) end where player_id = m.id;
    elsif p_do = 'aus' then update deckel.casino_konto set traegt = traegt - case when w.art in ('kopf','rahmen') then w.art else p_ware end where player_id = m.id;
    elsif p_do not in ('kauf') then raise exception 'bus_zug'; end if;
  end if;
  update deckel.casino set v = nextval('deckel.casino_v') where group_id = g;
  return deckel.casino_alle(g, m.id);
end $$;

-- deckel_poll wie in update-dart.sql, dazu das Casino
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
    ('dart',  public.deckel_dart(p_token, coalesce((p_v->>'dart')::bigint, -1))),
    ('casino', case when p_v ? 'casino' then public.deckel_casino(p_token, coalesce((p_v->>'casino')::bigint, -1)) end)) x(k, v) where x.v is not null;
  -- Der Team-Abend hat keine eigene Nummer und kann auch leer sein, deshalb der Vergleich ueber die Pruefsumme
  if h is distinct from p_v->>'team' then r := r || jsonb_build_object('team', t, 'teamv', h); end if;
  return r;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'deckel' and p.proname like 'casino%') or (n.nspname = 'public' and p.proname like 'deckel_casino%') or (n.nspname = 'public' and p.proname = 'deckel_poll') loop
    execute format('revoke all on function %s from public', f); end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'deckel_casino%' or p.proname = 'deckel_poll') loop
    execute format('grant execute on function %s to anon, authenticated', f); end loop;
end $$;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
