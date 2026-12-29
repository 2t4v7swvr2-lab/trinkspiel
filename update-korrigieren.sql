-- Eigene Fehler korrigieren: Jeder kann sein letztes Foto 10 Minuten lang selbst loeschen oder die Sorte aendern. Alles andere darf weiter nur Tom.
-- Kann gefahrlos mehrfach laufen und aendert keine Daten. Braucht update-happy.sql.

-- Ankunft nachgereichter Fotos (update-netz.sql fuellt sie), sonst null. Die Frist zaehlt ab hier.
alter table deckel.drinks add column if not exists angekommen timestamptz;

-- Ist das der neueste eigene Eintrag und hoechstens 10 Minuten alt? Dieselbe Zahl steht als FIX in app.js.
create or replace function deckel.fixable(p_player uuid, p_drink uuid) returns boolean language sql stable set search_path = '' as $$
  select coalesce((select d.id = p_drink and coalesce(d.angekommen, d.created_at) > now() - interval '10 minutes'
    from deckel.drinks d where d.player_id = p_player order by coalesce(d.angekommen, d.created_at) desc, d.id limit 1), false) $$;

create or replace function public.deckel_delete(p_token text, p_drink uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  perform 1 from deckel.groups where id = m.group_id for update;
  if not m.is_admin and not deckel.fixable(m.id, p_drink) then
    if exists (select 1 from deckel.drinks where id = p_drink and player_id = m.id) then raise exception 'zu_spaet'; end if;
    raise exception 'recht';
  end if;
  delete from deckel.drinks where id = p_drink and group_id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

-- Sorte und Zusatz des letzten eigenen Fotos aendern, gibt die neuen Punkte zurueck. Hat Tom die Punkte von Hand gesetzt, bleiben sie.
-- Doppelt zaehlt die neue Sorte nur, wenn das Foto in ihrer Happy Hour eingetragen wurde.
create or replace function public.deckel_drink_fix(p_token text, p_drink uuid, p_kind text, p_label text) returns int
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; d deckel.drinks; x int := 1;
begin
  select * into g from deckel.groups where id = m.group_id for update;
  if not deckel.fixable(m.id, p_drink) then raise exception 'zu_spaet'; end if;
  select * into d from deckel.drinks where id = p_drink;
  if p_kind is distinct from d.kind then
    if p_kind is null or not g.points ? p_kind then raise exception 'getraenk'; end if;
    if g.happy->>'kind' = p_kind and d.created_at >= (g.happy->>'start')::timestamptz and d.created_at < (g.happy->>'ende')::timestamptz then x := 2; end if;
    if not d.fixed then d.points := (g.points->>p_kind)::int * x; d.mal := x; end if;
  end if;
  update deckel.drinks set kind = coalesce(p_kind, d.kind), label = left(btrim(coalesce(p_label,'')),40), points = d.points, mal = d.mal where id = d.id;
  perform deckel.bump(g.id);
  return d.points;
end $$;

revoke all on function deckel.fixable(uuid, uuid) from public;
revoke all on function public.deckel_delete(text, uuid) from public;
revoke all on function public.deckel_drink_fix(text, uuid, text, text) from public;
grant execute on function public.deckel_delete(text, uuid) to anon, authenticated;
grant execute on function public.deckel_drink_fix(text, uuid, text, text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
