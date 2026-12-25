-- Reaktionen, Kommentare, Wochenrueckblick, freiwillige Angaben fuer den Promillewert. Kann gefahrlos mehrfach laufen.
alter table deckel.cheers add column if not exists emoji text not null default '🍻';

create table if not exists deckel.comments (
  id uuid primary key,
  drink_id uuid not null references deckel.drinks on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  text text not null check (char_length(text) between 1 and 300),
  at timestamptz not null default now()
);
create index if not exists comments_drink on deckel.comments (drink_id, at desc);
create index if not exists comments_player on deckel.comments (player_id, at desc);
alter table deckel.comments enable row level security;

-- Gewicht und Geschlecht: freiwillig. Sie verlassen die Datenbank nur zu dem Zugang, der sie eingetragen hat (by_token).
create table if not exists deckel.bodies (
  player_id uuid primary key references deckel.players on delete cascade,
  kg int check (kg between 30 and 250),
  sex text check (sex in ('m','w')),
  by_token bytea not null
);
alter table deckel.bodies enable row level security;

create or replace function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups;
begin
  select * into g from deckel.groups where id = m.group_id;
  if g.version = p_version then return null; end if;
  return jsonb_build_object(
    'version', g.version, 'name', g.name, 'code', g.code, 'points', g.points, 'extra', g.extra,
    'me', m.id, 'admin', m.is_admin,
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0),
        'kinds',coalesce((select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) n from deckel.drinks
          where player_id = p.id and (p_since is null or created_at >= p_since) group by kind) k), '{}'),
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id),
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id),
        'last',(select coalesce(jsonb_agg(jsonb_build_object('player',c.player_id,'text',c.text) order by c.at),'[]')
          from (select * from deckel.comments where drink_id = d.id order by at desc limit 2) c))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

create or replace function public.deckel_react(p_token text, p_drink uuid, p_emoji text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not exists (select 1 from deckel.drinks where id = p_drink and group_id = m.group_id) then return; end if;
  if p_emoji is null then delete from deckel.cheers where drink_id = p_drink and player_id = m.id;
  elsif p_emoji not in ('🍻','🔥','😂','😍','😮') then raise exception 'text';
  else insert into deckel.cheers (drink_id, player_id, emoji) values (p_drink, m.id, p_emoji)
    on conflict (drink_id, player_id) do update set emoji = excluded.emoji;
  end if;
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_comment(p_token text, p_id uuid, p_drink uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t text := btrim(coalesce(p_text,''), E' \n\r\t');
begin
  if char_length(t) not between 1 and 300 then raise exception 'kommentar'; end if;
  if not exists (select 1 from deckel.drinks where id = p_drink and group_id = m.group_id) then raise exception 'weg'; end if;
  if exists (select 1 from deckel.comments where id = p_id) then return; end if;
  if (select count(*) from deckel.comments where player_id = m.id and at > now() - interval '1 minute') >= 30 then
    raise exception 'chat_schnell'; end if;
  insert into deckel.comments (id, drink_id, player_id, text) values (p_id, p_drink, m.id, t);
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_comments(p_token text, p_drink uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'player',c.player_id,'text',c.text,'at',c.at) order by c.at)
    from (select c.* from deckel.comments c join deckel.drinks d on d.id = c.drink_id
      where d.id = p_drink and d.group_id = m.group_id order by c.at desc limit 200) c), '[]');
end $$;

create or replace function public.deckel_uncomment(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  delete from deckel.comments c using deckel.drinks d where c.id = p_id and d.id = c.drink_id and d.group_id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

-- Rueckblick auf die letzte abgeschlossene Woche, Montag 6 Uhr bis Montag 6 Uhr deutscher Zeit
create or replace function public.deckel_week(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
  mo timestamp := date_trunc('week', (now() at time zone 'Europe/Berlin') - interval '6 hours') + interval '6 hours';
  a timestamptz := (mo - interval '7 days') at time zone 'Europe/Berlin'; b timestamptz := mo at time zone 'Europe/Berlin';
begin
  if not exists (select 1 from deckel.drinks where group_id = m.group_id and created_at >= a and created_at < b) then return null; end if;
  return (with w as (select * from deckel.drinks where group_id = m.group_id and created_at >= a and created_at < b)
    select jsonb_build_object('from', to_char(mo - interval '7 days','YYYY-MM-DD'), 'to', to_char(mo - interval '1 day','YYYY-MM-DD'),
      'drinks', (select count(*) from w where kind <> 'wasser'),
      'top', (select jsonb_agg(jsonb_build_object('player',player_id,'points',pts,'drinks',n,'rank',r) order by r, n desc)
        from (select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, rank() over (order by sum(points) desc) r
          from w group by player_id order by r limit 10) t where r <= 3),
      'kinds', (select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'n',n)),'[]')
        from (select kind, count(*) n, rank() over (order by count(*) desc) r from w where kind <> 'wasser' group by kind order by r, kind limit 3) t where r = 1),
      'photo', (select jsonb_build_object('id',id,'player',player_id,'kind',kind,'label',label,'n',n)
        from (select w.*, (select count(*) from deckel.cheers c where c.drink_id = w.id and c.player_id <> w.player_id) n
          from w where exists (select 1 from deckel.photos f where f.drink_id = w.id)) t
        where n > 0 order by n desc, created_at limit 1)));
