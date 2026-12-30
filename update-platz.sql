-- Speicherplatz: Fotos und Profilbilder als Bytes statt als Base64-Text ablegen. Das spart ein Viertel, die Bilder bleiben Byte fuer Byte gleich.
-- Kann gefahrlos mehrfach laufen. Alles in einem Rutsch: Stimmt nach dem Umwandeln auch nur ein Bild nicht, bricht es ab und nichts ist geaendert.
-- Fuer die App aendert sich nichts, deckel_photo, deckel_avatar, deckel_drink und deckel_avatar_set sprechen weiter data:image/jpeg;base64,...
create or replace function deckel.bild_rein(p text) returns bytea language sql immutable strict set search_path = '' as $$
  select decode(substr(p, 24), 'base64') $$;
create or replace function deckel.bild_raus(p bytea) returns text language sql immutable strict set search_path = '' as $$
  select 'data:image/jpeg;base64,' || translate(encode(p, 'base64'), E'\n', '') $$;
revoke all on function deckel.bild_rein(text) from public;
revoke all on function deckel.bild_raus(bytea) from public;

do $$
declare vorher text; nachher text; t text;
begin
  set local lock_timeout = '15s';
  foreach t in array array['photos', 'avatars'] loop
    if (select data_type from information_schema.columns where table_schema = 'deckel' and table_name = t and column_name = 'data') = 'text' then
      execute format('lock table deckel.%I in access exclusive mode', t);
      execute format('select count(*) || md5(coalesce(string_agg(h, '''' order by h), '''')) from (select md5(data) h from deckel.%I) x', t) into vorher;
      execute format('alter table deckel.%I alter column data type bytea using deckel.bild_rein(data)', t);
      execute format('alter table deckel.%I alter column data set storage external', t);      -- JPEG laesst sich nicht weiter packen, der Versuch kostet nur Zeit
      execute format('select count(*) || md5(coalesce(string_agg(h, '''' order by h), '''')) from (select md5(deckel.bild_raus(data)) h from deckel.%I) x', t) into nachher;
      if vorher is distinct from nachher then raise exception 'Bilder in % stimmen nicht ueberein, nichts geaendert', t; end if;
    end if;
  end loop;
end $$;

create or replace function public.deckel_drink(p_token text, p_id uuid, p_kind text, p_label text, p_photo text)
returns int language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; pts int; x int := 1;
begin
  select * into g from deckel.groups where id = m.group_id for update;
  -- Gleicher Eintrag nochmal (schlechtes Netz): nicht doppelt zaehlen.
  select points into pts from deckel.drinks where id = p_id and player_id = m.id;
  if found then return pts; end if;
  pts := (g.points ->> p_kind)::int;
  if pts is null then raise exception 'getraenk'; end if;
  if deckel.happy_phase(g.happy) = 2 and g.happy->>'kind' = p_kind then x := 2; pts := pts * x; end if;
  if p_photo is null or length(p_photo) > 300000
     or p_photo !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$' then raise exception 'foto'; end if;
  if (select count(*) from deckel.drinks where player_id = m.id and created_at > now() - interval '1 minute') >= 3
    then raise exception 'zu_schnell'; end if;
  insert into deckel.drinks (id, group_id, player_id, kind, label, points, mal)
    values (p_id, g.id, m.id, p_kind, left(btrim(coalesce(p_label,'')),40), pts, x);
  insert into deckel.photos values (p_id, deckel.bild_rein(p_photo));
  if deckel.kasten_los() then insert into deckel.kasten (drink_id, group_id, player_id) values (p_id, g.id, m.id); end if;
  perform deckel.bump(g.id);
  return pts;
end $$;

create or replace function public.deckel_photo(p_token text, p_drink uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return (select deckel.bild_raus(f.data) from deckel.photos f join deckel.drinks d on d.id = f.drink_id
          where d.id = p_drink and d.group_id = m.group_id);
end $$;

create or replace function public.deckel_avatar_set(p_token text, p_photo text, p_player uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t uuid := coalesce(p_player, m.id);
begin
  if t <> m.id and not (m.is_admin and p_photo is null) then raise exception 'recht'; end if;
  if p_photo is null then
    delete from deckel.avatars a using deckel.players p
      where a.player_id = t and p.id = t and p.group_id = m.group_id;
  else
    if length(p_photo) > 100000 or p_photo !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$' then raise exception 'foto'; end if;
    insert into deckel.avatars values (t, deckel.bild_rein(p_photo), now())
      on conflict (player_id) do update set data = excluded.data, at = excluded.at;
  end if;
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_avatar(p_token text, p_player uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return (select deckel.bild_raus(a.data) from deckel.avatars a join deckel.players p on p.id = a.player_id
          where p.id = p_player and p.group_id = m.group_id);
end $$;

revoke all on function public.deckel_drink(text, uuid, text, text, text) from public;
revoke all on function public.deckel_photo(text, uuid) from public;
revoke all on function public.deckel_avatar_set(text, text, uuid) from public;
revoke all on function public.deckel_avatar(text, uuid) from public;
grant execute on function public.deckel_drink(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.deckel_photo(text, uuid) to anon, authenticated;
grant execute on function public.deckel_avatar_set(text, text, uuid) to anon, authenticated;
grant execute on function public.deckel_avatar(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
