-- Promille: Koerpergroesse und Saettigung des Tages. Freiwillig, sichtbar nur fuer den Zugang, der sie eingetragen hat. Kann gefahrlos mehrfach laufen.
alter table deckel.bodies add column if not exists cm int check (cm between 120 and 230);

-- Saettigung gilt fuer einen Tag (6 Uhr bis 6 Uhr). Ohne Eintrag: 2, normal.
create table if not exists deckel.meals (
  player_id uuid not null references deckel.players on delete cascade,
  day date not null,
  food int not null check (food between 1 and 3),
  by_token bytea not null,
  primary key (player_id, day)
);
alter table deckel.meals enable row level security;

create or replace function deckel.day_of(p_at timestamptz) returns date language sql stable set search_path = '' as
$$ select ((p_at at time zone 'Europe/Berlin') - interval '6 hours')::date $$;
revoke all on function deckel.day_of(timestamptz) from public;

-- Verteilungsvolumen in kg. Mit Groesse: Koerperwasser nach Watson (30 Jahre angenommen) geteilt durch 0,8 Wasseranteil im Blut. Sonst Widmark mit 0,7 / 0,6 / 0,65.
create or replace function deckel.spread(p_kg int, p_sex text, p_cm int) returns numeric
language plpgsql immutable set search_path = '' as $$
declare kg numeric := coalesce(p_kg, case p_sex when 'm' then 85 when 'w' then 68 else 75 end);
        men numeric; women numeric; v numeric;
begin
  if p_cm is null then return kg * case p_sex when 'm' then .7 when 'w' then .6 else .65 end; end if;
  men := 2.447 - .09516 * 30 + .1074 * p_cm + .3362 * kg;
  women := -2.097 + .1069 * p_cm + .2466 * kg;
  v := case p_sex when 'm' then men when 'w' then women else (men + women) / 2 end / .8;
  return least(greatest(v, kg * .45), kg * .85);
end $$;
revoke all on function deckel.spread(int, text, int) from public;

-- Widmark, Abbau 0,15 Promille je Stunde, Restalkohol zaehlt mit. Essen: Resorptionsdefizit 10, 20 oder 30 Prozent.
-- Die verzoegerte Aufnahme bleibt weg, damit der Wert nie zu frueh zu niedrig ist.
create or replace function public.deckel_promille(p_token text, p_player uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g jsonb; r record; c numeric := 0; last timestamptz; v numeric;
begin
  if not exists (select 1 from deckel.players where id = p_player and group_id = m.group_id) then return null; end if;
  select extra into g from deckel.groups where id = m.group_id;
  select deckel.spread(kg, sex, cm) into v from deckel.bodies where player_id = p_player;
  v := coalesce(v, deckel.spread(null, null, null));
  for r in select d.kind, d.label, d.created_at, coalesce(e.food, 2) food from deckel.drinks d
      left join deckel.meals e on e.player_id = d.player_id and e.day = deckel.day_of(d.created_at)
      where d.player_id = p_player and d.created_at > now() - interval '3 days' order by d.created_at loop
    c := greatest(0, c - .15 * extract(epoch from r.created_at - coalesce(last, r.created_at)) / 3600)
      + deckel.grams(r.kind, r.label, g) * (1 - r.food * .1) / v;
    last := r.created_at;
  end loop;
  return round(greatest(0, c - .15 * extract(epoch from now() - coalesce(last, now())) / 3600), 1);
end $$;

create or replace function public.deckel_body(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); b deckel.bodies; e deckel.meals; t bytea := sha256(convert_to(p_token,'UTF8'));
begin
  select * into b from deckel.bodies where player_id = m.id;
  select * into e from deckel.meals where player_id = m.id and day = deckel.day_of(now());
  if b.by_token <> t or e.by_token <> t then return jsonb_build_object('set', true, 'hidden', true); end if;
  return jsonb_build_object('set', b.player_id is not null or e.player_id is not null, 'kg', b.kg, 'sex', b.sex, 'cm', b.cm, 'food', coalesce(e.food, 2));
end $$;

-- p_food null: Saettigung bleibt, wie sie ist. Alles leer: alles loeschen.
drop function if exists public.deckel_body_set(text, int, text);
create or replace function public.deckel_body_set(p_token text, p_kg int default null, p_sex text default null, p_cm int default null, p_food int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t bytea := sha256(convert_to(p_token,'UTF8')); d date := deckel.day_of(now());
begin
  if p_kg not between 30 and 250 or p_sex not in ('m','w') then raise exception 'gewicht'; end if;
  if p_cm not between 120 and 230 then raise exception 'groesse'; end if;
  if p_food not between 1 and 3 then raise exception 'getraenk'; end if;
  if p_kg is null and p_sex is null and p_cm is null then delete from deckel.bodies where player_id = m.id;
  else insert into deckel.bodies (player_id, kg, sex, cm, by_token) values (m.id, p_kg, p_sex, p_cm, t)
    on conflict (player_id) do update set kg = excluded.kg, sex = excluded.sex, cm = excluded.cm, by_token = excluded.by_token;
  end if;
  delete from deckel.meals where player_id = m.id and (day < d - 4 or (p_food is null and p_kg is null and p_sex is null and p_cm is null));
  if p_food = 2 then delete from deckel.meals where player_id = m.id and day = d;
  elsif p_food is not null then insert into deckel.meals values (m.id, d, p_food, t)
    on conflict (player_id, day) do update set food = excluded.food, by_token = excluded.by_token;
  end if;
end $$;
revoke all on function public.deckel_body_set(text, int, text, int, int) from public;
grant execute on function public.deckel_body_set(text, int, text, int, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
