-- Tom kann einem einzelnen Foto bis zu 999999999 Punkte geben (vorher 99). Aendert keine Daten.
-- Punkte eines einzelnen Eintrags aendern, bis 999999999. Er behaelt sie, auch wenn sich die Sorte spaeter aendert.
create or replace function public.deckel_entry(p_token text, p_drink uuid, p_points int) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  if p_points is null or p_points not between 0 and 999999999 then raise exception 'punkte_bild'; end if;
  update deckel.drinks set points = p_points, fixed = true where id = p_drink and group_id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;
