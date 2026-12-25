-- Spiel "Finde den Luegner", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an Busfahrer.
create table if not exists deckel.words (word text primary key, hint text not null);
create table if not exists deckel.liar (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','wort','runde','wahl','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  round int not null default 0,
  want int not null default 1,                -- Zahl der Luegner
  word text, hint text,
  used text[] not null default '{}',          -- schon gespielte Woerter dieser Runde
  first int not null default 0,               -- wer in den Rederunden anfaengt
  broken boolean not null default false,      -- vorzeitig zu Ende, weil Leute ausgestiegen sind
  changed_at timestamptz not null default now()
);
create table if not exists deckel.liar_players (
  group_id uuid not null references deckel.liar on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  liar boolean not null default false,
  ready boolean not null default false,       -- Wort gemerkt oder abgestimmt
  votes uuid[] not null default '{}',
  primary key (group_id, player_id)
);
create index if not exists liar_players_player on deckel.liar_players (player_id);
alter table deckel.words enable row level security;
alter table deckel.liar enable row level security;
alter table deckel.liar_players enable row level security;

-- Dieselben Woerter wie in woerter.js
insert into deckel.words (word, hint) values
  ('Pizza','Italien'),('Döner','Imbiss'),('Pommes','Salz'),('Sushi','Stäbchen'),('Spaghetti','Gabel'),
  ('Burger','Hände'),('Currywurst','Soße'),('Schnitzel','Pfanne'),('Käsefondue','Winter'),('Raclette','Tisch'),
  ('Spiegelei','Frühstück'),('Brezel','Bayern'),('Croissant','Paris'),('Pfannkuchen','Teller'),('Lasagne','Ofen'),
  ('Popcorn','Film'),('Eiscreme','Sommer'),('Schokolade','Süß'),('Lebkuchen','Dezember'),('Gummibärchen','Tüte'),
  ('Wassermelone','Sommer'),('Ananas','Tropen'),('Banane','Affe'),('Erdbeere','Rot'),('Zitrone','Gesicht verziehen'),
  ('Kartoffel','Erde'),('Zwiebel','Tränen'),('Knoblauch','Geruch'),('Honig','Gelb'),('Kaffee','Morgen'),
  ('Tequila','Mexiko'),('Glühwein','Kälte'),('Cocktail','Bar'),('Kater','Morgen danach'),('Bierdeckel','Kneipe'),
  ('Korkenzieher','Schublade'),('Oktoberfest','Menschenmenge'),('Karaoke','Mut'),('Türsteher','Nacht'),('Junggesellenabschied','Peinlich'),
  ('Festival','Schlamm'),('Diskokugel','Licht'),('Lagerfeuer','Abend'),('Grillen','Garten'),('Silvester','Mitternacht'),
  ('Weihnachtsbaum','Wohnzimmer'),('Adventskalender','Türchen'),('Ostereier','Verstecken'),('Halloween','Kostüm'),('Geburtstag','Kuchen'),
  ('Hochzeit','Weiß'),('Feuerwerk','Himmel'),('Strand','Sand'),('Schwimmbad','Chlor'),('Sauna','Hitze'),
  ('Skifahren','Berg'),('Schlittschuhe','Glatt'),('Schneemann','Karotte'),('Camping','Natur'),('Hotel','Schlüssel'),
  ('Flughafen','Warten'),('Kreuzfahrt','Wasser'),('Koffer','Reise'),('Reisepass','Foto'),('Souvenir','Urlaub'),
  ('Sonnenbrand','Creme'),('Achterbahn','Schreien'),('Riesenrad','Aussicht'),('Zirkus','Zelt'),('Zoo','Eintritt'),
  ('Museum','Leise'),('Kino','Dunkel'),('Theater','Vorhang'),('Bibliothek','Regal'),('Krankenhaus','Weiß'),
  ('Zahnarzt','Angst'),('Friseur','Spiegel'),('Tattoo','Haut'),('Fitnessstudio','Januar'),('Yoga','Matte'),
  ('Marathon','Ausdauer'),('Fußball','Rasen'),('Elfmeter','Druck'),('Schiedsrichter','Pfeife'),('Tennis','Netz'),
  ('Boxen','Handschuhe'),('Bowling','Schuhe'),('Golf','Loch'),('Angeln','Geduld'),('Reiten','Sattel'),
  ('Surfen','Brett'),('Tauchen','Luft'),('Fallschirmspringen','Mut'),('Klettern','Seil'),('Tischtennis','Keller'),
  ('Billard','Kneipe'),('Dart','Zielen'),('Poker','Gesicht'),('Schach','Nachdenken'),('Monopoly','Streit'),
  ('Lotto','Hoffnung'),('Casino','Geld'),('Führerschein','Prüfung'),('Blitzer','Straße'),('Stau','Geduld'),
  ('Tankstelle','Nachts'),('Taxi','Gelb'),('Fahrrad','Klingel'),('Motorrad','Helm'),('Traktor','Dorf'),
  ('U-Bahn','Unten'),('Hubschrauber','Laut'),('Rakete','Countdown'),('Mond','Nacht'),('Astronaut','Anzug'),
  ('Vulkan','Heiß'),('Wüste','Durst'),('Regenbogen','Wetter'),('Gewitter','Laut'),('Nordsee','Wind'),
  ('Eiffelturm','Wahrzeichen'),('Pyramiden','Alt'),('Freiheitsstatue','Insel'),('Brandenburger Tor','Hauptstadt'),('Schloss Neuschwanstein','Märchen'),
  ('Elefant','Groß'),('Giraffe','Hoch'),('Pinguin','Kalt'),('Hai','Zähne'),('Krokodil','Fluss'),
  ('Känguru','Springen'),('Faultier','Langsam'),('Igel','Garten'),('Schmetterling','Verwandlung'),('Mücke','Sommernacht'),
  ('Spinne','Ecke'),('Papagei','Bunt'),('Katze','Sofa'),('Dackel','Kurz'),('Einhorn','Fantasie'),
  ('Drache','Feuer'),('Vampir','Nacht'),('Zombie','Langsam'),('Meerjungfrau','Meer'),('Pirat','Schiff'),
  ('Ritter','Mittelalter'),('Hexe','Besen'),('Superheld','Umhang'),('Weihnachtsmann','Bart'),('Harry Potter','Brille'),
  ('Titanic','Eis'),('James Bond','Anzug'),('Star Wars','Weltraum'),('Dschungelcamp','Ekel'),('Tatort','Sonntag'),
  ('Influencer','Handy'),('Selfie','Arm'),('Dating-App','Wischen'),('Sprachnachricht','Zu lang'),('WLAN','Passwort'),
  ('Fernbedienung','Sofa'),('Wecker','Morgen'),('Kopfkissen','Weich'),('Badewanne','Schaum'),('Klopapier','Rolle'),
  ('Zahnbürste','Zweimal'),('Waschmaschine','Drehen'),('Kühlschrank','Kalt'),('Staubsauger','Laut'),('Mikrowelle','Schnell'),
  ('Regenschirm','Vergessen'),('Sonnenbrille','Cool'),('Lederhose','Tradition'),('Badehose','Nass'),('High Heels','Schmerz'),
  ('Krawatte','Büro'),('Ehering','Finger'),('Gitarre','Lagerfeuer'),('Schlagzeug','Nachbarn'),('Oma','Kekse'),
  ('Schwiegermutter','Besuch'),('Klassenfahrt','Bus'),('Abitur','Lernen'),('Montag','Müde'),('Chef','Büro'),
  ('Steuererklärung','Papier'),('Umzug','Kartons'),('IKEA','Anleitung'),('Baumarkt','Samstag'),('Flohmarkt','Handeln'),
  ('Polizei','Blau'),('Feuerwehr','Leiter'),('Banküberfall','Maske'),('Gefängnis','Zelle'),('Geheimagent','Tarnung')
