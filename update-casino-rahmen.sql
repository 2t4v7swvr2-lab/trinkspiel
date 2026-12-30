-- 20 neue Rahmen im Casino-Shop: Art und Preis, gleich wie WARE in gambeln-kern.js.
-- Einmal im Supabase SQL Editor ausfuehren. Mehrmals ausfuehren schadet nicht, Konten und Gekauftes bleiben unveraendert.
create or replace function deckel.casino_ware(w text, out art text, out preis int) language sql immutable set search_path = '' as $$
  select a, p from (values ('zylinder','kopf',400), ('hoerner','kopf',450), ('schein','kopf',500), ('krone','kopf',900), ('neon','rahmen',700), ('feuer','rahmen',1200), ('gold','rahmen',1500),
    ('kronkorken','rahmen',300), ('hopfen','rahmen',350), ('brezel','rahmen',400), ('donut','rahmen',450), ('fass','rahmen',500),
    ('schaum','rahmen',600), ('chip','rahmen',550), ('rosen','rahmen',650), ('lorbeer','rahmen',750), ('disco','rahmen',850),
    ('lichter','rahmen',950), ('diamant','rahmen',2500), ('zahnrad','rahmen',800), ('krake','rahmen',900), ('schlange','rahmen',1000),
    ('eis','rahmen',1100), ('fluegel','rahmen',1300), ('weltall','rahmen',1400), ('lava','rahmen',1600), ('drache','rahmen',2000),
    ('goldname','an',800), ('titel','titel',1000), ('konfetti','an',550), ('karten','an',600), ('foto','an',650), ('tomate','streich',150), ('licht','streich',250), ('spitz','streich',300)) x(n, a, p) where n = w
$$;

select count(*) || ' Rahmen, fertig' as ergebnis from unnest(array['kronkorken','hopfen','brezel','donut','fass','schaum','chip','rosen','lorbeer','disco','lichter','diamant','zahnrad','krake','schlange','eis','fluegel','weltall','lava','drache']) n where (deckel.casino_ware(n)).art = 'rahmen';
