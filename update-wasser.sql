-- Wasser ist keine Sorte mehr. Alte Einträge bleiben mit Foto und Punkten und heißen in der App "Alkoholfrei".
create or replace function deckel.default_points() returns jsonb language sql immutable set search_path = '' as
$$ select '{"bier":2,"radler":1,"wein":2,"sekt":2,"longdrink":5,"anderes":2}'::jsonb $$;
update deckel.groups set points = points - 'wasser', version = version + 1 where points ? 'wasser';
update deckel.words set word = 'Melone' where word = 'Wassermelone';
update deckel.words set hint = 'Kapitän' where word = 'Kreuzfahrt';