on conflict (word) do update set hint = excluded.hint;

-- So viele Sekunden wartet das Spiel, bevor andere ohne jemanden weitermachen duerfen
create or replace function deckel.liar_wait(p_phase text) returns int language sql immutable set search_path = '' as
$$ select case p_phase when 'wort' then 30 when 'wahl' then 45 when 'runde' then 60 when 'ende' then 60 else 20 end $$;

-- Was ein Handy sehen darf: nur die eigene Rolle. Wer luegt und wer wen gewaehlt hat, kommt erst am Ende.
create or replace function deckel.liar_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', l.v, 'phase', l.phase, 'step', l.step, 'round', l.round, 'k', l.want, 'first', l.first, 'broken', l.broken,
    'age', floor(extract(epoch from now() - l.changed_at)), 'wait', deckel.liar_wait(l.phase),
    'host', (select player_id from deckel.liar_players where group_id = l.group_id and not gone order by player_id <> l.host, seat limit 1),
    'liar', case when l.phase in ('wort','runde','wahl') then m.liar end,
    'word', case when l.phase = 'ende' or (l.phase in ('wort','runde','wahl') and not m.liar) then l.word end,
    'hint', case when l.phase = 'ende' or (l.phase in ('wort','runde','wahl') and m.liar) then l.hint end,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'ready', p.ready)
        || case when l.phase = 'ende' then jsonb_build_object('liar', p.liar, 'n',
          (select count(*) from deckel.liar_players q where q.group_id = l.group_id and not q.gone and p.player_id = any (q.votes))) else '{}' end order by p.seat)
      from deckel.liar_players p where p.group_id = l.group_id), '[]'))
  from deckel.liar l left join deckel.liar_players m on m.group_id = l.group_id and m.player_id = p_me and not m.gone
  where l.group_id = p_group
