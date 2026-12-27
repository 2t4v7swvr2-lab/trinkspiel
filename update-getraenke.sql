-- Getraenkeliste: ohne Shot, Cocktail und Longdrink werden "Mische" (5 Punkte), Tom kann jedes Getraenk umbenennen und entfernen.
-- Kann gefahrlos mehrfach laufen. Schon eingetragene Getraenke und ihre Punkte bleiben, wie sie sind.
create or replace function deckel.default_points() returns jsonb language sql immutable set search_path = '' as
$$ select '{"bier":2,"radler":1,"wein":2,"sekt":2,"longdrink":5,"anderes":2,"wasser":1}'::jsonb $$;

-- "Mische" heisst intern weiter longdrink. Wer die Liste schon umgestellt hat (kein Cocktail mehr), behaelt seine Punkte.
update deckel.groups set points = jsonb_set(points - 'shot' - 'cocktail', '{longdrink}', '5'), version = version + 1 where points ? 'cocktail';

-- Punkte einer Sorte aendern, auch fuer schon eingetragene Getraenke.
-- Ohne p_kind entsteht ein neues Getraenk, p_points null nimmt eines aus der Auswahl (eines muss bleiben).
create or replace function public.deckel_kind(p_token text, p_kind text, p_points int, p_name text default null, p_icon text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; k text := p_kind;
        n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  if not m.is_admin then raise exception 'recht'; end if;
  if p_points not between 0 and 99 then raise exception 'punkte'; end if;
  select * into g from deckel.groups where id = m.group_id for update;
  if k is null then
    if p_points is null then raise exception 'punkte'; end if;
    if char_length(n) not between 1 and 16 then raise exception 'name'; end if;
    if (select count(*) from jsonb_array_elements(g.extra) e where e->>'id' like 'x%' and g.points ? (e->>'id')) >= 40 then raise exception 'zu_viele_sorten'; end if;
    k := 'x' || replace(gen_random_uuid()::text, '-', '');
    update deckel.groups set extra = extra || jsonb_build_object('id', k, 'name', n,
      'icon', case when p_icon in ('bier','radler','wein','sekt','shot','longdrink','cocktail','anderes','wasser') then p_icon else 'anderes' end) where id = g.id;
  elsif not g.points ? k then raise exception 'getraenk';
  elsif p_points is null then
    if (select count(*) from jsonb_object_keys(g.points)) < 2 then raise exception 'letztes'; end if;
    update deckel.groups set points = points - k where id = g.id;
    perform deckel.bump(g.id);
    return;
  end if;
  update deckel.groups set points = jsonb_set(points, array[k], to_jsonb(p_points)) where id = g.id;
  update deckel.drinks set points = p_points where group_id = g.id and kind = k and not fixed;
  perform deckel.bump(g.id);
end $$;

-- Umbenennen. Der neue Name steht in groups.extra, bei den festen Sorten mit ihrer eigenen Kennung als Symbol (davon haengt auch der Promillewert ab).
create or replace function public.deckel_kind_name(p_token text, p_kind text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups;
        n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  if not m.is_admin then raise exception 'recht'; end if;
  if char_length(n) not between 1 and 16 then raise exception 'name'; end if;
  select * into g from deckel.groups where id = m.group_id for update;
  if p_kind is null or not g.points ? p_kind then raise exception 'getraenk'; end if;
  if exists (select 1 from jsonb_array_elements(g.extra) e where e->>'id' = p_kind) then
    update deckel.groups set extra = (select jsonb_agg(case when e->>'id' = p_kind then e || jsonb_build_object('name', n) else e end order by i)
      from jsonb_array_elements(g.extra) with ordinality t(e, i)) where id = g.id;
  else
    update deckel.groups set extra = extra || jsonb_build_object('id', p_kind, 'name', n, 'icon', p_kind) where id = g.id;
  end if;
  perform deckel.bump(g.id);
end $$;

revoke all on function public.deckel_kind(text, text, int, text, text) from public;
revoke all on function public.deckel_kind_name(text, text, text) from public;
grant execute on function public.deckel_kind(text, text, int, text, text) to anon, authenticated;
grant execute on function public.deckel_kind_name(text, text, text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