end $$;

-- Gramm Alkohol je Getraenk, grob
create or replace function deckel.grams(p_kind text, p_label text, p_extra jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare x jsonb; base text := p_kind; t text; l numeric;
begin
  select e into x from jsonb_array_elements(p_extra) e where e->>'id' = p_kind;
  if x is not null then base := x->>'icon'; end if;
  t := coalesce(x->>'name','') || ' ' || coalesce(p_label,'');
  if t ~* 'alkoholfrei|\m0[,.]0' then return 0; end if;
  if t ~* 'gl(ü|ue)hwein' then return case when t ~* 'mit sch' then 21 else 15 end; end if;
  if base in ('bier','radler') then
    l := case when t ~* 'maß' then 1 else replace(substring(t from '\m[01][,.]\d{1,3}'), ',', '.')::numeric end;
    return (case base when 'bier' then 40 else 20 end) * coalesce(nullif(l,0), 0.5);
  end if;
  return case base when 'wein' then 19 when 'sekt' then 9 when 'shot' then 6 when 'longdrink' then 13 when 'cocktail' then 16 when 'wasser' then 0 else 12 end;
end $$;

-- Grobe Schaetzung nach Widmark, Abbau 0,15 Promille je Stunde, Restalkohol zaehlt mit. Gerundet, damit man nicht zurueckrechnen kann.
create or replace function public.deckel_promille(p_token text, p_player uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g jsonb; r record; c numeric := 0; last timestamptz; water numeric := 75 * .65;
begin
  if not exists (select 1 from deckel.players where id = p_player and group_id = m.group_id) then return null; end if;
  select extra into g from deckel.groups where id = m.group_id;
  select coalesce(kg, case sex when 'm' then 85 when 'w' then 68 else 75 end) * case sex when 'm' then .7 when 'w' then .6 else .65 end
    into water from deckel.bodies where player_id = p_player;
  water := coalesce(water, 75 * .65);
  for r in select kind, label, created_at from deckel.drinks where player_id = p_player and created_at > now() - interval '3 days' order by created_at loop
    c := greatest(0, c - .15 * extract(epoch from r.created_at - coalesce(last, r.created_at)) / 3600) + deckel.grams(r.kind, r.label, g) * .9 / water;
    last := r.created_at;
  end loop;
  return round(greatest(0, c - .15 * extract(epoch from now() - coalesce(last, now())) / 3600), 1);
end $$;

create or replace function public.deckel_body(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); b deckel.bodies;
begin
  select * into b from deckel.bodies where player_id = m.id;
  if not found then return jsonb_build_object('set', false); end if;
  if b.by_token <> sha256(convert_to(p_token,'UTF8')) then return jsonb_build_object('set', true, 'hidden', true); end if;
  return jsonb_build_object('set', true, 'kg', b.kg, 'sex', b.sex);
end $$;

create or replace function public.deckel_body_set(p_token text, p_kg int default null, p_sex text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_kg not between 30 and 250 then raise exception 'gewicht'; end if;
  if p_sex not in ('m','w') then raise exception 'gewicht'; end if;
  if p_kg is null and p_sex is null then delete from deckel.bodies where player_id = m.id; return; end if;
  insert into deckel.bodies values (m.id, p_kg, p_sex, sha256(convert_to(p_token,'UTF8')))
    on conflict (player_id) do update set kg = excluded.kg, sex = excluded.sex, by_token = excluded.by_token;
end $$;

revoke all on function deckel.grams(text, text, jsonb) from public;
revoke all on function public.deckel_react(text, uuid, text) from public;
grant execute on function public.deckel_react(text, uuid, text) to anon, authenticated;
revoke all on function public.deckel_comment(text, uuid, uuid, text) from public;
grant execute on function public.deckel_comment(text, uuid, uuid, text) to anon, authenticated;
revoke all on function public.deckel_comments(text, uuid) from public;
grant execute on function public.deckel_comments(text, uuid) to anon, authenticated;
revoke all on function public.deckel_uncomment(text, uuid) from public;
grant execute on function public.deckel_uncomment(text, uuid) to anon, authenticated;
revoke all on function public.deckel_week(text) from public;
grant execute on function public.deckel_week(text) to anon, authenticated;
revoke all on function public.deckel_promille(text, uuid) from public;
grant execute on function public.deckel_promille(text, uuid) to anon, authenticated;
revoke all on function public.deckel_body(text) from public;
grant execute on function public.deckel_body(text) to anon, authenticated;
revoke all on function public.deckel_body_set(text, int, text) from public;
grant execute on function public.deckel_body_set(text, int, text) to anon, authenticated;
update deckel.groups set version = version + 1;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