$$;

-- Neues Wort, neue Luegner, los geht es
create or replace function deckel.liar_deal(p_group uuid) returns void
language plpgsql set search_path = '' as $$
declare n int; w deckel.words;
begin
  delete from deckel.liar_players where group_id = p_group and gone;
  select count(*) into n from deckel.liar_players where group_id = p_group;
  if n < 3 then raise exception 'bus_wenige'; end if;
  select x.* into w from deckel.words x where x.word <> all (select unnest(used) from deckel.liar where group_id = p_group) order by random() limit 1;
  if not found then
    update deckel.liar set used = '{}' where group_id = p_group;
    select x.* into w from deckel.words x order by random() limit 1;
  end if;
  -- Die Ehrlichen bleiben in der Mehrheit
  update deckel.liar set want = greatest(1, least(want, (n - 1) / 2)), word = w.word, hint = w.hint, used = used || w.word,
    first = floor(random() * n)::int, round = 0, broken = false, phase = 'wort', step = step + 1 where group_id = p_group;
  update deckel.liar_players p set ready = false, votes = '{}', liar = o.i <= (select want from deckel.liar where group_id = p_group)
    from (select player_id, row_number() over (order by random()) i from deckel.liar_players where group_id = p_group) o
    where p.group_id = p_group and p.player_id = o.player_id;
end $$;

-- Weiter, sobald alle fertig sind. Sind zu wenige Leute oder keine Luegner mehr da, ist Schluss.
create or replace function deckel.liar_check(p_group uuid) returns void
language plpgsql set search_path = '' as $$
declare l deckel.liar; n int; liars int; todo int;
begin
  select * into l from deckel.liar where group_id = p_group;
  if l.phase not in ('wort','runde','wahl') then return; end if;
  select count(*), count(*) filter (where liar), count(*) filter (where not ready) into n, liars, todo from deckel.liar_players where group_id = p_group and not gone;
  if n < 3 or liars = 0 then update deckel.liar set phase = case when n = 0 then 'aus' else 'ende' end, broken = true, step = step + 1 where group_id = p_group;
  elsif todo = 0 and l.phase = 'wort' then update deckel.liar set phase = 'runde', round = 1, step = step + 1 where group_id = p_group;
  elsif todo = 0 and l.phase = 'wahl' then update deckel.liar set phase = 'ende', step = step + 1 where group_id = p_group;
  end if;
end $$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_liar(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.liar where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.liar_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"wait":20,"players":[]}'::jsonb);
end $$;

create or replace function public.deckel_liar_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  l deckel.liar; me deckel.liar_players; playing boolean; idle boolean; lead uuid; n int; c int; t uuid[];
begin
  insert into deckel.liar (group_id) values (g) on conflict do nothing;
  select * into l from deckel.liar where group_id = g for update;
  select * into me from deckel.liar_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - l.changed_at > make_interval(secs => deckel.liar_wait(l.phase));
  select player_id into lead from deckel.liar_players where group_id = g and not gone order by player_id <> l.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Erst nach 30 Minuten Stillstand geht ein neues Spiel auf.
    if l.phase not in ('aus','ende') and lead is not null and now() - l.changed_at < interval '30 minutes' then
      return deckel.liar_view(g, m.id); end if;
    -- Direkt nach einem Spiel bleiben die Leute zusammen
    delete from deckel.liar_players where group_id = g and (gone or l.phase <> 'ende' or now() - l.changed_at >= interval '30 minutes');
    select count(*), coalesce(max(seat), 0) + 1 into n, c from deckel.liar_players where group_id = g and player_id <> m.id;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.liar_players (group_id, player_id, seat) values (g, m.id, c) on conflict do nothing;
    update deckel.liar_players set liar = false, ready = false, votes = '{}' where group_id = g;
    update deckel.liar set phase = 'lobby', host = m.id, step = step + 1, round = 0, word = null, hint = null, broken = false where group_id = g;

  elsif p_do = 'join' then
    if l.phase <> 'lobby' then raise exception 'bus_laeuft'; end if;
    if playing then return deckel.liar_view(g, m.id); end if;
    select count(*), coalesce(max(seat), 0) + 1 into n, c from deckel.liar_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.liar_players (group_id, player_id, seat) values (g, m.id, c);

  elsif p_do = 'leave' then
    if not playing or l.phase in ('aus','ende') then return deckel.liar_view(g, m.id); end if;
    if l.phase = 'lobby' then
      delete from deckel.liar_players where group_id = g and player_id = m.id;
      if not exists (select 1 from deckel.liar_players where group_id = g) then update deckel.liar set phase = 'aus' where group_id = g; end if;
    else
      update deckel.liar_players set gone = true where group_id = g and player_id = m.id;
      perform deckel.liar_check(g);
    end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.liar set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from l.step then return deckel.liar_view(g, m.id);

  elsif p_do in ('want','start') and l.phase = 'lobby' then
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    if p_do = 'start' then perform deckel.liar_deal(g);
    else
      if p_arg is null or p_arg !~ '^[1-9]$' then raise exception 'bus_zug'; end if;
      update deckel.liar set want = p_arg::int where group_id = g;
    end if;

  elsif p_do = 'again' and l.phase = 'ende' then
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    perform deckel.liar_deal(g);

  elsif p_do = 'ready' and l.phase = 'wort' then
    if me.ready then return deckel.liar_view(g, m.id); end if;
    update deckel.liar_players set ready = true where group_id = g and player_id = m.id;
    perform deckel.liar_check(g);

  elsif p_do = 'vote' and l.phase = 'wahl' then
    if me.ready then return deckel.liar_view(g, m.id); end if;
    begin select array_agg(distinct x::uuid) into t from unnest(string_to_array(p_arg, ',')) x; exception when others then raise exception 'bus_zug'; end;
    select count(*) into n from deckel.liar_players where group_id = g and not gone and player_id <> m.id;
    select count(*) into c from deckel.liar_players where group_id = g and not gone and player_id <> m.id and player_id = any (t);
    if t is null or cardinality(t) <> c or c <> least(l.want, n) then raise exception 'liar_wahl'; end if;
    update deckel.liar_players set votes = t, ready = true where group_id = g and player_id = m.id;
    perform deckel.liar_check(g);

  elsif p_do = 'next' and l.phase = 'runde' then
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    if l.round < 2 then update deckel.liar set round = round + 1, step = step + 1 where group_id = g;
    else
      update deckel.liar_players set ready = false where group_id = g;
      update deckel.liar set phase = 'wahl', step = step + 1 where group_id = g;
    end if;

  elsif p_do = 'next' and l.phase in ('wort','wahl') then
    -- Ohne jemanden weiter, der nicht mehr reagiert
    if not idle or not me.ready then raise exception 'bus_warten'; end if;
    update deckel.liar_players set ready = true where group_id = g;
    perform deckel.liar_check(g);
  else raise exception 'bus_zug';
  end if;
  update deckel.liar set v = v + 1, changed_at = now() where group_id = g;
  return deckel.liar_view(g, m.id);
end $$;

revoke all on function public.deckel_liar(text, bigint) from public;
revoke all on function public.deckel_liar_do(text, text, text, int) from public;
grant execute on function public.deckel_liar(text, bigint) to anon, authenticated;
grant execute on function public.deckel_liar_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
