-- Deckel: Datenbank fuer das Trinkspiel. Komplett in Supabase ausfuehrbar (SQL Editor oder Migration).
-- Die Tabellen liegen in einem eigenen Schema, das von aussen nicht erreichbar ist.
-- Die App darf nur die Funktionen ganz unten aufrufen; jede prueft den geheimen Zugang des Spielers.
create schema if not exists deckel;
revoke all on schema deckel from public;

create table deckel.groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 1 and 30),
  points jsonb not null,
  version bigint not null default 1,
  created_at timestamptz not null default now()
);
create table deckel.players (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references deckel.groups on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  token_hash bytea not null unique,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index on deckel.players (group_id, lower(name));
create table deckel.drinks (
  id uuid primary key,
  group_id uuid not null references deckel.groups on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  kind text not null,
  label text not null default '' check (char_length(label) <= 40),
  points int not null,
  created_at timestamptz not null default now()
);
create index on deckel.drinks (group_id, created_at desc);
create index on deckel.drinks (player_id, created_at desc);
create table deckel.photos (
  drink_id uuid primary key references deckel.drinks on delete cascade,
  data text not null
);
create table deckel.cheers (
  drink_id uuid not null references deckel.drinks on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  primary key (drink_id, player_id)
);
create index on deckel.cheers (player_id);
alter table deckel.groups enable row level security;
alter table deckel.players enable row level security;
alter table deckel.drinks enable row level security;
alter table deckel.photos enable row level security;
alter table deckel.cheers enable row level security;

create function deckel.default_points() returns jsonb language sql immutable set search_path = '' as
$$ select '{"bier":2,"radler":1,"wein":2,"sekt":2,"shot":2,"longdrink":3,"cocktail":3,"anderes":2,"wasser":1}'::jsonb $$;

create function deckel.me(p_token text) returns deckel.players
language plpgsql stable set search_path = '' as $$
declare r deckel.players;
begin
  select * into r from deckel.players where token_hash = sha256(convert_to(coalesce(p_token,''),'UTF8'));
  if not found then raise exception 'zugang'; end if;
  return r;
end $$;

create function deckel.bump(p_group uuid) returns void language sql set search_path = '' as
$$ update deckel.groups set version = version + 1 where id = p_group $$;

create function deckel.add_player(p_group uuid, p_name text, p_admin boolean) returns text
language plpgsql set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
        n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  if char_length(n) not between 1 and 16 then raise exception 'name'; end if;
  insert into deckel.players (group_id, name, token_hash, is_admin)
    values (p_group, n, sha256(convert_to(t,'UTF8')), p_admin);
  return t;
exception when unique_violation then raise exception 'name_vergeben';
end $$;

-- Ab hier: Funktionen fuer die App -----------------------------------------

create function public.deckel_create(p_group text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g uuid; c text := ''; b bytea; n text := btrim(coalesce(p_group,''));
begin
  if char_length(n) not between 1 and 30 then raise exception 'gruppe'; end if;
  if (select count(*) from deckel.groups where created_at > now() - interval '1 day') >= 200 then
    raise exception 'zu_viele'; end if;
  b := sha256(convert_to(gen_random_uuid()::text,'UTF8'));
  for i in 0..7 loop
    c := c || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b,i) % 32 + 1, 1);
  end loop;
  insert into deckel.groups (code, name, points) values (c, n, deckel.default_points()) returning id into g;
  return jsonb_build_object('token', deckel.add_player(g, p_name, true), 'group', n);
end $$;

create function public.deckel_join(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g deckel.groups; t text;
begin
  select * into g from deckel.groups where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'code'; end if;
  if (select count(*) from deckel.players where group_id = g.id) >= 50 then raise exception 'voll'; end if;
  t := deckel.add_player(g.id, p_name, false);
  perform deckel.bump(g.id);
  return jsonb_build_object('token', t, 'group', g.name);
end $$;

-- Liefert null, wenn sich seit p_version nichts geaendert hat.
create function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups;
begin
  select * into g from deckel.groups where id = m.group_id;
  if g.version = p_version then return null; end if;
  return jsonb_build_object(
    'version', g.version, 'name', g.name, 'code', g.code, 'points', g.points,
    'me', m.id, 'admin', m.is_admin,
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 60) d), '[]'));
end $$;

create function public.deckel_drink(p_token text, p_id uuid, p_kind text, p_label text, p_photo text)
returns int language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; pts int;
begin
  select * into g from deckel.groups where id = m.group_id for update;
  -- Gleicher Eintrag nochmal (schlechtes Netz): nicht doppelt zaehlen.
  select points into pts from deckel.drinks where id = p_id and player_id = m.id;
  if found then return pts; end if;
  pts := (g.points ->> p_kind)::int;
  if pts is null then raise exception 'getraenk'; end if;
  if p_photo is null or length(p_photo) > 300000
     or p_photo !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$' then raise exception 'foto'; end if;
  if (select count(*) from deckel.drinks where player_id = m.id and created_at > now() - interval '1 minute') >= 3
    then raise exception 'zu_schnell'; end if;
  insert into deckel.drinks (id, group_id, player_id, kind, label, points)
    values (p_id, g.id, m.id, p_kind, left(btrim(coalesce(p_label,'')),40), pts);
  insert into deckel.photos values (p_id, p_photo);
  perform deckel.bump(g.id);
  return pts;
end $$;

create function public.deckel_photo(p_token text, p_drink uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return (select f.data from deckel.photos f join deckel.drinks d on d.id = f.drink_id
          where d.id = p_drink and d.group_id = m.group_id);
end $$;

create function public.deckel_cheer(p_token text, p_drink uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not exists (select 1 from deckel.drinks where id = p_drink and group_id = m.group_id) then return; end if;
  delete from deckel.cheers where drink_id = p_drink and player_id = m.id;
  if not found then insert into deckel.cheers values (p_drink, m.id) on conflict do nothing; end if;
  perform deckel.bump(m.group_id);
end $$;

create function public.deckel_delete(p_token text, p_drink uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  delete from deckel.drinks where id = p_drink and group_id = m.group_id and (player_id = m.id or m.is_admin);
  if not found then raise exception 'recht'; end if;
  perform deckel.bump(m.group_id);
end $$;

create function public.deckel_points(p_token text, p_points jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); k text; v text; r jsonb := deckel.default_points();
begin
  if not m.is_admin then raise exception 'recht'; end if;
  for k in select jsonb_object_keys(r) loop
    v := p_points ->> k;
    if v is null or v !~ '^[0-9]{1,2}$' then raise exception 'punkte'; end if;
    r := jsonb_set(r, array[k], to_jsonb(v::int));
  end loop;
  update deckel.groups set points = r, version = version + 1 where id = m.group_id;
end $$;

create function public.deckel_kick(p_token text, p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin or p_player = m.id then raise exception 'recht'; end if;
  delete from deckel.players where id = p_player and group_id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

-- Sich selbst aus der Runde loeschen, mit allen Fotos und Punkten.
create function public.deckel_leave(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  perform 1 from deckel.groups where id = m.group_id for update;
  delete from deckel.players where id = m.id;
  if not exists (select 1 from deckel.players where group_id = m.group_id) then
    delete from deckel.groups where id = m.group_id;
    return;
  end if;
  -- Die Leitung geht an die Person, die am laengsten dabei ist.
  if not exists (select 1 from deckel.players where group_id = m.group_id and is_admin) then
    update deckel.players set is_admin = true
      where id = (select id from deckel.players where group_id = m.group_id order by created_at, id limit 1);
  end if;
  perform deckel.bump(m.group_id);
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'deckel' or (n.nspname = 'public' and p.proname like 'deckel\_%') loop
    execute format('revoke all on function %s from public', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'deckel\_%' loop
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- Tom ist Administrator, Anmelden per Name, optionale PIN fuer Tom. Kann gefahrlos mehrfach laufen.
create table if not exists deckel.sessions (
  token_hash bytea primary key,
  player_id uuid not null references deckel.players on delete cascade
);
create index if not exists sessions_player on deckel.sessions (player_id);
alter table deckel.sessions enable row level security;
alter table deckel.players add column if not exists pin_hash bytea;
alter table deckel.players add column if not exists pin_fails int not null default 0;
alter table deckel.players add column if not exists pin_until timestamptz;
-- Alle bleiben auf ihren Handys angemeldet.
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'deckel' and table_name = 'players' and column_name = 'token_hash') then
    execute 'insert into deckel.sessions select token_hash, id from deckel.players on conflict do nothing';
    execute 'alter table deckel.players drop column token_hash';
  end if;
end $$;
update deckel.players set is_admin = (lower(name) = 'tom');
update deckel.groups set version = version + 1;

create or replace function deckel.me(p_token text) returns deckel.players
language plpgsql stable set search_path = '' as $$
declare r deckel.players;
begin
  select p.* into r from deckel.sessions s join deckel.players p on p.id = s.player_id
    where s.token_hash = sha256(convert_to(coalesce(p_token,''),'UTF8'));
  if not found then raise exception 'zugang'; end if;
  return r;
end $$;

create or replace function deckel.new_session(p_player uuid) returns text
language plpgsql set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into deckel.sessions values (sha256(convert_to(t,'UTF8')), p_player);
  return t;
end $$;

drop function if exists deckel.add_player(uuid, text, boolean);
drop function if exists public.deckel_create(text, text);
drop function if exists public.deckel_join(text, text);

-- Neue Runden legt nur Tom an. Gibt es noch gar keinen Tom, darf die erste Runde ohne Zugang entstehen.
create or replace function public.deckel_new(p_token text, p_group text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players; g uuid; p uuid; c text := ''; b bytea; n text := btrim(coalesce(p_group,''));
begin
  if exists (select 1 from deckel.players where is_admin) then
    m := deckel.me(p_token);
    if not m.is_admin then raise exception 'recht'; end if;
  end if;
  if char_length(n) not between 1 and 30 then raise exception 'gruppe'; end if;
  b := sha256(convert_to(gen_random_uuid()::text,'UTF8'));
  for i in 0..7 loop
    c := c || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b,i) % 32 + 1, 1);
  end loop;
  insert into deckel.groups (code, name, points) values (c, n, deckel.default_points()) returning id into g;
  insert into deckel.players (group_id, name, is_admin, pin_hash) values (g, 'Tom', true, m.pin_hash) returning id into p;
  return jsonb_build_object('token', deckel.new_session(p), 'group', n);
end $$;

-- Gibt es den Namen schon, kommt man in dieses Konto. Sonst entsteht ein neues.
create or replace function public.deckel_join(p_code text, p_name text, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g deckel.groups; p deckel.players; back boolean := true;
        n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  select * into g from deckel.groups where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'code'; end if;
  if char_length(n) not between 1 and 16 then raise exception 'name'; end if;
  select * into p from deckel.players where group_id = g.id and lower(name) = lower(n);
  if not found then
    back := false;
    if (select count(*) from deckel.players where group_id = g.id) >= 50 then raise exception 'voll'; end if;
    insert into deckel.players (group_id, name, is_admin) values (g.id, n, lower(n) = 'tom') returning * into p;
    perform deckel.bump(g.id);
  elsif p.pin_hash is not null then
    if p.pin_until > now() then return jsonb_build_object('pin', 'gesperrt'); end if;
    if coalesce(p_pin,'') = '' then return jsonb_build_object('pin', 'noetig'); end if;
    if sha256(convert_to('deckel' || p_pin,'UTF8')) <> p.pin_hash then
      update deckel.players set pin_fails = (pin_fails + 1) % 5,
        pin_until = case when pin_fails >= 4 then now() + interval '10 minutes' end where id = p.id;
      return jsonb_build_object('pin', 'falsch');
    end if;
    update deckel.players set pin_fails = 0, pin_until = null where id = p.id;
  end if;
  return jsonb_build_object('token', deckel.new_session(p.id), 'group', g.name, 'name', p.name, 'back', back);
end $$;

-- PIN fuer Tom setzen, leer schaltet sie aus. Gilt in allen Runden, in denen dieser Tom sie gesetzt hat.
create or replace function public.deckel_pin(p_token text, p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  if coalesce(p_pin,'') <> '' and p_pin !~ '^[0-9]{4,8}$' then raise exception 'pin'; end if;
  update deckel.players set pin_fails = 0, pin_until = null,
    pin_hash = case when coalesce(p_pin,'') <> '' then sha256(convert_to('deckel' || p_pin,'UTF8')) end where id = m.id;
  -- Andere Handys, auf denen jemand als Tom angemeldet ist, fliegen raus.
  delete from deckel.sessions where player_id = m.id and token_hash <> sha256(convert_to(p_token,'UTF8'));
end $$;

-- Loeschen darf nur noch Tom.
create or replace function public.deckel_delete(p_token text, p_drink uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  delete from deckel.drinks where id = p_drink and group_id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_leave(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;
  delete from deckel.players where id = m.id;
  if not exists (select 1 from deckel.players where group_id = m.group_id) then
    delete from deckel.groups where id = m.group_id;
    return;
  end if;
  perform deckel.bump(m.group_id);
end $$;

-- Punkte nachtraeglich aendern und eigene Getraenke ---------------------------
alter table deckel.groups add column if not exists extra jsonb not null default '[]';
alter table deckel.drinks add column if not exists fixed boolean not null default false;
drop function if exists public.deckel_points(text, jsonb);

-- Punkte einer Sorte aendern, auch fuer schon eingetragene Getraenke.
-- Ohne p_kind entsteht ein neues Getraenk, p_points null blendet ein eigenes wieder aus.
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
    if jsonb_array_length(g.extra) >= 40 then raise exception 'zu_viele_sorten'; end if;
    k := 'x' || replace(gen_random_uuid()::text, '-', '');
    update deckel.groups set extra = extra || jsonb_build_object('id', k, 'name', n,
      'icon', case when deckel.default_points() ? p_icon then p_icon else 'anderes' end) where id = g.id;
  elsif not g.points ? k then raise exception 'getraenk';
  elsif p_points is null then
    if deckel.default_points() ? k then raise exception 'recht'; end if;
    update deckel.groups set points = points - k where id = g.id;
    perform deckel.bump(g.id);
    return;
  end if;
  update deckel.groups set points = jsonb_set(points, array[k], to_jsonb(p_points)) where id = g.id;
  update deckel.drinks set points = p_points where group_id = g.id and kind = k and not fixed;
  perform deckel.bump(g.id);
end $$;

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
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 60) d), '[]'));
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'deckel' or (n.nspname = 'public' and p.proname like 'deckel\_%') loop
    execute format('revoke all on function %s from public', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'deckel\_%' loop
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Fotos nach 30 Tagen loeschen. Eintrag und Punkte bleiben. Kann gefahrlos mehrfach laufen.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function deckel.cleanup() returns void language sql set search_path = '' as $$
  delete from deckel.photos f using deckel.drinks d
    where d.id = f.drink_id and d.created_at < now() - interval '30 days'
$$;
revoke all on function deckel.cleanup() from public;

-- Laeuft jede Nacht um 4:30 Uhr (UTC).
select cron.schedule('deckel-fotos', '30 4 * * *', 'select deckel.cleanup()');

-- Tom erreicht unter "Fotos" jetzt die letzten 200 statt 60 Eintraege.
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
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Profilbilder und Getraenke-Statistik je Spieler. Kann gefahrlos mehrfach laufen.
create table if not exists deckel.avatars (
  player_id uuid primary key references deckel.players on delete cascade,
  data text not null,
  at timestamptz not null default now()
);
alter table deckel.avatars enable row level security;

-- Jeder aendert nur sein eigenes Bild. Tom darf fremde Bilder entfernen (p_photo null).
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
    insert into deckel.avatars values (t, p_photo, now())
      on conflict (player_id) do update set data = excluded.data, at = excluded.at;
  end if;
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_avatar(p_token text, p_player uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return (select a.data from deckel.avatars a join deckel.players p on p.id = a.player_id
          where p.id = p_player and p.group_id = m.group_id);
end $$;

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
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

revoke all on function public.deckel_avatar_set(text, text, uuid) from public;
revoke all on function public.deckel_avatar(text, uuid) from public;
grant execute on function public.deckel_avatar_set(text, text, uuid) to anon, authenticated;
grant execute on function public.deckel_avatar(text, uuid) to anon, authenticated;
update deckel.groups set version = version + 1;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Gruppenchat. Kann gefahrlos mehrfach laufen.
create sequence if not exists deckel.message_n;
create table if not exists deckel.messages (
  id uuid primary key,
  n bigint not null default nextval('deckel.message_n'),   -- steigt auch beim Loeschen, damit alle Handys es mitbekommen
  group_id uuid not null references deckel.groups on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  text text check (char_length(text) between 1 and 500),   -- null: geloescht
  at timestamptz not null default now()
);
create index if not exists messages_group on deckel.messages (group_id, n desc);
create index if not exists messages_player on deckel.messages (player_id, at desc);
alter table deckel.messages enable row level security;

create or replace function public.deckel_say(p_token text, p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t text := btrim(coalesce(p_text,''), E' \n\r\t');
begin
  if char_length(t) not between 1 and 500 then raise exception 'text'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;   -- haelt n in der Gruppe in Reihenfolge
  if exists (select 1 from deckel.messages where id = p_id) then return; end if;
  if (select count(*) from deckel.messages where player_id = m.id and at > now() - interval '1 minute') >= 30 then
    raise exception 'chat_schnell'; end if;
  insert into deckel.messages (id, group_id, player_id, text) values (p_id, m.group_id, m.id, t);
end $$;

-- Neue und geloeschte Nachrichten seit p_after, beim ersten Laden die letzten 200.
create or replace function public.deckel_chat(p_token text, p_after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'n',x.n,'player',x.player_id,'text',x.text,'at',x.at) order by x.n)
    from (select * from deckel.messages where group_id = m.group_id and n > coalesce(p_after,0) order by n desc limit 200) x), '[]');
end $$;

create or replace function public.deckel_unsay(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;
  update deckel.messages set text = null, n = nextval('deckel.message_n') where id = p_id and group_id = m.group_id;
end $$;

revoke all on function public.deckel_say(text, uuid, text) from public;
revoke all on function public.deckel_chat(text, bigint) from public;
revoke all on function public.deckel_unsay(text, uuid) from public;
grant execute on function public.deckel_say(text, uuid, text) to anon, authenticated;
grant execute on function public.deckel_chat(text, bigint) to anon, authenticated;
grant execute on function public.deckel_unsay(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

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

-- Busfahrer ------------------------------------------------------------------
-- Spiel "Busfahrer", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen.
-- Karten sind Zahlen: c % 8 ist der Wert (0 = 7 bis 7 = Ass), c / 8 % 4 die Farbe (0 Kreuz, 1 Pik, 2 Herz, 3 Karo).
create table if not exists deckel.bus (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','raten','pyramide','bus','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  round int not null default 0,
  deck int[] not null default '{}',
  pyr int[] not null default '{}',
  shown int not null default 0,
  driver uuid,
  line int[] not null default '{}',
  pos int not null default 0,                 -- so viele Karten der Fahrt sind offen
  crash boolean not null default false,
  fails int not null default 0,
  log jsonb not null default '[]',            -- wer trinkt gerade was: [{k: step, to, from, s}]
  changed_at timestamptz not null default now()
);
create table if not exists deckel.bus_players (
  group_id uuid not null references deckel.bus on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  hand int[] not null default '{}',
  ok boolean,                                 -- Ergebnis der aktuellen Frage, null: noch nicht geraten
  owes int not null default 0,                -- so viele Schlucke muss man noch verteilen
  drunk int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists bus_players_player on deckel.bus_players (player_id);
alter table deckel.bus enable row level security;
alter table deckel.bus_players enable row level security;

create or replace function deckel.bus_deck(p_n int) returns int[] language sql volatile set search_path = '' as
$$ select array_agg(c order by random()) from generate_series(0, 32 * p_n - 1) c $$;

-- So viele Schlucke zaehlt die n-te Karte der Pyramide. In jeder Reihe (1 unten bis 5 oben) liegen die Karten abwechselnd
-- hochkant und quer: hochkant zaehlt die Reihe, quer das Doppelte (2, 4, 6, 8). Gleich wie pyrSips in app.js.
create or replace function deckel.bus_row(p_n int) returns int language sql immutable set search_path = '' as
$$ select (array[1,2,1,2,1, 2,4,2,4, 3,6,3, 4,8, 5])[p_n] $$;

create or replace function deckel.bus_drink(p_group uuid, p_to uuid, p_from uuid, p_s int) returns void
language plpgsql set search_path = '' as $$
begin
  update deckel.bus_players set drunk = drunk + p_s where group_id = p_group and player_id = p_to;
  update deckel.bus b set log = coalesce((select jsonb_agg(x) from jsonb_array_elements(b.log) x where (x->>'k')::int >= b.step - 1), '[]')
    || jsonb_build_object('k', b.step, 'to', p_to, 'from', p_from, 's', p_s) where b.group_id = p_group;
end $$;

-- Was ein Handy sehen darf: nie den Stapel, nie verdeckte Karten, nie die Hand der anderen.
create or replace function deckel.bus_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', b.v, 'phase', b.phase, 'step', b.step, 'round', b.round, 'shown', b.shown,
    'age', floor(extract(epoch from now() - b.changed_at)),
    'host', (select player_id from deckel.bus_players where group_id = b.group_id and not gone order by player_id <> b.host, seat limit 1),
    'pyr', to_jsonb(b.pyr[1:b.shown]), 'driver', b.driver, 'line', to_jsonb(b.line[1:b.pos]), 'crash', b.crash, 'fails', b.fails, 'log', b.log,
    'hand', (select to_jsonb(hand) from deckel.bus_players where group_id = b.group_id and player_id = p_me and not gone),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'cards', cardinality(p.hand),
        'ok', p.ok, 'owes', p.owes, 'drunk', p.drunk, 'card', case when b.phase = 'raten' then p.hand[b.round] end) order by p.seat)
      from deckel.bus_players p where p.group_id = b.group_id), '[]'))
  from deckel.bus b where b.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_bus(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.bus where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.bus_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"players":[],"log":[]}'::jsonb);
end $$;

create or replace function public.deckel_bus_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  b deckel.bus; me deckel.bus_players; playing boolean; idle boolean; lead uuid; n int; c int; r int; s int; good boolean; a int; z int; t uuid; d jsonb;
begin
  insert into deckel.bus (group_id) values (g) on conflict do nothing;
  select * into b from deckel.bus where group_id = g for update;
  select * into me from deckel.bus_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - b.changed_at > interval '20 seconds';          -- danach duerfen alle weitermachen
  select player_id into lead from deckel.bus_players where group_id = g and not gone order by player_id <> b.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Erst nach 30 Minuten Stillstand geht ein neues Spiel auf.
    if b.phase not in ('aus','ende') and lead is not null and now() - b.changed_at < interval '30 minutes' then
      return deckel.bus_view(g, m.id); end if;
    delete from deckel.bus_players where group_id = g;
    insert into deckel.bus_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.bus set phase = 'lobby', host = m.id, step = step + 1, round = 0, deck = '{}', pyr = '{}', shown = 0,
      driver = null, line = '{}', pos = 0, crash = false, fails = 0, log = '[]' where group_id = g;

  elsif p_do = 'join' then
    if b.phase <> 'lobby' then raise exception 'bus_laeuft'; end if;
    if playing then return deckel.bus_view(g, m.id); end if;
    select count(*), coalesce(max(seat), 0) + 1 into n, c from deckel.bus_players where group_id = g;
    if n >= 12 then raise exception 'bus_voll'; end if;
    insert into deckel.bus_players (group_id, player_id, seat) values (g, m.id, c);

  elsif p_do = 'leave' then
    if not playing or b.phase in ('aus','ende') then return deckel.bus_view(g, m.id); end if;
    if b.phase = 'lobby' then delete from deckel.bus_players where group_id = g and player_id = m.id;
    else update deckel.bus_players set gone = true, owes = 0 where group_id = g and player_id = m.id; end if;
    select count(*) into n from deckel.bus_players where group_id = g and not gone;
    if n = 0 or (b.phase = 'pyramide' and n < 2) then update deckel.bus set phase = 'aus' where group_id = g;
    elsif b.phase = 'bus' and b.driver = m.id then update deckel.bus set phase = 'ende', step = step + 1 where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.bus set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from b.step then return deckel.bus_view(g, m.id);

  elsif p_do = 'start' then
    if b.phase <> 'lobby' then return deckel.bus_view(g, m.id); end if;
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    select count(*) into n from deckel.bus_players where group_id = g;
    if n < 3 then raise exception 'bus_wenige'; end if;
    -- 32 Karten reichen fuer 4 Leute (16 + 15). Ab 5 kommen zwei Blaetter zusammen, das reicht bis 12 (48 + 15).
    -- Vier zufaellige Karten fuer jeden, dann liegt sofort die erste Karte der Pyramide offen
    update deckel.bus set deck = deckel.bus_deck(case when n > 4 then 2 else 1 end) where group_id = g returning * into b;
    update deckel.bus_players p set hand = b.deck[4 * o.i - 3 : 4 * o.i] from (select player_id, row_number() over (order by seat)::int i
      from deckel.bus_players where group_id = g) o where p.group_id = g and p.player_id = o.player_id;
    update deckel.bus set phase = 'pyramide', pyr = b.deck[4 * n + 1 : 4 * n + 15], deck = '{}', shown = 1, step = step + 1 where group_id = g;

  -- Eine passende Karte legen ist freiwillig. Dass jemand eine hat und behaelt, erfaehrt niemand.
  elsif p_do = 'lay' and b.phase = 'pyramide' then
    select i into n from generate_subscripts(me.hand, 1) i where me.hand[i] % 8 = b.pyr[b.shown] % 8 limit 1;
    if n is null then return deckel.bus_view(g, m.id); end if;
    update deckel.bus_players set hand = hand[1:n-1] || hand[n+1:], owes = owes + deckel.bus_row(b.shown) where group_id = g and player_id = m.id;

  -- Alle offenen Schlucke auf einmal verteilen, auch auf mehrere: {"Spieler": Schlucke, ...}
  elsif p_do = 'give' and b.phase = 'pyramide' then
    if me.owes < 1 then return deckel.bus_view(g, m.id); end if;
    begin
      d := p_arg::jsonb;
      select sum(value::int), bool_and(value::int > 0 and key::uuid <> m.id and exists (select 1 from deckel.bus_players where group_id = g and player_id = key::uuid and not gone))
        into n, good from jsonb_each_text(d);
    exception when others then raise exception 'bus_zug'; end;
    if n is distinct from me.owes or good is not true then raise exception 'bus_zug'; end if;
    update deckel.bus_players set owes = 0 where group_id = g and player_id = m.id;
    perform deckel.bus_drink(g, key::uuid, m.id, value::int) from jsonb_each_text(d);

  elsif p_do = 'drive' and b.phase = 'bus' then
    if b.crash then return deckel.bus_view(g, m.id); end if;
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    if p_arg is null or not p_arg = any (case b.pos when 0 then array['rot','schwarz'] when 1 then array['hoch','tief']
      when 2 then array['innen','aussen'] else array['0','1','2','3'] end) then raise exception 'bus_zug'; end if;
    c := b.line[b.pos + 1]; r := c % 8; s := c / 8 % 4;
    a := least(b.line[1] % 8, b.line[2] % 8); z := greatest(b.line[1] % 8, b.line[2] % 8);
    -- Kommt der gleiche Wert, zaehlen beide Antworten
    good := case p_arg when 'rot' then s >= 2 when 'schwarz' then s < 2 when 'hoch' then r >= b.line[1] % 8 when 'tief' then r <= b.line[1] % 8
      when 'innen' then r >= a and r <= z when 'aussen' then r <= a or r >= z else s = p_arg::int end;
    if good then
      update deckel.bus set pos = pos + 1, step = step + 1, phase = case when b.pos = 3 then 'ende' else 'bus' end where group_id = g;
    else
      update deckel.bus set pos = pos + 1, step = step + 1, crash = true, fails = fails + 1 where group_id = g;
      perform deckel.bus_drink(g, b.driver, null, 1);
    end if;

  elsif p_do = 'next' and b.phase = 'pyramide' then
    if not idle and (m.id <> lead or exists (select 1 from deckel.bus_players where group_id = g and not gone and owes > 0)) then
      raise exception 'bus_warten'; end if;
    -- Gewartet wird nur auf Leute, die gelegt haben und noch verteilen. Sind sie weg, verfallen die Schlucke.
    update deckel.bus_players set owes = 0 where group_id = g;
    if b.shown < 15 then
      update deckel.bus set shown = shown + 1, step = step + 1 where group_id = g;
    else
      -- Die meisten Karten uebrig, bei Gleichstand entscheidet das Los
      select player_id into t from deckel.bus_players where group_id = g and not gone order by cardinality(hand) desc, random() limit 1;
      update deckel.bus set phase = 'bus', driver = t, line = (deckel.bus_deck(1))[1:4], pos = 0, step = step + 1 where group_id = g;
    end if;

  elsif p_do = 'next' and b.phase = 'bus' and b.crash then
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    update deckel.bus set line = (deckel.bus_deck(1))[1:4], pos = 0, crash = false, step = step + 1 where group_id = g;
  else raise exception 'bus_zug';
  end if;
  update deckel.bus set v = v + 1, changed_at = now() where group_id = g;
  return deckel.bus_view(g, m.id);
end $$;

-- Ein Spiel nach den alten Regeln kann nicht weiterlaufen
update deckel.bus set phase = 'aus', v = v + 1 where phase in ('raten','pyramide','bus') and round > 0;
-- Frueher stand in owes die Zahl der passenden Karten
update deckel.bus_players set owes = 0 where owes > 0;

revoke all on function public.deckel_bus(text, bigint) from public;
revoke all on function public.deckel_bus_do(text, text, text, int) from public;
grant execute on function public.deckel_bus(text, bigint) to anon, authenticated;
grant execute on function public.deckel_bus_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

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

-- Prost oder Pflicht ---------------------------------------------------------
-- Spiel "Prost oder Pflicht", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Die Karten stehen in karten.js. Wer das Spiel startet, schickt den gemischten Stapel mit; hier wird er nur geprueft und verteilt.
create table if not exists deckel.cards (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','karte','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  deck jsonb not null default '[]',           -- [{k: Art, t: Text, p: Strafe nach der Antwort, s: Schlucke, a: Antwort, o: [zwei Moeglichkeiten], z: Sekunden, m: 1 = Hoechststrafe}]
  pos int not null default 0,
  who uuid[] not null default '{}',           -- wer fuer {A} und {B} eingesetzt wird
  shown boolean not null default false,       -- Abstimmung aufgeloest oder Strafe aufgedeckt
  broken boolean not null default false,      -- vorzeitig zu Ende, weil Leute ausgestiegen sind
  changed_at timestamptz not null default now()
);
create table if not exists deckel.cards_players (
  group_id uuid not null references deckel.cards on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  turns int not null default 0,               -- wie oft schon als {A} dran
  hits int not null default 0,                -- wie oft davon mit Hoechststrafe
  vote text,                                  -- Spieler-ID oder 0/1
  primary key (group_id, player_id)
);
create index if not exists cards_players_player on deckel.cards_players (player_id);
alter table deckel.cards enable row level security;
alter table deckel.cards_players enable row level security;

create or replace function deckel.cards_wait(p_phase text) returns int language sql immutable set search_path = '' as
$$ select case p_phase when 'karte' then 25 when 'ende' then 60 else 20 end $$;

-- Was ein Handy sehen darf: nur die aktuelle Karte, und Stimmen erst nach dem Aufloesen
create or replace function deckel.cards_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', c.v, 'phase', c.phase, 'step', c.step, 'pos', c.pos, 'n', jsonb_array_length(c.deck), 'broken', c.broken, 'shown', c.shown, 'reveal', true,
    'age', floor(extract(epoch from now() - c.changed_at)), 'wait', deckel.cards_wait(c.phase),
    'host', (select player_id from deckel.cards_players where group_id = c.group_id and not gone order by player_id <> c.host, seat limit 1),
    'card', case when c.phase = 'karte' then c.deck -> c.pos end, 'who', to_jsonb(c.who),
    'mine', (select vote from deckel.cards_players where group_id = c.group_id and player_id = p_me),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'ready', p.vote is not null)
        || case when c.shown and c.phase = 'karte' then jsonb_build_object('n',
            (select count(*) from deckel.cards_players q where q.group_id = c.group_id and not q.gone and q.vote = p.player_id::text),
            'side', case when c.deck -> c.pos ->> 'k' = 'lager' then p.vote end) else '{}' end order by p.seat)
      from deckel.cards_players p where p.group_id = c.group_id), '[]'))
  from deckel.cards c where c.group_id = p_group
$$;

-- Karte p_pos aufdecken und auslosen, wen sie trifft. Dran ist, wer bisher am seltensten dran war.
create or replace function deckel.cards_turn(p_group uuid, p_pos int) returns void
language plpgsql set search_path = '' as $$
declare c jsonb; hard boolean; a uuid; b uuid;
begin
  select deck -> p_pos into c from deckel.cards where group_id = p_group;
  hard := coalesce(c ->> 'm', '') = '1';
  select player_id into a from deckel.cards_players where group_id = p_group and not gone order by case when hard then hits else 0 end, turns, random() limit 1;
  select player_id into b from deckel.cards_players where group_id = p_group and not gone and player_id <> a order by random() limit 1;
  if position('{A}' in c ->> 't') > 0 then
    update deckel.cards_players set turns = turns + 1, hits = hits + hard::int where group_id = p_group and player_id = a;
  end if;
  update deckel.cards_players set vote = null where group_id = p_group;
  update deckel.cards set pos = p_pos, who = array[a, b], shown = false, step = step + 1 where group_id = p_group;
end $$;

-- Nach einer Stimme oder einem Ausstieg: aufloesen, wenn alle abgestimmt haben, oder Schluss, wenn zu wenige da sind
create or replace function deckel.cards_check(p_group uuid) returns void
language plpgsql set search_path = '' as $$
declare c deckel.cards; n int; todo int;
begin
  select * into c from deckel.cards where group_id = p_group;
  if c.phase <> 'karte' then return; end if;
  select count(*), count(*) filter (where vote is null) into n, todo from deckel.cards_players where group_id = p_group and not gone;
  if n < 3 then update deckel.cards set phase = case when n = 0 then 'aus' else 'ende' end, broken = true, step = step + 1 where group_id = p_group;
  elsif todo = 0 and not c.shown and c.deck -> c.pos ->> 'k' in ('wahl','lager') then
    update deckel.cards set shown = true, step = step + 1 where group_id = p_group;
  end if;
end $$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_cards(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.cards where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.cards_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"wait":20,"players":[]}'::jsonb);
end $$;

create or replace function public.deckel_cards_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  c deckel.cards; me deckel.cards_players; playing boolean; idle boolean; lead uuid; n int; s int; k text; d jsonb;
begin
  insert into deckel.cards (group_id) values (g) on conflict do nothing;
  select * into c from deckel.cards where group_id = g for update;
  select * into me from deckel.cards_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - c.changed_at > make_interval(secs => deckel.cards_wait(c.phase));
  select player_id into lead from deckel.cards_players where group_id = g and not gone order by player_id <> c.host, seat limit 1;
  k := case when c.phase = 'karte' then c.deck -> c.pos ->> 'k' end;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Erst nach 30 Minuten Stillstand geht ein neues Spiel auf.
    if c.phase not in ('aus','ende') and lead is not null and now() - c.changed_at < interval '30 minutes' then
      return deckel.cards_view(g, m.id); end if;
    -- Direkt nach einem Spiel bleiben die Leute zusammen
    delete from deckel.cards_players where group_id = g and (gone or c.phase <> 'ende' or now() - c.changed_at >= interval '30 minutes');
    select count(*), coalesce(max(seat), 0) + 1 into n, s from deckel.cards_players where group_id = g and player_id <> m.id;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.cards_players (group_id, player_id, seat) values (g, m.id, s) on conflict do nothing;
    update deckel.cards_players set turns = 0, hits = 0, vote = null where group_id = g;
    update deckel.cards set phase = 'lobby', host = m.id, step = step + 1, deck = '[]', pos = 0, who = '{}', shown = false, broken = false where group_id = g;

  elsif p_do = 'join' then
    -- Mitspielen geht auch mitten im Spiel
    if c.phase not in ('lobby','karte') then raise exception 'bus_zug'; end if;
    if playing then return deckel.cards_view(g, m.id); end if;
    select count(*) filter (where not gone), coalesce(max(seat), 0) + 1 into n, s from deckel.cards_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.cards_players (group_id, player_id, seat, turns, hits)
      select g, m.id, s, coalesce(min(turns), 0), coalesce(min(hits), 0) from deckel.cards_players where group_id = g and not gone
      on conflict (group_id, player_id) do update set gone = false, vote = null,
        turns = greatest(cards_players.turns, excluded.turns), hits = greatest(cards_players.hits, excluded.hits);

  elsif p_do = 'leave' then
    if not playing or c.phase in ('aus','ende') then return deckel.cards_view(g, m.id); end if;
    if c.phase = 'lobby' then
      delete from deckel.cards_players where group_id = g and player_id = m.id;
      if not exists (select 1 from deckel.cards_players where group_id = g) then update deckel.cards set phase = 'aus' where group_id = g; end if;
    else
      update deckel.cards_players set gone = true, vote = null where group_id = g and player_id = m.id;
      perform deckel.cards_check(g);
    end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.cards set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from c.step then return deckel.cards_view(g, m.id);

  elsif p_do = 'start' and c.phase in ('lobby','ende') then
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    delete from deckel.cards_players where group_id = g and gone;
    select count(*) into n from deckel.cards_players where group_id = g;
    if n < 3 then raise exception 'bus_wenige'; end if;
    if p_arg is null or octet_length(p_arg) > 60000 then raise exception 'bus_zug'; end if;
    begin d := p_arg::jsonb; exception when others then raise exception 'bus_zug'; end;
    if jsonb_typeof(d) <> 'array' then raise exception 'bus_zug'; end if;
    if jsonb_array_length(d) not between 1 and 100 or exists (select 1 from jsonb_array_elements(d) x where
         coalesce(x ->> 'k', '') not in ('wahl','lager','frage','aufgabe') or coalesce(length(x ->> 't'), 0) not between 1 and 400
         or (x ->> 'k' = 'lager' and coalesce(jsonb_typeof(x -> 'o'), '') <> 'array')) then raise exception 'bus_zug'; end if;
    update deckel.cards_players set turns = 0, hits = 0 where group_id = g;
    update deckel.cards set phase = 'karte', deck = d, broken = false where group_id = g;
    perform deckel.cards_turn(g, 0);

  elsif p_do = 'vote' and k in ('wahl','lager') and not c.shown then
    if k = 'lager' then if p_arg is null or p_arg not in ('0','1') then raise exception 'bus_zug'; end if;
    elsif not exists (select 1 from deckel.cards_players where group_id = g and not gone and player_id::text = p_arg) then raise exception 'liar_wahl'; end if;
    update deckel.cards_players set vote = p_arg where group_id = g and player_id = m.id;
    perform deckel.cards_check(g);

  elsif p_do = 'reveal' and k in ('frage','aufgabe') then
    -- Es wurde geantwortet, jetzt sehen alle die Strafe. step bleibt gleich, sonst zaehlt cards_result die Hoechststrafe doppelt.
    if c.shown then return deckel.cards_view(g, m.id); end if;
    update deckel.cards set shown = true where group_id = g;

  elsif p_do = 'next' and c.phase = 'karte' then
    if k in ('wahl','lager') and not c.shown then
      -- Ohne jemanden aufloesen, der nicht mehr reagiert
      if not idle or me.vote is null then raise exception 'bus_warten'; end if;
      update deckel.cards set shown = true, step = step + 1 where group_id = g;
    elsif c.pos + 1 >= jsonb_array_length(c.deck) then update deckel.cards set phase = 'ende', step = step + 1 where group_id = g;
    else perform deckel.cards_turn(g, c.pos + 1);
    end if;
  else raise exception 'bus_zug';
  end if;
  update deckel.cards set v = v + 1, changed_at = now() where group_id = g;
  return deckel.cards_view(g, m.id);
end $$;

revoke all on function public.deckel_cards(text, bigint) from public;
revoke all on function public.deckel_cards_do(text, text, text, int) from public;
grant execute on function public.deckel_cards(text, bigint) to anon, authenticated;
grant execute on function public.deckel_cards_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Spiele-Rangliste: Siege und Titel aus "Finde den Luegner", Busfahrer und Picolo. Kann gefahrlos mehrfach laufen.
-- Die Spiele selbst und die Punkte fuer Getraenke bleiben unveraendert. Gezaehlt wird ab dem Freischalten.
create table if not exists deckel.results (
  ref uuid not null,                          -- eine Partie
  player_id uuid not null references deckel.players on delete cascade,
  group_id uuid not null references deckel.groups on delete cascade,
  game text not null check (game in ('luegner','bus','picolo')),
  win boolean,                                -- null: Ereignis ohne Partie (Hoechststrafe)
  mark text check (mark in ('luege','spuer','fahrer','strafe')),
  at timestamptz not null default now(),
  primary key (ref, player_id)
);
create index if not exists results_group on deckel.results (group_id, at);
create index if not exists results_player on deckel.results (player_id);
alter table deckel.results enable row level security;

-- Finde den Luegner: Wer unentdeckt luegt, gewinnt. Sind alle Luegner erwischt, gewinnen alle Ehrlichen.
-- Erwischt heisst wie in app.js (isCaught): bei den Stimmen eindeutig unter den ersten k, bei Gleichstand kommt man davon.
create or replace function deckel.liar_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid := gen_random_uuid();
begin
  with p as (select player_id, liar, votes from deckel.liar_players where group_id = new.group_id and not gone),
  n as (select p.*, (select count(*) from p q where p.player_id = any (q.votes)) n from p),
  c as (select n.*, n.n > 0 and (select count(*) from n o where o.n >= n.n) <= new.want caught from n),
  a as (select count(*) filter (where liar and caught) = new.want everyone from c)
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select r, c.player_id, new.group_id, 'luegner', case when c.liar then not c.caught else a.everyone end,
    case when c.liar then case when not c.caught then 'luege' end
      when exists (select 1 from c l where l.liar and l.player_id = any (c.votes)) then 'spuer' end
  from c, a;
  return null;
exception when others then return null;       -- die Rangliste darf nie ein Spiel aufhalten
end $$;
drop trigger if exists liar_result on deckel.liar;
create trigger liar_result after update on deckel.liar for each row
  when (old.phase = 'wahl' and new.phase = 'ende' and not new.broken) execute function deckel.liar_result();

-- Busfahrer: Wer nach der Pyramide die wenigsten Karten hat, gewinnt (bei Gleichstand mehrere). Der Fahrer nie.
create or replace function deckel.bus_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid := gen_random_uuid();
begin
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select r, player_id, new.group_id, 'bus', player_id <> new.driver and cardinality(hand) =
      (select min(cardinality(hand)) from deckel.bus_players where group_id = new.group_id and not gone and player_id <> new.driver),
    case when player_id = new.driver then 'fahrer' end
  from deckel.bus_players where group_id = new.group_id and not gone;
  return null;
exception when others then return null;
end $$;
drop trigger if exists bus_result on deckel.bus;
create trigger bus_result after update on deckel.bus for each row
  when (old.phase = 'pyramide' and new.phase = 'bus') execute function deckel.bus_result();

-- Picolo hat keinen Sieger. Gezaehlt wird nur, wen die Hoechststrafe trifft.
create or replace function deckel.cards_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c jsonb := new.deck -> new.pos; r uuid := gen_random_uuid();
begin
  if coalesce(c ->> 'm', '') <> '1' then return null; end if;
  if c ->> 'k' = 'wahl' then
    if not new.shown then return null; end if;
    insert into deckel.results (ref, player_id, group_id, game, mark)
    select r, x.player_id, new.group_id, 'picolo', 'strafe' from (
      select p.player_id, count(q.player_id) n, max(count(q.player_id)) over () top from deckel.cards_players p
        left join deckel.cards_players q on q.group_id = p.group_id and not q.gone and q.vote = p.player_id::text
        where p.group_id = new.group_id and not p.gone group by p.player_id) x where x.n > 0 and x.n = x.top;
  elsif position('{A}' in c ->> 't') > 0 and new.who[1] is not null then
    insert into deckel.results (ref, player_id, group_id, game, mark) values (r, new.who[1], new.group_id, 'picolo', 'strafe');
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists cards_result on deckel.cards;
create trigger cards_result after update on deckel.cards for each row
  when (new.phase = 'karte' and new.step <> old.step) execute function deckel.cards_result();

-- Partien an einem Handy laufen ohne Server. Das Handy meldet hinterher Namen und Ergebnis; wer die App nicht hat, zaehlt nicht mit.
create or replace function public.deckel_result(p_token text, p_id uuid, p_game text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_game is null or p_game not in ('luegner','picolo') or p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bus_zug'; end if;
  if jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'bus_zug'; end if;
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select distinct on (p.id) p_id, p.id, m.group_id, p_game, case when p_game = 'luegner' then coalesce((x ->> 'win')::boolean, false) end,
    case when p_game = 'picolo' then 'strafe' when x ->> 'mark' in ('luege','spuer') then x ->> 'mark' end
  from jsonb_array_elements(p_rows) x join deckel.players p on p.group_id = m.group_id and p.name = x ->> 'name'
  on conflict do nothing;
end $$;

-- Die Tabelle fuer einen Zeitraum, ohne p_since fuer immer
create or replace function public.deckel_results(p_token text, p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(player_id, d) from (
    select player_id, jsonb_build_object('wins', count(*) filter (where win), 'games', count(win),
      'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
      'bus', count(*) filter (where win and game = 'bus'), 'fahrer', count(*) filter (where mark = 'fahrer'),
      'strafe', count(*) filter (where mark = 'strafe')) d
    from deckel.results where group_id = m.group_id and (p_since is null or at >= p_since) group by player_id) x), '{}');
end $$;

revoke all on function deckel.liar_result() from public;
revoke all on function deckel.bus_result() from public;
revoke all on function deckel.cards_result() from public;
revoke all on function public.deckel_result(text, uuid, text, jsonb) from public;
revoke all on function public.deckel_results(text, timestamptz) from public;
grant execute on function public.deckel_result(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.deckel_results(text, timestamptz) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Meilensteine und Abzeichen im Profil. Kann gefahrlos mehrfach laufen.
-- Nichts wird geloescht: Getraenke, Fotos, Punkte und Siege bleiben, wie sie sind. Braucht update-siege.sql.
-- Neue Ereignisse: 'spiel' = eine Partie Picolo gespielt, 'glueck' = Busfahrt beim ersten Versuch geschafft
alter table deckel.results drop constraint if exists results_mark_check;
alter table deckel.results add constraint results_mark_check check (mark in ('luege','spuer','fahrer','strafe','spiel','glueck'));

-- Picolo zaehlt als gespielt, sobald die zehnte Karte liegt. So zaehlt auch ein Stapel, den niemand zu Ende spielt.
create or replace function deckel.cards_played() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid := gen_random_uuid();
begin
  insert into deckel.results (ref, player_id, group_id, game, mark)
    select r, player_id, new.group_id, 'picolo', 'spiel' from deckel.cards_players where group_id = new.group_id and not gone;
  return null;
exception when others then return null;       -- Abzeichen duerfen nie ein Spiel aufhalten
end $$;
drop trigger if exists cards_played on deckel.cards;
create trigger cards_played after update on deckel.cards for each row
  when (new.phase = 'karte' and new.pos = 9 and old.pos <> 9) execute function deckel.cards_played();

-- Alle vier Fragen der Busfahrt richtig, ohne einen einzigen Fehler
create or replace function deckel.bus_lucky() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into deckel.results (ref, player_id, group_id, game, mark) values (gen_random_uuid(), new.driver, new.group_id, 'bus', 'glueck');
  return null;
exception when others then return null;
end $$;
drop trigger if exists bus_lucky on deckel.bus;
create trigger bus_lucky after update on deckel.bus for each row
  when (old.phase = 'bus' and new.phase = 'ende' and new.pos = 4 and new.fails = 0) execute function deckel.bus_lucky();

-- Wie in update-siege.sql, dazu meldet Picolo an einem Handy jetzt auch die gespielte Partie
create or replace function public.deckel_result(p_token text, p_id uuid, p_game text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_game is null or p_game not in ('luegner','picolo') or p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bus_zug'; end if;
  if jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'bus_zug'; end if;
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select distinct on (p.id) p_id, p.id, m.group_id, p_game, case when p_game = 'luegner' then coalesce((x ->> 'win')::boolean, false) end,
    case when p_game = 'picolo' then case when x ->> 'mark' = 'spiel' then 'spiel' else 'strafe' end when x ->> 'mark' in ('luege','spuer') then x ->> 'mark' end
  from jsonb_array_elements(p_rows) x join deckel.players p on p.group_id = m.group_id and p.name = x ->> 'name'
  on conflict do nothing;
end $$;

-- Die Zaehler fuer alle in der Runde, immer ueber die ganze Zeit. Jeder Eintrag hatte ein Foto, auch wenn es nach 30 Tagen geloescht ist.
create or replace function public.deckel_milestones(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(p.id, coalesce(d.x, '{}') || coalesce(r.x, '{}')) from deckel.players p
    left join (select player_id, jsonb_build_object('bilder', count(*), 'drinks', count(*) filter (where kind <> 'wasser')) x
      from deckel.drinks where group_id = m.group_id group by player_id) d on d.player_id = p.id
    left join (select player_id, jsonb_build_object(
        'luegner', count(*) filter (where game = 'luegner' and win is not null), 'bus', count(*) filter (where game = 'bus' and win is not null),
        'picolo', count(*) filter (where mark = 'spiel'), 'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
        'fahrer', count(*) filter (where mark = 'fahrer'), 'glueck', count(*) filter (where mark = 'glueck')) x
      from deckel.results where group_id = m.group_id group by player_id) r on r.player_id = p.id
    where p.group_id = m.group_id), '{}');
end $$;

revoke all on function deckel.cards_played() from public;
revoke all on function deckel.bus_lucky() from public;
revoke all on function public.deckel_result(text, uuid, text, jsonb) from public;
revoke all on function public.deckel_milestones(text) from public;
grant execute on function public.deckel_result(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.deckel_milestones(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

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
-- Spiel "Pferderennen", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Karten sind Zahlen: c / 13 ist die Farbe (0 Kreuz, 1 Pik, 2 Herz, 3 Karo), c % 13 der Wert (0 = 2 bis 11 = Koenig). Die Asse (12) sind die Pferde.
create table if not exists deckel.horse (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Rennen
  phase text not null default 'aus' check (phase in ('aus','wetten','rennen')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Rennen, schuetzt vor doppeltem Tippen
  track int[] not null default '{}',          -- sechs verdeckte Karten neben der Bahn
  deck int[] not null default '{}',
  winner int,
  started_at timestamptz,
  ends_at timestamptz,                        -- vorher kennt niemand das Ergebnis
  log jsonb not null default '[]',            -- verteilte Schlucke: [{from, to, s}]
  changed_at timestamptz not null default now()
);
create table if not exists deckel.horse_players (
  group_id uuid not null references deckel.horse on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  bet int check (bet between 0 and 3),
  stake int check (stake between 1 and 5),
  owes int not null default 0,                -- so viele Schlucke darf man noch verteilen
  primary key (group_id, player_id)
);
create index if not exists horse_players_player on deckel.horse_players (player_id);
alter table deckel.horse enable row level security;
alter table deckel.horse_players enable row level security;

-- Das ganze Rennen im Voraus, gleiche Regeln und Zeiten wie raceOf() in app.js:
-- 4 s bis zum Start, 1,5 s je Karte, 2,2 s je Streckenkarte, 1,8 s Zieleinlauf.
create or replace function deckel.horse_race(p_track int[], p_deck int[], out winner int, out secs numeric)
language plpgsql immutable set search_path = '' as $$
declare pos int[] := '{0,0,0,0}'; c int; h int; f int := 0;
begin
  secs := 5.8;
  foreach c in array p_deck loop
    h := c / 13; pos[h + 1] := pos[h + 1] + 1; secs := secs + 1.5;
    if pos[h + 1] = 7 then winner := h; return; end if;
    if f < 6 and least(pos[1], pos[2], pos[3], pos[4]) > f then
      f := f + 1; h := p_track[f] / 13; pos[h + 1] := pos[h + 1] - 1; secs := secs + 2.2;
    end if;
  end loop;
end $$;

-- Nach dem Start sind die Wetten fest. Deshalb bekommen alle Handys das ganze Rennen und zeigen es zur selben Zeit.
create or replace function deckel.horse_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', h.v, 'phase', h.phase, 'step', h.step,
    'age', floor(extract(epoch from now() - greatest(h.changed_at, h.ends_at))),
    't', floor(1000 * extract(epoch from now() - h.started_at)), 'track', to_jsonb(h.track), 'deck', to_jsonb(h.deck), 'log', h.log,
    'host', (select player_id from deckel.horse_players where group_id = h.group_id and not gone order by player_id <> h.host, seat limit 1),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'h', p.bet, 's', p.stake, 'owes', p.owes) order by p.seat)
      from deckel.horse_players p where p.group_id = h.group_id), '[]'))
  from deckel.horse h where h.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_horse(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.horse where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.horse_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"players":[],"log":[]}'::jsonb);
end $$;

create or replace function public.deckel_horse_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  h deckel.horse; me deckel.horse_players; playing boolean; idle boolean; done boolean; lead uuid; n int; s int; d int[]; r record; gifts jsonb;
begin
  insert into deckel.horse (group_id) values (g) on conflict do nothing;
  select * into h from deckel.horse where group_id = g for update;
  select * into me from deckel.horse_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  done := h.phase = 'rennen' and now() >= h.ends_at;
  idle := now() - greatest(h.changed_at, h.ends_at) > interval '20 seconds';      -- danach duerfen alle weitermachen
  select player_id into lead from deckel.horse_players where group_id = g and not gone order by player_id <> h.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Ein fertiges Rennen gilt nach 3 Minuten als vorbei, offene Wetten nach 30.
    if h.phase <> 'aus' and lead is not null and now() - greatest(h.changed_at, h.ends_at) < (case when done then interval '3 minutes' else interval '30 minutes' end) then
      return deckel.horse_view(g, m.id); end if;
    delete from deckel.horse_players where group_id = g;
    insert into deckel.horse_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.horse set phase = 'wetten', host = m.id, step = step + 1, track = '{}', deck = '{}', winner = null, started_at = null, ends_at = null, log = '[]' where group_id = g;

  elsif p_do = 'join' then
    -- Geht auch mitten im Rennen, gesetzt wird dann beim naechsten
    if h.phase = 'aus' then raise exception 'bus_zug'; end if;
    if playing then return deckel.horse_view(g, m.id); end if;
    select count(*) filter (where not gone), coalesce(max(seat), 0) + 1 into n, s from deckel.horse_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.horse_players (group_id, player_id, seat) values (g, m.id, s) on conflict (group_id, player_id) do update set gone = false;

  elsif p_do = 'leave' then
    if not playing or h.phase = 'aus' then return deckel.horse_view(g, m.id); end if;
    if h.phase = 'wetten' then delete from deckel.horse_players where group_id = g and player_id = m.id;
    else update deckel.horse_players set gone = true, owes = 0 where group_id = g and player_id = m.id; end if;
    if not exists (select 1 from deckel.horse_players where group_id = g and not gone) then update deckel.horse set phase = 'aus' where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.horse set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from h.step then return deckel.horse_view(g, m.id);

  elsif p_do = 'bet' and h.phase = 'wetten' then
    if p_arg is null or p_arg !~ '^[0-3]:[1-5]$' then raise exception 'bus_zug'; end if;
    update deckel.horse_players set bet = left(p_arg, 1)::int, stake = right(p_arg, 1)::int where group_id = g and player_id = m.id;

  elsif p_do = 'start' and h.phase = 'wetten' then
    select count(bet), count(*) - count(bet) into n, s from deckel.horse_players where group_id = g and not gone;
    if n < 2 then raise exception 'pferd_wenige'; end if;
    if not idle and (m.id <> lead or s > 0) then raise exception 'bus_warten'; end if;
    select array_agg(c order by random()) into d from generate_series(0, 51) c where c % 13 <> 12;
    select * into r from deckel.horse_race(d[1:6], d[7:48]);
    update deckel.horse set phase = 'rennen', step = step + 1, track = d[1:6], deck = d[7:48], winner = r.winner, log = '[]',
      started_at = now(), ends_at = now() + make_interval(secs => r.secs::float8) where group_id = g;
    -- Wer richtig liegt, verteilt den doppelten Einsatz
    update deckel.horse_players set owes = case when bet = r.winner then 2 * stake else 0 end where group_id = g;
    begin
      insert into deckel.results (ref, player_id, group_id, game, win)
        select x.ref, p.player_id, g, 'pferde', p.bet = r.winner from (select gen_random_uuid() ref) x, deckel.horse_players p where p.group_id = g and not p.gone and p.bet is not null;
    exception when others then null;          -- die Rangliste darf nie ein Spiel aufhalten
    end;

  elsif p_do = 'give' and done then
    if me.owes < 1 then return deckel.horse_view(g, m.id); end if;
    -- p_arg: "Spieler-ID:Schlucke,Spieler-ID:Schlucke"
    if p_arg is null or p_arg !~ '^[0-9a-f-]{36}:[0-9]{1,2}(,[0-9a-f-]{36}:[0-9]{1,2}){0,9}$' then raise exception 'bus_zug'; end if;
    select jsonb_agg(jsonb_build_object('from', m.id, 'to', p.player_id, 's', x.s)), sum(x.s), count(*) - count(distinct p.player_id) into gifts, n, s
      from (select split_part(y, ':', 1) id, split_part(y, ':', 2)::int s from unnest(string_to_array(p_arg, ',')) y) x
      join deckel.horse_players p on p.group_id = g and not p.gone and p.player_id <> m.id and p.player_id::text = x.id where x.s > 0;
    if n is distinct from me.owes or s > 0 then raise exception 'liar_wahl'; end if;      -- jemand ist gerade ausgestiegen
    update deckel.horse_players set owes = 0 where group_id = g and player_id = m.id;
    update deckel.horse set log = log || gifts where group_id = g;

  elsif p_do = 'next' and done then
    if not idle and (m.id <> lead or exists (select 1 from deckel.horse_players where group_id = g and not gone and owes > 0)) then raise exception 'bus_warten'; end if;
    delete from deckel.horse_players where group_id = g and gone;
    update deckel.horse_players set bet = null, stake = null, owes = 0 where group_id = g;
    update deckel.horse set phase = 'wetten', step = step + 1, track = '{}', deck = '{}', winner = null, started_at = null, ends_at = null, log = '[]' where group_id = g;
  else raise exception 'bus_zug';
  end if;
  -- Mitten im Rennen beendet: Es zaehlt nicht fuer die Rangliste (at = Startzeit, beides now() beim Start)
  if h.phase = 'rennen' and not done and (select phase from deckel.horse where group_id = g) = 'aus' then
    delete from deckel.results where group_id = g and game = 'pferde' and at = h.started_at;
  end if;
  update deckel.horse set v = v + 1, changed_at = now() where group_id = g;
  return deckel.horse_view(g, m.id);
end $$;

-- Spiele-Rangliste und Meilensteine kennen jetzt auch das Pferderennen. Bisherige Ergebnisse bleiben, wie sie sind.
alter table deckel.results drop constraint if exists results_game_check;
alter table deckel.results add constraint results_game_check check (game in ('luegner','bus','picolo','pferde'));

-- Partien an einem Handy, jetzt auch vom Pferderennen
create or replace function public.deckel_result(p_token text, p_id uuid, p_game text, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_game is null or p_game not in ('luegner','picolo','pferde') or p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'bus_zug'; end if;
  if jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'bus_zug'; end if;
  insert into deckel.results (ref, player_id, group_id, game, win, mark)
  select distinct on (p.id) p_id, p.id, m.group_id, p_game, case when p_game <> 'picolo' then coalesce((x ->> 'win')::boolean, false) end,
    case when p_game = 'picolo' then case when x ->> 'mark' = 'spiel' then 'spiel' else 'strafe' end when p_game = 'luegner' and x ->> 'mark' in ('luege','spuer') then x ->> 'mark' end
  from jsonb_array_elements(p_rows) x join deckel.players p on p.group_id = m.group_id and p.name = x ->> 'name'
  on conflict do nothing;
end $$;

-- Die Tabelle fuer einen Zeitraum, dazu Siege beim Pferderennen
create or replace function public.deckel_results(p_token text, p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(player_id, d) from (
    select player_id, jsonb_build_object('wins', count(*) filter (where win), 'games', count(win),
      'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
      'bus', count(*) filter (where win and game = 'bus'), 'fahrer', count(*) filter (where mark = 'fahrer'),
      'pferde', count(*) filter (where win and game = 'pferde'),
      'strafe', count(*) filter (where mark = 'strafe')) d
    from deckel.results where group_id = m.group_id and (p_since is null or at >= p_since) group by player_id) x), '{}');
end $$;

-- Die Zaehler fuer die Meilensteine, dazu gespielte Rennen
create or replace function public.deckel_milestones(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(p.id, coalesce(d.x, '{}') || coalesce(r.x, '{}')) from deckel.players p
    left join (select player_id, jsonb_build_object('bilder', count(*), 'drinks', count(*) filter (where kind <> 'wasser'),
        'silvester', count(*) filter (where created_at >= '2026-12-31 18:00+01' and created_at < '2027-01-01 06:00+01')) x
      from deckel.drinks where group_id = m.group_id group by player_id) d on d.player_id = p.id
    left join (select player_id, jsonb_build_object(
        'luegner', count(*) filter (where game = 'luegner' and win is not null), 'bus', count(*) filter (where game = 'bus' and win is not null),
        'pferde', count(*) filter (where game = 'pferde' and win is not null),
        'picolo', count(*) filter (where mark = 'spiel'), 'luege', count(*) filter (where mark = 'luege'), 'spuer', count(*) filter (where mark = 'spuer'),
        'fahrer', count(*) filter (where mark = 'fahrer'), 'glueck', count(*) filter (where mark = 'glueck')) x
      from deckel.results where group_id = m.group_id group by player_id) r on r.player_id = p.id
    where p.group_id = m.group_id), '{}');
end $$;

revoke all on function public.deckel_horse(text, bigint) from public;
revoke all on function public.deckel_horse_do(text, text, text, int) from public;
revoke all on function public.deckel_result(text, uuid, text, jsonb) from public;
revoke all on function public.deckel_results(text, timestamptz) from public;
revoke all on function public.deckel_milestones(text) from public;
grant execute on function public.deckel_horse(text, bigint) to anon, authenticated;
grant execute on function public.deckel_horse_do(text, text, text, int) to anon, authenticated;
grant execute on function public.deckel_result(text, uuid, text, jsonb) to anon, authenticated;
grant execute on function public.deckel_results(text, timestamptz) to anon, authenticated;
grant execute on function public.deckel_milestones(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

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

-- Streaks: Tage hintereinander mit Getraenk, fuer Profil und Profilbilder. Kann gefahrlos mehrfach laufen.
-- Aendert nur die Abfrage deckel_state. Getraenke, Fotos, Punkte und Siege bleiben, wie sie sind. Braucht update-groesse.sql.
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
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id),
        -- Tage hintereinander mit Getraenk: beste Streak, letzte Streak und ihr letzter Tag. Ob sie noch laeuft, entscheidet die App.
        'streak',(select jsonb_build_object('best', coalesce(max(r.n), 0), 'run', coalesce((array_agg(r.n order by r.last desc))[1], 0), 'last', max(r.last))
          from (select count(*) n, max(t.day) last from (select u.day, u.day - (row_number() over (order by u.day))::int part
            from (select distinct deckel.day_of(created_at) as day from deckel.drinks where player_id = p.id and kind <> 'wasser') u) t group by t.part) r)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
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

revoke all on function public.deckel_state(text, timestamptz, bigint) from public;
grant execute on function public.deckel_state(text, timestamptz, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Spiel "Würfelspiel" mit sechs Glaesern, jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
create table if not exists deckel.dice (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','spiel')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Zug, schuetzt vor doppeltem Tippen
  glasses boolean[] not null default '{f,f,f,f,f,f}',
  turn uuid,                                  -- wer dran ist
  stage text not null default 'wurf' check (stage in ('wurf','leer','voll')),      -- wuerfeln, auffuellen oder austrinken
  roll int check (roll between 1 and 6),
  again int not null default 0,               -- so viele Glaeser hat die Person in diesem Zug schon getrunken
  changed_at timestamptz not null default now()
);
create table if not exists deckel.dice_players (
  group_id uuid not null references deckel.dice on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  drunk int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists dice_players_player on deckel.dice_players (player_id);
alter table deckel.dice enable row level security;
alter table deckel.dice_players enable row level security;

-- Wer nach p_turn an der Reihe ist
create or replace function deckel.dice_next(p_group uuid, p_turn uuid) returns uuid
language sql stable set search_path = '' as $$
  select player_id from deckel.dice_players p where group_id = p_group and not gone and player_id is distinct from p_turn
  order by seat <= coalesce((select seat from deckel.dice_players where group_id = p_group and player_id = p_turn), 0), seat limit 1
$$;

create or replace function deckel.dice_view(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', d.v, 'phase', d.phase, 'step', d.step, 'age', floor(extract(epoch from now() - d.changed_at)),
    'full', to_jsonb(d.glasses), 'stage', d.stage, 'roll', d.roll, 'again', d.again,
    -- Wurde die Person geloescht, ist der Naechste dran
    'turn', coalesce((select player_id from deckel.dice_players where group_id = d.group_id and not gone and player_id = d.turn), deckel.dice_next(d.group_id, d.turn)),
    'host', (select player_id from deckel.dice_players where group_id = d.group_id and not gone order by player_id <> d.host, seat limit 1),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'n', p.drunk) order by p.seat)
      from deckel.dice_players p where p.group_id = d.group_id), '[]'))
  from deckel.dice d where d.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_dice(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.dice where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.dice_view(m.group_id), '{"v":0,"phase":"aus","age":0,"players":[]}'::jsonb);
end $$;

create or replace function public.deckel_dice_do(p_token text, p_do text, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  d deckel.dice; playing boolean; idle boolean; lead uuid; cur uuid; n int; s int;
begin
  insert into deckel.dice (group_id) values (g) on conflict do nothing;
  select * into d from deckel.dice where group_id = g for update;
  playing := exists (select 1 from deckel.dice_players where group_id = g and player_id = m.id and not gone);
  idle := now() - d.changed_at > interval '20 seconds';      -- danach darf jemand anders weitermachen
  select player_id into lead from deckel.dice_players where group_id = g and not gone order by player_id <> d.host, seat limit 1;
  select player_id into cur from deckel.dice_players where group_id = g and not gone and player_id = d.turn;
  cur := coalesce(cur, deckel.dice_next(g, d.turn));

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Nach 30 Minuten Stillstand gilt es als vorbei.
    if d.phase <> 'aus' and lead is not null and now() - d.changed_at < interval '30 minutes' then return deckel.dice_view(g); end if;
    delete from deckel.dice_players where group_id = g;
    insert into deckel.dice_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.dice set phase = 'lobby', host = m.id, step = step + 1, turn = null, stage = 'wurf', roll = null, again = 0, glasses = '{f,f,f,f,f,f}' where group_id = g;

  elsif p_do = 'join' then
    if d.phase = 'aus' then raise exception 'bus_zug'; end if;
    if playing then return deckel.dice_view(g); end if;
    select count(*) filter (where not gone), coalesce(max(seat), 0) + 1 into n, s from deckel.dice_players where group_id = g;
    if n >= 20 then raise exception 'liar_voll'; end if;
    insert into deckel.dice_players (group_id, player_id, seat) values (g, m.id, s) on conflict (group_id, player_id) do update set gone = false;

  elsif p_do = 'leave' then
    if not playing or d.phase = 'aus' then return deckel.dice_view(g); end if;
    if d.phase = 'spiel' and cur = m.id then
      update deckel.dice set turn = deckel.dice_next(g, m.id), stage = 'wurf', roll = null, again = 0, step = step + 1 where group_id = g; end if;
    update deckel.dice_players set gone = true where group_id = g and player_id = m.id;
    select count(*) into n from deckel.dice_players where group_id = g and not gone;
    -- Allein geht es nicht weiter, dann wird wieder gewartet
    if n = 0 then update deckel.dice set phase = 'aus' where group_id = g;
    elsif n = 1 and d.phase = 'spiel' then update deckel.dice set phase = 'lobby', step = step + 1 where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.dice set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from d.step then return deckel.dice_view(g);

  elsif p_do = 'start' and d.phase = 'lobby' then
    if m.id <> lead and not idle then raise exception 'bus_recht'; end if;
    delete from deckel.dice_players where group_id = g and gone;
    if (select count(*) from deckel.dice_players where group_id = g) < 2 then raise exception 'wurf_wenige'; end if;
    update deckel.dice_players set drunk = 0 where group_id = g;
    update deckel.dice set phase = 'spiel', step = step + 1, turn = lead, stage = 'wurf', roll = null, again = 0, glasses = '{f,f,f,f,f,f}' where group_id = g;

  elsif p_do = 'skip' and d.phase = 'spiel' then
    if not idle then raise exception 'bus_warten'; end if;
    update deckel.dice set turn = deckel.dice_next(g, cur), stage = 'wurf', roll = null, again = 0, step = step + 1 where group_id = g;

  elsif d.phase <> 'spiel' then raise exception 'bus_zug';
  elsif cur is distinct from m.id then raise exception 'bus_warten';

  elsif p_do = 'roll' and d.stage = 'wurf' then
    n := floor(random() * 6)::int + 1;
    update deckel.dice set turn = m.id, roll = n, stage = case when d.glasses[n] then 'voll' else 'leer' end, step = step + 1 where group_id = g;

  elsif p_do = 'fill' and d.stage = 'leer' then
    d.glasses[d.roll] := true;
    update deckel.dice set glasses = d.glasses, turn = deckel.dice_next(g, m.id), stage = 'wurf', again = 0, step = step + 1 where group_id = g;

  elsif p_do = 'drink' and d.stage = 'voll' then
    d.glasses[d.roll] := false;
    update deckel.dice_players set drunk = drunk + 1 where group_id = g and player_id = m.id;
    update deckel.dice set glasses = d.glasses, stage = 'wurf', again = again + 1, step = step + 1 where group_id = g;
  else raise exception 'bus_zug';
  end if;
  update deckel.dice set v = v + 1, changed_at = now() where group_id = g;
  return deckel.dice_view(g);
end $$;

revoke all on function public.deckel_dice(text, bigint) from public;
revoke all on function public.deckel_dice_do(text, text, int) from public;
grant execute on function public.deckel_dice(text, bigint) to anon, authenticated;
grant execute on function public.deckel_dice_do(text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
-- Spiel "Bieramide", jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Karten wie bei Busfahrer: c % 8 ist der Wert (0 = 7 bis 7 = Ass), c / 8 % 4 die Farbe.
create table if not exists deckel.pyra (
  group_id uuid primary key references deckel.groups on delete cascade,
  v bigint not null default 1,                -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'aus' check (phase in ('aus','lobby','spiel','ende')),
  host uuid,
  step int not null default 0,                -- steigt mit jedem Weiter, schuetzt vor doppeltem Tippen
  cards int[] not null default '{}',          -- die 15 Karten der Pyramide, von unten nach oben
  shown int not null default 0,
  log jsonb not null default '[]',            -- wer hat wem etwas gegeben: [{k: step, to, from, s}]
  changed_at timestamptz not null default now()
);
create table if not exists deckel.pyra_players (
  group_id uuid not null references deckel.pyra on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  seat int not null,
  gone boolean not null default false,
  hand int[] not null default '{}',           -- vier Karten, sie bleiben das ganze Spiel
  hits int not null default 0,                -- so viele davon passen zur Karte, die gerade offen liegt
  owes int not null default 0,                -- so viele Schlucke muss man noch verteilen
  ex boolean,                                 -- Spitze: false muss exen, true hat geext
  drunk int not null default 0,
  given int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists pyra_players_player on deckel.pyra_players (player_id);
alter table deckel.pyra enable row level security;
alter table deckel.pyra_players enable row level security;

-- In welcher Reihe (1 unten bis 5 oben) liegt die n-te Karte? Die Reihe ist zugleich die Zahl der Schlucke. Gleich wie PYROW in app.js.
create or replace function deckel.pyra_row(p_n int) returns int language sql immutable set search_path = '' as
$$ select (array[1,1,1,1,1, 2,2,2,2, 3,3,3, 4,4, 5])[p_n] $$;

-- Was ein Handy sehen darf: nie verdeckte Karten, nie die Hand der anderen.
create or replace function deckel.pyra_view(p_group uuid, p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('v', b.v, 'phase', b.phase, 'step', b.step, 'shown', b.shown, 'cards', to_jsonb(b.cards[1:b.shown]), 'log', b.log,
    'age', floor(extract(epoch from now() - b.changed_at)),
    'host', (select player_id from deckel.pyra_players where group_id = b.group_id and not gone order by player_id <> b.host, seat limit 1),
    'hand', (select to_jsonb(hand) from deckel.pyra_players where group_id = b.group_id and player_id = p_me and not gone),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'gone', p.gone, 'hits', p.hits, 'owes', p.owes, 'ex', p.ex,
        'drunk', p.drunk, 'given', p.given) order by p.seat)
      from deckel.pyra_players p where p.group_id = b.group_id), '[]'))
  from deckel.pyra b where b.group_id = p_group
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_pyra(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n bigint;
begin
  select v into n from deckel.pyra where group_id = m.group_id;
  if coalesce(n, 0) = p_v then return null; end if;
  return coalesce(deckel.pyra_view(m.group_id, m.id), '{"v":0,"phase":"aus","age":0,"players":[],"log":[]}'::jsonb);
end $$;

create or replace function public.deckel_pyra_do(p_token text, p_do text, p_arg text default null, p_step int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); g uuid := m.group_id;
  b deckel.pyra; me deckel.pyra_players; playing boolean; idle boolean; lead uuid; n int; c int; r int; good boolean; d jsonb; k int[];
begin
  insert into deckel.pyra (group_id) values (g) on conflict do nothing;
  select * into b from deckel.pyra where group_id = g for update;
  select * into me from deckel.pyra_players where group_id = g and player_id = m.id;
  playing := found and not me.gone;
  idle := now() - b.changed_at > interval '20 seconds';          -- danach geht es auch ohne Leute weiter, die nicht reagieren
  select player_id into lead from deckel.pyra_players where group_id = g and not gone order by player_id <> b.host, seat limit 1;

  if p_do = 'open' then
    -- Laeuft schon etwas, sieht man das. Nach 30 Minuten Stillstand gilt es als vorbei.
    if b.phase not in ('aus','ende') and lead is not null and now() - b.changed_at < interval '30 minutes' then
      return deckel.pyra_view(g, m.id); end if;
    delete from deckel.pyra_players where group_id = g;
    insert into deckel.pyra_players (group_id, player_id, seat) values (g, m.id, 1);
    update deckel.pyra set phase = 'lobby', host = m.id, step = step + 1, cards = '{}', shown = 0, log = '[]' where group_id = g;

  elsif p_do = 'join' then
    if b.phase <> 'lobby' then raise exception 'bus_laeuft'; end if;
    if playing then return deckel.pyra_view(g, m.id); end if;
    select count(*), coalesce(max(seat), 0) + 1 into n, c from deckel.pyra_players where group_id = g;
    if n >= 12 then raise exception 'bus_voll'; end if;
    insert into deckel.pyra_players (group_id, player_id, seat) values (g, m.id, c);

  elsif p_do = 'leave' then
    if not playing or b.phase in ('aus','ende') then return deckel.pyra_view(g, m.id); end if;
    if b.phase = 'lobby' then delete from deckel.pyra_players where group_id = g and player_id = m.id;
    else update deckel.pyra_players set gone = true, hits = 0, owes = 0, ex = null where group_id = g and player_id = m.id; end if;
    select count(*) into n from deckel.pyra_players where group_id = g and not gone;
    if n = 0 or (b.phase = 'spiel' and n < 2) then update deckel.pyra set phase = 'aus' where group_id = g; end if;

  elsif p_do = 'stop' then
    if not (m.is_admin or m.id is not distinct from lead) then raise exception 'bus_recht'; end if;
    update deckel.pyra set phase = 'aus' where group_id = g;

  elsif not playing then raise exception 'bus_dabei';
  -- Ein veralteter Tipp (jemand war schneller): einfach den neuen Stand zeigen
  elsif p_step is distinct from b.step then return deckel.pyra_view(g, m.id);

  elsif p_do = 'start' then
    if b.phase <> 'lobby' then return deckel.pyra_view(g, m.id); end if;
    if m.id <> lead and not idle then raise exception 'bus_warten'; end if;
    select count(*) into n from deckel.pyra_players where group_id = g;
    if n < 3 then raise exception 'bus_wenige'; end if;
    -- 32 Karten reichen fuer 4 Leute (16 + 15). Ab 5 kommen zwei Blaetter zusammen, das reicht bis 12 (48 + 15).
    select array_agg(x order by random()) into k from generate_series(0, case when n > 4 then 63 else 31 end) x;
    update deckel.pyra_players p set hand = k[4 * o.i - 3 : 4 * o.i], hits = 0, owes = 0, ex = null, drunk = 0, given = 0
      from (select player_id, row_number() over (order by seat)::int i from deckel.pyra_players where group_id = g) o where p.group_id = g and p.player_id = o.player_id;
    update deckel.pyra set phase = 'spiel', cards = k[4 * n + 1 : 4 * n + 15], shown = 0, log = '[]', step = step + 1 where group_id = g;

  -- Alle offenen Schlucke auf einmal verteilen, auch auf mehrere: {"Spieler": Schlucke, ...}
  elsif p_do = 'give' and b.phase = 'spiel' then
    if me.owes < 1 then return deckel.pyra_view(g, m.id); end if;
    begin
      d := p_arg::jsonb;
      select sum(value::int), bool_and(value::int > 0 and key::uuid <> m.id and exists (select 1 from deckel.pyra_players where group_id = g and player_id = key::uuid and not gone))
        into n, good from jsonb_each_text(d);
    exception when others then raise exception 'bus_zug'; end;
    if n is distinct from me.owes or good is not true then raise exception 'bus_zug'; end if;
    update deckel.pyra_players set owes = 0, given = given + n where group_id = g and player_id = m.id;
    update deckel.pyra_players p set drunk = p.drunk + x.value::int from jsonb_each_text(d) x where p.group_id = g and p.player_id = x.key::uuid;
    update deckel.pyra set log = log || (select jsonb_agg(jsonb_build_object('k', b.step, 'to', key, 'from', m.id, 's', value::int)) from jsonb_each_text(d)) where group_id = g;

  elsif p_do = 'ex' and b.phase = 'spiel' then
    if me.ex is distinct from false then return deckel.pyra_view(g, m.id); end if;
    update deckel.pyra_players set ex = true where group_id = g and player_id = m.id;

  elsif p_do = 'next' and b.phase = 'spiel' then
    if not idle and (m.id <> lead or exists (select 1 from deckel.pyra_players where group_id = g and not gone and (owes > 0 or ex = false))) then
      raise exception 'bus_warten'; end if;
    if b.shown < 15 then
      c := b.cards[b.shown + 1] % 8; r := deckel.pyra_row(b.shown + 1);
      -- Nicht verteilte Schlucke verfallen. Doppelt zaehlt doppelt, nur geext wird hoechstens einmal.
      update deckel.pyra_players p set hits = h.n, owes = case when r in (2, 4) then h.n * r else 0 end,
          drunk = p.drunk + case when r in (1, 3) then h.n * r else 0 end, ex = case when r = 5 and h.n > 0 then false end
        from (select player_id, (select count(*)::int from unnest(hand) x where x % 8 = c) n from deckel.pyra_players where group_id = g and not gone) h
        where p.group_id = g and p.player_id = h.player_id;
      -- Die vorige Karte bleibt im Protokoll, falls jemand sie verpasst hat
      update deckel.pyra set shown = shown + 1, step = step + 1,
        log = coalesce((select jsonb_agg(x) from jsonb_array_elements(log) x where (x->>'k')::int >= b.step), '[]') where group_id = g;
    else update deckel.pyra set phase = 'ende', step = step + 1 where group_id = g; end if;
  else raise exception 'bus_zug';
  end if;
  update deckel.pyra set v = v + 1, changed_at = now() where group_id = g;
  return deckel.pyra_view(g, m.id);
end $$;

revoke all on function public.deckel_pyra(text, bigint) from public;
revoke all on function public.deckel_pyra_do(text, text, text, int) from public;
grant execute on function public.deckel_pyra(text, bigint) to anon, authenticated;
grant execute on function public.deckel_pyra_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Spiel "Flipper": hoechster Score jeder Person. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Partie den Score.
create table if not exists deckel.flipper (
  player_id uuid primary key references deckel.players on delete cascade,
  best bigint not null check (best between 1 and 9999999999),
  at timestamptz not null default now()       -- wann der Bestwert gespielt wurde, bei Gleichstand steht der aeltere oben
);
alter table deckel.flipper enable row level security;

create or replace function deckel.flipper_list(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.player_id, 'best', f.best) order by f.best desc, f.at), '[]'::jsonb)
    from deckel.flipper f join deckel.players p on p.id = f.player_id where p.group_id = p_group;
$$;

create or replace function public.deckel_flipper(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.flipper_list(m.group_id);
end $$;

-- Ein schwaecherer Score aendert nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_flipper_score(p_token text, p_points bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_points is null or p_points not between 1 and 9999999999 then raise exception 'score'; end if;
  insert into deckel.flipper as f (player_id, best) values (m.id, p_points)
    on conflict (player_id) do update set best = excluded.best, at = now() where f.best < excluded.best;
  return deckel.flipper_list(m.group_id);
end $$;

revoke all on function deckel.flipper_list(uuid) from public;
revoke all on function public.deckel_flipper(text) from public;
revoke all on function public.deckel_flipper_score(text, bigint) from public;
grant execute on function public.deckel_flipper(text) to anon, authenticated;
grant execute on function public.deckel_flipper_score(text, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Spiel "Bierturm": hoechster Turm jeder Person. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Runde die Zahl der Kaesten und wie viele davon perfekt sassen.
create table if not exists deckel.bierturm (
  player_id uuid primary key references deckel.players on delete cascade,
  best integer not null check (best between 1 and 5000),
  genau integer not null default 0 check (genau between 0 and best),
  at timestamptz not null default now()       -- bei ganz gleichem Turm steht der aeltere oben
);
alter table deckel.bierturm enable row level security;

create or replace function deckel.bierturm_list(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.player_id, 'best', f.best, 'genau', f.genau) order by f.best desc, f.genau desc, f.at), '[]'::jsonb)
    from deckel.bierturm f join deckel.players p on p.id = f.player_id where p.group_id = p_group;
$$;

create or replace function public.deckel_bierturm(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.bierturm_list(m.group_id);
end $$;

-- Ein niedrigerer Turm aendert nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_bierturm_score(p_token text, p_best integer, p_genau integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_best is null or p_genau is null or p_best not between 1 and 5000 or p_genau not between 0 and p_best then raise exception 'score'; end if;
  insert into deckel.bierturm as f (player_id, best, genau) values (m.id, p_best, p_genau)
    on conflict (player_id) do update set best = excluded.best, genau = excluded.genau, at = now() where (f.best, f.genau) < (excluded.best, excluded.genau);
  return deckel.bierturm_list(m.group_id);
end $$;

revoke all on function deckel.bierturm_list(uuid) from public;
revoke all on function public.deckel_bierturm(text) from public;
revoke all on function public.deckel_bierturm_score(text, integer, integer) from public;
grant execute on function public.deckel_bierturm(text) to anon, authenticated;
grant execute on function public.deckel_bierturm_score(text, integer, integer) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Happy Hour: Tom schaltet sie ein, eine Stunde lang zaehlt ein Getraenk doppelt. Start zufaellig am Abend oder sofort.
-- Kann gefahrlos mehrfach laufen. Schon eingetragene Getraenke und ihre Punkte bleiben, wie sie sind. Braucht update-punkte.sql und update-streak.sql.
alter table deckel.groups add column if not exists happy jsonb;                         -- {wish, kind, von, bis, start, ende}, wish null = ausgelost
alter table deckel.drinks add column if not exists mal int not null default 1;          -- 2 = in der Happy Hour eingetragen

-- 0 = keine, 1 = geplant, 2 = laeuft
create or replace function deckel.happy_phase(p_happy jsonb) returns int language sql stable set search_path = '' as $$
  select case when p_happy is null or now() >= (p_happy->>'ende')::timestamptz then 0
              when now() >= (p_happy->>'start')::timestamptz then 2 else 1 end $$;

-- Einschalten. p_kind null lost das Getraenk aus, p_now startet sofort. Sonst zufaellig zwischen 20 und 24 Uhr deutscher Zeit,
-- nach 23:30 Uhr innerhalb der naechsten halben Stunde. Ein Tag geht wie ueberall bis 6 Uhr morgens.
create or replace function public.deckel_happy(p_token text, p_kind text default null, p_now boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; k text := p_kind;
  abend timestamptz := (((now() at time zone 'Europe/Berlin') - interval '6 hours')::date + time '20:00') at time zone 'Europe/Berlin';
  von timestamptz := greatest(now(), abend); bis timestamptz := greatest(abend + interval '4 hours', von + interval '30 minutes');
  start timestamptz := case when p_now then now() else von + random() * (bis - von) end;
begin
  if not m.is_admin then raise exception 'recht'; end if;
  select * into g from deckel.groups where id = m.group_id for update;
  if deckel.happy_phase(g.happy) > 0 then raise exception 'happy_da'; end if;
  if k is null then select e.key into k from jsonb_each_text(g.points) e where e.value::int > 0 order by random() limit 1; end if;
  if k is null or not g.points ? k then raise exception 'getraenk'; end if;
  update deckel.groups set happy = jsonb_build_object('wish', p_kind, 'kind', k, 'von', von, 'bis', bis, 'start', start, 'ende', start + interval '1 hour') where id = g.id;
  perform deckel.bump(g.id);
end $$;

create or replace function public.deckel_happy_stop(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  update deckel.groups set happy = null where id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

-- Eintragen: in der Happy Hour doppelt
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
  insert into deckel.photos values (p_id, p_photo);
  perform deckel.bump(g.id);
  return pts;
end $$;

-- Punkte einer Sorte aendern: verdoppelte Eintraege bleiben doppelt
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
  update deckel.drinks set points = p_points * mal where group_id = g.id and kind = k and not fixed;
  perform deckel.bump(g.id);
end $$;

-- Punkte eines einzelnen Eintrags von Hand: genau diese Zahl, ohne Verdopplung
create or replace function public.deckel_entry(p_token text, p_drink uuid, p_points int) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  if p_points is null or p_points not between 0 and 999999999 then raise exception 'punkte_bild'; end if;
  update deckel.drinks set points = p_points, fixed = true, mal = 1 where id = p_drink and group_id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

-- Die Version enthaelt den Zustand der Happy Hour, damit Start und Ende ohne Aenderung bei allen ankommen.
-- Eine geplante sieht nur Tom, die genaue Startzeit niemand.
create or replace function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; h int; v bigint;
begin
  select * into g from deckel.groups where id = m.group_id;
  h := deckel.happy_phase(g.happy); if h = 1 and not m.is_admin then h := 0; end if;
  v := g.version * 10 + h;
  if v = p_version then return null; end if;
  return jsonb_build_object(
    'version', v, 'name', g.name, 'code', g.code, 'points', g.points, 'extra', g.extra,
    'me', m.id, 'admin', m.is_admin,
    'happy', case h when 2 then jsonb_build_object('kind', g.happy->'kind', 'from', g.happy->'start', 'left', extract(epoch from (g.happy->>'ende')::timestamptz - now()))
      when 1 then jsonb_build_object('plan', true, 'kind', g.happy->'wish', 'von', g.happy->'von', 'bis', g.happy->'bis') end,
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0),
        'kinds',coalesce((select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) n from deckel.drinks
          where player_id = p.id and (p_since is null or created_at >= p_since) group by kind) k), '{}'),
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id),
        -- Tage hintereinander mit Getraenk: beste Streak, letzte Streak und ihr letzter Tag. Ob sie noch laeuft, entscheidet die App.
        'streak',(select jsonb_build_object('best', coalesce(max(r.n), 0), 'run', coalesce((array_agg(r.n order by r.last desc))[1], 0), 'last', max(r.last))
          from (select count(*) n, max(t.day) last from (select u.day, u.day - (row_number() over (order by u.day))::int part
            from (select distinct deckel.day_of(created_at) as day from deckel.drinks where player_id = p.id and kind <> 'wasser') u) t group by t.part) r)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id),
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id),
        'last',(select coalesce(jsonb_agg(jsonb_build_object('player',c.player_id,'text',c.text) order by c.at),'[]')
          from (select * from deckel.comments where drink_id = d.id order by at desc limit 2) c))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

revoke all on function deckel.happy_phase(jsonb) from public;
revoke all on function public.deckel_happy(text, text, boolean) from public;
revoke all on function public.deckel_happy_stop(text) from public;
revoke all on function public.deckel_drink(text, uuid, text, text, text) from public;
revoke all on function public.deckel_kind(text, text, int, text, text) from public;
revoke all on function public.deckel_entry(text, uuid, int) from public;
revoke all on function public.deckel_state(text, timestamptz, bigint) from public;
grant execute on function public.deckel_happy(text, text, boolean) to anon, authenticated;
grant execute on function public.deckel_happy_stop(text) to anon, authenticated;
grant execute on function public.deckel_drink(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.deckel_kind(text, text, int, text, text) to anon, authenticated;
grant execute on function public.deckel_entry(text, uuid, int) to anon, authenticated;
grant execute on function public.deckel_state(text, timestamptz, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Team-Abend: zwei bis sechs ausgeloste Teams fuer einen Abend. Kann gefahrlos mehrfach laufen.
-- Gezaehlt wird aus den vorhandenen Getraenken und Spielsiegen, an denen aendert sich nichts. Braucht update-siege.sql und update-groesse.sql.
create table if not exists deckel.teams (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references deckel.groups on delete cascade,
  host uuid references deckel.players on delete set null,
  draw int not null default 1,                -- wievielte Auslosung, damit jedes Handy jede einmal zeigt
  started_at timestamptz not null default now(),
  until timestamptz not null,                 -- 6 Uhr morgens
  ended_at timestamptz                        -- vorher von Hand beendet
);
create index if not exists teams_group on deckel.teams (group_id, started_at desc);
create table if not exists deckel.team_players (
  team_id uuid not null references deckel.teams on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  side int not null check (side between 0 and 5),
  since timestamptz not null default now(),   -- Nachzuegler zaehlen ab hier
  primary key (team_id, player_id)
);
create index if not exists team_players_player on deckel.team_players (player_id);
-- seit v76 gehen bis zu sechs Teams
alter table deckel.teams add column if not exists teams int not null default 2 check (teams between 2 and 6);
alter table deckel.team_players drop constraint if exists team_players_side_check;
alter table deckel.team_players add constraint team_players_side_check check (side between 0 and 5);
alter table deckel.teams enable row level security;
alter table deckel.team_players enable row level security;

-- Der laufende oder zuletzt beendete Team-Abend, sonst null. Ein Spielsieg zaehlt "win" Punkte.
create or replace function deckel.team_view(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'draw', t.draw, 'host', t.host, 'win', 3, 'teams', t.teams, 'start', t.started_at,
    'end', case when t.stop <= now() then t.stop end,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'side', p.side,
        'pts', (select coalesce(sum(d.points), 0) from deckel.drinks d where d.player_id = p.player_id and d.created_at >= p.since and d.created_at <= t.stop),
        'wins', (select count(*) from deckel.results r where r.player_id = p.player_id and r.win and r.at >= p.since and r.at <= t.stop))
      order by p.since, md5(p.player_id::text || t.draw)) from deckel.team_players p where p.team_id = t.id), '[]'))
  from (select x.*, least(x.ended_at, x.until) stop from deckel.teams x where x.group_id = p_group order by x.started_at desc limit 1) t
  where t.stop > now() - interval '12 hours';
$$;

create or replace function public.deckel_team(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.team_view(m.group_id);
end $$;

-- los: auslosen, dazu: Nachzuegler (beides darf jeder); neu: noch mal mischen, aus: beenden (nur wer gestartet hat und Tom)
create or replace function public.deckel_team_do(p_token text, p_do text, p_arg text, p_teams int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t deckel.teams; who uuid[]; flip int := floor(random() * 60); x uuid; a int;
begin
  perform 1 from deckel.groups where id = m.group_id for update;       -- zwei Handys gleichzeitig: eins wartet
  select * into t from deckel.teams where group_id = m.group_id and ended_at is null and until > now() order by started_at desc limit 1;
  if p_do in ('los', 'dazu') then
    select coalesce(array_agg(p.id order by random()), '{}') into who from deckel.players p
      where p.group_id = m.group_id and p.id::text = any (string_to_array(coalesce(p_arg, ''), ','));
  end if;
  if p_do = 'los' then
    if t.id is not null then raise exception 'team_laeuft'; end if;
    if p_teams is null or p_teams not between 2 and 6 or cardinality(who) < p_teams then raise exception 'team_wenige'; end if;
    insert into deckel.teams (group_id, host, teams, until)
      values (m.group_id, m.id, p_teams, ((deckel.day_of(now()) + 1)::timestamp + interval '6 hours') at time zone 'Europe/Berlin') returning * into t;
    insert into deckel.team_players (team_id, player_id, side) select t.id, u.id, (u.n + flip) % p_teams from unnest(who) with ordinality u (id, n);
    return deckel.team_view(m.group_id);
  end if;
  if t.id is null then raise exception 'team_aus'; end if;
  if p_do = 'dazu' then
    foreach x in array who loop
      continue when exists (select 1 from deckel.team_players where team_id = t.id and player_id = x);
      select z.side into a from generate_series(0, t.teams - 1) z (side) order by      -- das kleinste Team, bei Gleichstand entscheidet das Los
        (select count(*) from deckel.team_players p where p.team_id = t.id and p.side = z.side), random() limit 1;
      insert into deckel.team_players (team_id, player_id, side) values (t.id, x, a);
    end loop;
    return deckel.team_view(m.group_id);
  end if;
  if not m.is_admin and t.host is distinct from m.id then raise exception 'team_recht'; end if;
  if p_do = 'neu' then
    if exists (select 1 from jsonb_array_elements(deckel.team_view(m.group_id) -> 'players') p where (p ->> 'pts')::bigint > 0 or (p ->> 'wins')::int > 0) then raise exception 'team_punkte'; end if;
    update deckel.team_players p set side = (o.n + flip) % t.teams, since = now()
      from (select player_id, row_number() over (order by random()) n from deckel.team_players where team_id = t.id) o where p.team_id = t.id and p.player_id = o.player_id;
    update deckel.teams set draw = draw + 1 where id = t.id;
  elsif p_do = 'aus' then
    update deckel.teams set ended_at = now() where id = t.id;
  end if;
  return deckel.team_view(m.group_id);
end $$;

-- Aufruf ohne Teamzahl: zwei Teams (so ruft auch die App bis v75 an)
create or replace function public.deckel_team_do(p_token text, p_do text, p_arg text default null) returns jsonb
language sql security definer set search_path = '' as $$ select public.deckel_team_do(p_token, p_do, p_arg, 2) $$;

revoke all on function deckel.team_view(uuid) from public;
revoke all on function public.deckel_team(text) from public;
revoke all on function public.deckel_team_do(text, text, text, int) from public;
revoke all on function public.deckel_team_do(text, text, text) from public;
grant execute on function public.deckel_team(text) to anon, authenticated;
grant execute on function public.deckel_team_do(text, text, text, int) to anon, authenticated;
grant execute on function public.deckel_team_do(text, text, text) to anon, authenticated;
notify pgrst, 'reload schema';

-- Kasten Bier: Jedes neue Bild gewinnt mit 1 zu 100.000 einen Kasten Bier. Das Los zieht die Datenbank beim Eintragen, einmal je Bild.
-- Kann gefahrlos mehrfach laufen. Getraenke, Fotos und Punkte bleiben, wie sie sind. Braucht update-happy.sql.
create table if not exists deckel.kasten (
  drink_id uuid primary key references deckel.drinks on delete cascade,        -- loescht Tom den Eintrag, ist auch der Gewinn weg
  group_id uuid not null references deckel.groups on delete cascade,
  player_id uuid not null references deckel.players on delete cascade,
  at timestamptz not null default now());
create index if not exists kasten_group on deckel.kasten (group_id, at);
alter table deckel.kasten enable row level security;
revoke all on deckel.kasten from public, anon, authenticated;

create or replace function deckel.kasten_los() returns boolean language sql volatile set search_path = '' as $$ select random() < 0.00001 $$;

-- Eintragen: wie in update-happy.sql, dazu das Los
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
  insert into deckel.photos values (p_id, p_photo);
  if deckel.kasten_los() then insert into deckel.kasten (drink_id, group_id, player_id) values (p_id, g.id, m.id); end if;
  perform deckel.bump(g.id);
  return pts;
end $$;

-- Stand der Runde: wie in update-happy.sql, dazu die Gewinne der letzten sieben Tage
create or replace function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; h int; v bigint;
begin
  select * into g from deckel.groups where id = m.group_id;
  h := deckel.happy_phase(g.happy); if h = 1 and not m.is_admin then h := 0; end if;
  v := g.version * 10 + h;
  if v = p_version then return null; end if;
  return jsonb_build_object(
    'version', v, 'name', g.name, 'code', g.code, 'points', g.points, 'extra', g.extra,
    'me', m.id, 'admin', m.is_admin,
    'happy', case h when 2 then jsonb_build_object('kind', g.happy->'kind', 'from', g.happy->'start', 'left', extract(epoch from (g.happy->>'ende')::timestamptz - now()))
      when 1 then jsonb_build_object('plan', true, 'kind', g.happy->'wish', 'von', g.happy->'von', 'bis', g.happy->'bis') end,
    'kasten', coalesce((select jsonb_agg(jsonb_build_object('id', k.drink_id, 'player', k.player_id, 'at', k.at) order by k.at desc)
      from deckel.kasten k where k.group_id = g.id and k.at > now() - interval '7 days'), '[]'),
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0),
        'kinds',coalesce((select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) n from deckel.drinks
          where player_id = p.id and (p_since is null or created_at >= p_since) group by kind) k), '{}'),
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id),
        -- Tage hintereinander mit Getraenk: beste Streak, letzte Streak und ihr letzter Tag. Ob sie noch laeuft, entscheidet die App.
        'streak',(select jsonb_build_object('best', coalesce(max(r.n), 0), 'run', coalesce((array_agg(r.n order by r.last desc))[1], 0), 'last', max(r.last))
          from (select count(*) n, max(t.day) last from (select u.day, u.day - (row_number() over (order by u.day))::int part
            from (select distinct deckel.day_of(created_at) as day from deckel.drinks where player_id = p.id and kind <> 'wasser') u) t group by t.part) r)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id),
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id),
        'last',(select coalesce(jsonb_agg(jsonb_build_object('player',c.player_id,'text',c.text) order by c.at),'[]')
          from (select * from deckel.comments where drink_id = d.id order by at desc limit 2) c))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

revoke all on function deckel.kasten_los() from public;
revoke all on function public.deckel_drink(text, uuid, text, text, text) from public;
revoke all on function public.deckel_state(text, timestamptz, bigint) from public;
grant execute on function public.deckel_drink(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.deckel_state(text, timestamptz, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Fotos ohne Empfang: Die App merkt sich ein Foto und reicht es nach. Es zaehlt dann zu der Zeit, zu der es eingetragen wurde.
-- Kann gefahrlos mehrfach laufen. Vorhandene Eintraege bleiben, wie sie sind. Braucht update-kasten.sql.
alter table deckel.drinks add column if not exists angekommen timestamptz;      -- nur bei nachgereichten Fotos: wann sie wirklich ankamen

-- p_ago: vor wie vielen Sekunden eingetragen wurde (nicht die Uhrzeit, die Uhr des Handys kann falsch gehen). Hoechstens 7 Tage.
create or replace function public.deckel_drink_spaeter(p_token text, p_id uuid, p_kind text, p_label text, p_photo text, p_ago int)
returns int language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; pts int; x int;
  t timestamptz := now() - make_interval(secs => least(greatest(coalesce(p_ago, 0), 0), 604800));
begin
  select * into g from deckel.groups where id = m.group_id for update;
  -- Kam es beim ersten Versuch doch schon an, bleibt alles, wie es ist
  select points into pts from deckel.drinks where id = p_id and player_id = m.id;
  if found then return pts; end if;
  pts := public.deckel_drink(p_token, p_id, p_kind, p_label, p_photo);
  -- Doppelt zaehlt, was in der Happy Hour eingetragen wurde, nicht was in ihr ankommt
  x := case when g.happy->>'kind' = p_kind and t >= (g.happy->>'start')::timestamptz and t < (g.happy->>'ende')::timestamptz then 2 else 1 end;
  pts := (g.points ->> p_kind)::int * x;
  update deckel.drinks set created_at = t, angekommen = now(), mal = x, points = pts where id = p_id;
  return pts;
end $$;

revoke all on function public.deckel_drink_spaeter(text, uuid, text, text, text, int) from public;
grant execute on function public.deckel_drink_spaeter(text, uuid, text, text, text, int) to anon, authenticated;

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

-- Tempo: eine Anfrage statt acht. Kann gefahrlos mehrfach laufen, aendert keine Daten und keine der anderen Funktionen.
-- deckel_poll fragt auf einmal ab, was die App alle 5 Sekunden wissen will: Rangliste, die sechs Spiele und den Team-Abend.
-- p_v nennt den Stand, den das Handy schon hat, zum Beispiel {"bus": 12, "team": "<md5>"}. Zurueck kommt nur, was sich geaendert hat.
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
    ('pyra',  public.deckel_pyra(p_token, coalesce((p_v->>'pyra')::bigint, -1)))) x(k, v) where x.v is not null;
  -- Der Team-Abend hat keine eigene Nummer und kann auch leer sein, deshalb der Vergleich ueber die Pruefsumme
  if h is distinct from p_v->>'team' then r := r || jsonb_build_object('team', t, 'teamv', h); end if;
  return r;
end $$;

revoke all on function public.deckel_poll(text, timestamptz, bigint, jsonb) from public;
grant execute on function public.deckel_poll(text, timestamptz, bigint, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Statistik im Profil: Getraenke je Tag und Stunde fuer eine Person der Runde und fuer einen selbst zum Vergleich.
-- Liest nur, aendert keine Daten und keine andere Funktion. Kann gefahrlos mehrfach laufen.
create or replace function public.deckel_stats(p_token text, p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('p', x.player_id, 'd', x.d, 'h', x.h, 'n', x.n, 's', x.s) order by x.d, x.h) from (
    select d.player_id, deckel.day_of(d.created_at) d, extract(hour from d.created_at at time zone 'Europe/Berlin')::int h, count(*) n, sum(d.points) s
    from deckel.drinks d where d.group_id = m.group_id and d.kind <> 'wasser' and d.player_id in (p_player, m.id) group by 1, 2, 3) x), '[]');
end $$;

revoke all on function public.deckel_stats(text, uuid) from public;
grant execute on function public.deckel_stats(text, uuid) to anon, authenticated;

-- ===== Dart (update-dart.sql) =====
-- Spiel "Dart": 1 gegen 1, jeder am eigenen Handy. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Ueben, Bot, ein gemeinsames Handy und der Dartzaehler brauchen die Datenbank nicht.
create sequence if not exists deckel.dart_v;
create table if not exists deckel.dart (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references deckel.groups on delete cascade,
  a uuid not null references deckel.players on delete cascade,        -- hat herausgefordert
  b uuid not null references deckel.players on delete cascade,
  v bigint not null default nextval('deckel.dart_v'),                 -- steigt bei jeder Aenderung, auch ueber mehrere Spiele
  phase text not null default 'offen' check (phase in ('offen','spiel','ende')),
  da boolean not null default true,           -- Doppelaus
  first int not null default 1 check (first in (1,2)),                -- wer anfaengt: 1 = a, 2 = b
  turn int not null default 1 check (turn in (1,2)),
  step int not null default 0,                -- so viele Pfeile sind geworfen, schuetzt vor doppeltem Melden
  rest int[] not null default '{501,501}',
  points int[] not null default '{0,0}',
  darts int[] not null default '{0,0}',
  high int[] not null default '{0,0}',
  before int not null default 501,            -- Rest vor dieser Aufnahme, dahin geht es beim Ueberwerfen zurueck
  visit jsonb not null default '[]',          -- Pfeile dieser Aufnahme [[x, y], ...] in mm, Mitte der Scheibe = 0,0, y nach unten
  last jsonb not null default '[]',           -- die letzten 12 Pfeile [[Nummer, x, y], ...], damit das andere Handy sie zeigen kann
  winner int check (winner in (1,2)),
  changed_at timestamptz not null default now(),
  check (a <> b)
);
create index if not exists dart_a on deckel.dart (a);
create index if not exists dart_b on deckel.dart (b);
create index if not exists dart_group on deckel.dart (group_id);
alter table deckel.dart enable row level security;

-- Zahl und Faktor des getroffenen Feldes, gleiche Masse wie in dart.js
create or replace function deckel.dart_field(x float8, y float8) returns int[]
language sql immutable set search_path = '' as $$
  select case when r <= 7.5 then array[25,2] when r <= 17 then array[25,1] when r > 170 then array[0,0]
    else array[(array[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5])[floor(w / 18)::int % 20 + 1], case when r >= 160 then 2 when r between 97 and 107 then 3 else 1 end] end
  from (select sqrt(x * x + y * y) r, case when g < 360 then g else g - 360 end w from (select degrees(atan2(x, -y)) + 9 + case when degrees(atan2(x, -y)) + 9 < 0 then 360 else 0 end g) q) p
$$;

-- Das Spiel, das eine Person gerade angeht: ein laufendes zuerst, sonst die neueste Einladung oder das letzte Ergebnis
create or replace function deckel.dart_of(p_player uuid) returns deckel.dart
language sql stable set search_path = '' as $$
  select d from deckel.dart d where p_player in (d.a, d.b)
    and d.changed_at > now() - case d.phase when 'spiel' then interval '3 hours' else interval '30 minutes' end
  order by d.phase <> 'spiel', d.phase = 'ende', d.changed_at desc limit 1
$$;

create or replace function deckel.dart_view(p_player uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select jsonb_build_object('v', d.v, 'id', d.id, 'phase', d.phase, 'a', d.a, 'b', d.b, 'da', d.da, 'turn', d.turn, 'first', d.first, 'step', d.step,
    'rest', d.rest, 'points', d.points, 'darts', d.darts, 'high', d.high, 'before', d.before, 'visit', d.visit, 'last', d.last, 'winner', d.winner,
    'age', floor(extract(epoch from now() - d.changed_at))) from deckel.dart_of(p_player) d where d.id is not null), '{"v":0,"phase":"aus"}')
$$;

-- Liefert null, wenn sich seit p_v nichts geaendert hat.
create or replace function public.deckel_dart(p_token text, p_v bigint default -1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); r jsonb := deckel.dart_view(m.id);
begin
  return case when (r->>'v')::bigint = p_v then null else r end;
end $$;

-- fordern (p_player, p_da), annehmen, weg (absagen, ablehnen, aufgeben), wurf (p_step, p_x, p_y), revanche
create or replace function public.deckel_dart_do(p_token text, p_do text, p_id uuid default null, p_player uuid default null, p_da boolean default true,
  p_step int default null, p_x float8 default null, p_y float8 default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); d deckel.dart; o deckel.dart; i int; f int[]; p int; r int; s int; over boolean; wins boolean;
begin
  -- Alles in einer Runde nacheinander, sonst koennten zwei Einladungen gleichzeitig ueber Kreuz laufen
  perform pg_advisory_xact_lock(hashtextextended('dart' || m.group_id::text, 0));
  delete from deckel.dart where group_id = m.group_id and changed_at < now() - interval '3 hours';

  if p_do = 'fordern' then
    if p_player is null or p_player = m.id or not exists (select 1 from deckel.players where id = p_player and group_id = m.group_id) then raise exception 'dart_wer'; end if;
    o := deckel.dart_of(p_player);
    if o.phase = 'spiel' and m.id not in (o.a, o.b) then raise exception 'dart_besetzt'; end if;
    -- Beide laden sich gegenseitig ein: dann geht es sofort los
    select * into d from deckel.dart where a = p_player and b = m.id and phase = 'offen' and changed_at > now() - interval '30 minutes' order by changed_at desc limit 1;
    if d.id is not null then
      delete from deckel.dart where a = m.id or (b = m.id and phase <> 'offen');
      update deckel.dart set phase = 'spiel', v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
      return deckel.dart_view(m.id);
    end if;
    delete from deckel.dart where a = m.id or (b = m.id and phase <> 'offen');
    insert into deckel.dart (group_id, a, b, da) values (m.group_id, m.id, p_player, coalesce(p_da, true));
    return deckel.dart_view(m.id);
  end if;

  select * into d from deckel.dart where id = p_id and m.id in (a, b) for update;
  if d.id is null then return deckel.dart_view(m.id); end if;                 -- schon vorbei: den neuen Stand zeigen
  i := case when d.a = m.id then 1 else 2 end;

  if p_do = 'weg' then
    delete from deckel.dart where id = d.id;

  elsif p_do = 'annehmen' then
    if d.phase <> 'offen' or i = 1 then return deckel.dart_view(m.id); end if;
    o := deckel.dart_of(d.a);
    if o.phase = 'spiel' then raise exception 'dart_besetzt'; end if;
    delete from deckel.dart where id <> d.id and (a = m.id or (b = m.id and phase <> 'offen'));
    update deckel.dart set phase = 'spiel', v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;

  elsif p_do = 'revanche' then
    if d.phase <> 'ende' then return deckel.dart_view(m.id); end if;
    o := deckel.dart_of(case when i = 1 then d.b else d.a end);
    if o.phase = 'spiel' then raise exception 'dart_besetzt'; end if;
    -- Neue Einladung an dieselbe Person, es faengt an, wer zuletzt nicht angefangen hat
    delete from deckel.dart where id = d.id or a = m.id;
    insert into deckel.dart (group_id, a, b, da, first, turn) values (m.group_id, m.id, case when i = 1 then d.b else d.a end, d.da,
      case when (d.first = 1) = (i = 1) then 2 else 1 end, case when (d.first = 1) = (i = 1) then 2 else 1 end);

  elsif p_do = 'wurf' then
    if d.phase <> 'spiel' or p_step is distinct from d.step then return deckel.dart_view(m.id); end if;     -- schon gemeldet
    if d.turn <> i then raise exception 'bus_warten'; end if;
    if p_x is null or p_y is null or not (abs(p_x) < 3000 and abs(p_y) < 3000) then raise exception 'bus_zug'; end if;
    f := deckel.dart_field(p_x, p_y); p := f[1] * f[2]; r := d.rest[i] - p;
    wins := r = 0 and (not d.da or f[2] = 2);
    over := not wins and r < case when d.da then 2 else 1 end;
    s := d.before - d.rest[i];                                                 -- Punkte dieser Aufnahme vor diesem Pfeil
    d.visit := d.visit || jsonb_build_array(jsonb_build_array(p_x, p_y));
    d.last := d.last || jsonb_build_array(jsonb_build_array(d.step + 1, p_x, p_y));
    if jsonb_array_length(d.last) > 12 then d.last := d.last - 0; end if;
    d.darts[i] := d.darts[i] + 1; d.step := d.step + 1;
    if over then d.rest[i] := d.before; d.points[i] := d.points[i] - s;
    else d.rest[i] := r; d.points[i] := d.points[i] + p; d.high[i] := greatest(d.high[i], s + p); end if;
    if wins then d.phase := 'ende'; d.winner := i;
    elsif over or jsonb_array_length(d.visit) = 3 then d.turn := 3 - i; d.visit := '[]'; d.before := d.rest[3 - i]; end if;
    update deckel.dart set phase = d.phase, winner = d.winner, turn = d.turn, step = d.step, rest = d.rest, points = d.points, darts = d.darts, high = d.high,
      before = d.before, visit = d.visit, last = d.last, v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
  else raise exception 'bus_zug';
  end if;
  return deckel.dart_view(m.id);
end $$;

-- deckel_poll wie in update-tempo.sql, dazu das Dartspiel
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
    ('dart',  public.deckel_dart(p_token, coalesce((p_v->>'dart')::bigint, -1)))) x(k, v) where x.v is not null;
  -- Der Team-Abend hat keine eigene Nummer und kann auch leer sein, deshalb der Vergleich ueber die Pruefsumme
  if h is distinct from p_v->>'team' then r := r || jsonb_build_object('team', t, 'teamv', h); end if;
  return r;
end $$;

revoke all on function deckel.dart_field(float8, float8) from public;
revoke all on function deckel.dart_of(uuid) from public;
revoke all on function deckel.dart_view(uuid) from public;
revoke all on function public.deckel_dart(text, bigint) from public;
revoke all on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) from public;
revoke all on function public.deckel_poll(text, timestamptz, bigint, jsonb) from public;
grant execute on function public.deckel_dart(text, bigint) to anon, authenticated;
grant execute on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) to anon, authenticated;
grant execute on function public.deckel_poll(text, timestamptz, bigint, jsonb) to anon, authenticated;

-- ===== Dart-Rangliste (update-dart-liste.sql) =====
-- Dart-Rangliste: Siege und Niederlagen, nur Spiele gegen andere aus der Runde (zwei Handys oder ein gemeinsames).
-- Ueben, Bot und Dartzaehler zaehlen nicht. Braucht update-dart.sql. Kann gefahrlos mehrfach laufen, vorhandene Daten bleiben.
create table if not exists deckel.dart_result (
  id uuid primary key,                        -- Kennung des Spiels, damit es nur einmal zaehlt
  group_id uuid not null references deckel.groups on delete cascade,
  winner uuid not null references deckel.players on delete cascade,
  loser uuid not null references deckel.players on delete cascade,
  created_at timestamptz not null default now(),
  check (winner <> loser)
);
create index if not exists dart_result_group on deckel.dart_result (group_id);
create index if not exists dart_result_winner on deckel.dart_result (winner);
create index if not exists dart_result_loser on deckel.dart_result (loser);
alter table deckel.dart_result enable row level security;

-- Wie in update-dart.sql, dazu wird das Ergebnis gemerkt
create or replace function public.deckel_dart_do(p_token text, p_do text, p_id uuid default null, p_player uuid default null, p_da boolean default true,
  p_step int default null, p_x float8 default null, p_y float8 default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m deckel.players := deckel.me(p_token); d deckel.dart; o deckel.dart; i int; f int[]; p int; r int; s int; over boolean; wins boolean;
begin
  -- Alles in einer Runde nacheinander, sonst koennten zwei Einladungen gleichzeitig ueber Kreuz laufen
  perform pg_advisory_xact_lock(hashtextextended('dart' || m.group_id::text, 0));
  delete from deckel.dart where group_id = m.group_id and changed_at < now() - interval '3 hours';

  if p_do = 'fordern' then
    if p_player is null or p_player = m.id or not exists (select 1 from deckel.players where id = p_player and group_id = m.group_id) then raise exception 'dart_wer'; end if;
    o := deckel.dart_of(p_player);
    if o.phase = 'spiel' and m.id not in (o.a, o.b) then raise exception 'dart_besetzt'; end if;
    -- Beide laden sich gegenseitig ein: dann geht es sofort los
    select * into d from deckel.dart where a = p_player and b = m.id and phase = 'offen' and changed_at > now() - interval '30 minutes' order by changed_at desc limit 1;
    if d.id is not null then
      delete from deckel.dart where a = m.id or (b = m.id and phase <> 'offen');
      update deckel.dart set phase = 'spiel', v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
      return deckel.dart_view(m.id);
    end if;
    delete from deckel.dart where a = m.id or (b = m.id and phase <> 'offen');
    insert into deckel.dart (group_id, a, b, da) values (m.group_id, m.id, p_player, coalesce(p_da, true));
    return deckel.dart_view(m.id);
  end if;

  select * into d from deckel.dart where id = p_id and m.id in (a, b) for update;
  if d.id is null then return deckel.dart_view(m.id); end if;                 -- schon vorbei: den neuen Stand zeigen
  i := case when d.a = m.id then 1 else 2 end;

  if p_do = 'weg' then
    -- Wer ein laufendes Spiel aufgibt, verliert. Vor dem ersten Pfeil zaehlt es nicht.
    if d.phase = 'spiel' and d.step > 0 then
      insert into deckel.dart_result (id, group_id, winner, loser) values (d.id, d.group_id, case when i = 1 then d.b else d.a end, m.id) on conflict (id) do nothing;
    end if;
    delete from deckel.dart where id = d.id;

  elsif p_do = 'annehmen' then
    if d.phase <> 'offen' or i = 1 then return deckel.dart_view(m.id); end if;
    o := deckel.dart_of(d.a);
    if o.phase = 'spiel' then raise exception 'dart_besetzt'; end if;
    delete from deckel.dart where id <> d.id and (a = m.id or (b = m.id and phase <> 'offen'));
    update deckel.dart set phase = 'spiel', v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;

  elsif p_do = 'revanche' then
    if d.phase <> 'ende' then return deckel.dart_view(m.id); end if;
    o := deckel.dart_of(case when i = 1 then d.b else d.a end);
    if o.phase = 'spiel' then raise exception 'dart_besetzt'; end if;
    -- Neue Einladung an dieselbe Person, es faengt an, wer zuletzt nicht angefangen hat
    delete from deckel.dart where id = d.id or a = m.id;
    insert into deckel.dart (group_id, a, b, da, first, turn) values (m.group_id, m.id, case when i = 1 then d.b else d.a end, d.da,
      case when (d.first = 1) = (i = 1) then 2 else 1 end, case when (d.first = 1) = (i = 1) then 2 else 1 end);

  elsif p_do = 'wurf' then
    if d.phase <> 'spiel' or p_step is distinct from d.step then return deckel.dart_view(m.id); end if;     -- schon gemeldet
    if d.turn <> i then raise exception 'bus_warten'; end if;
    if p_x is null or p_y is null or not (abs(p_x) < 3000 and abs(p_y) < 3000) then raise exception 'bus_zug'; end if;
    f := deckel.dart_field(p_x, p_y); p := f[1] * f[2]; r := d.rest[i] - p;
    wins := r = 0 and (not d.da or f[2] = 2);
    over := not wins and r < case when d.da then 2 else 1 end;
    s := d.before - d.rest[i];                                                 -- Punkte dieser Aufnahme vor diesem Pfeil
    d.visit := d.visit || jsonb_build_array(jsonb_build_array(p_x, p_y));
    d.last := d.last || jsonb_build_array(jsonb_build_array(d.step + 1, p_x, p_y));
    if jsonb_array_length(d.last) > 12 then d.last := d.last - 0; end if;
    d.darts[i] := d.darts[i] + 1; d.step := d.step + 1;
    if over then d.rest[i] := d.before; d.points[i] := d.points[i] - s;
    else d.rest[i] := r; d.points[i] := d.points[i] + p; d.high[i] := greatest(d.high[i], s + p); end if;
    if wins then d.phase := 'ende'; d.winner := i;
      insert into deckel.dart_result (id, group_id, winner, loser) values (d.id, d.group_id, m.id, case when i = 1 then d.b else d.a end) on conflict (id) do nothing;
    elsif over or jsonb_array_length(d.visit) = 3 then d.turn := 3 - i; d.visit := '[]'; d.before := d.rest[3 - i]; end if;
    update deckel.dart set phase = d.phase, winner = d.winner, turn = d.turn, step = d.step, rest = d.rest, points = d.points, darts = d.darts, high = d.high,
      before = d.before, visit = d.visit, last = d.last, v = nextval('deckel.dart_v'), changed_at = now() where id = d.id;
  else raise exception 'bus_zug';
  end if;
  return deckel.dart_view(m.id);
end $$;

-- Ergebnis von einem gemeinsamen Handy. Nur wer selbst mitgespielt hat, darf es melden.
create or replace function public.deckel_dart_result(p_token text, p_id uuid, p_winner uuid, p_loser uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_id is null or p_winner is null or p_loser is null or p_winner = p_loser or m.id not in (p_winner, p_loser)
    or (select count(*) from deckel.players where id in (p_winner, p_loser) and group_id = m.group_id) <> 2 then raise exception 'bus_zug'; end if;
  insert into deckel.dart_result (id, group_id, winner, loser) values (p_id, m.group_id, p_winner, p_loser) on conflict (id) do nothing;
end $$;

-- Siege (s) und Niederlagen (n) je Person (p), nur wer schon gespielt hat
create or replace function public.deckel_dart_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('p', x.p, 's', x.s, 'n', x.n)) from (
    select y.p, count(*) filter (where y.w) s, count(*) filter (where not y.w) n from (
      select winner p, true w from deckel.dart_result where group_id = m.group_id
      union all select loser, false from deckel.dart_result where group_id = m.group_id) y group by y.p) x), '[]');
end $$;

-- Gerade erst beendete Spiele von vor dieser Aenderung nachtragen
insert into deckel.dart_result (id, group_id, winner, loser)
  select id, group_id, case winner when 1 then a else b end, case winner when 1 then b else a end from deckel.dart where phase = 'ende' and winner is not null
  on conflict (id) do nothing;

revoke all on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) from public;
revoke all on function public.deckel_dart_result(text, uuid, uuid, uuid) from public;
revoke all on function public.deckel_dart_list(text) from public;
grant execute on function public.deckel_dart_do(text, text, uuid, uuid, boolean, int, float8, float8) to anon, authenticated;
grant execute on function public.deckel_dart_result(text, uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.deckel_dart_list(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Wasser ist keine Sorte mehr. Alte Einträge bleiben mit Foto und Punkten und heißen in der App "Alkoholfrei".
create or replace function deckel.default_points() returns jsonb language sql immutable set search_path = '' as
$$ select '{"bier":2,"radler":1,"wein":2,"sekt":2,"longdrink":5,"anderes":2}'::jsonb $$;
update deckel.groups set points = points - 'wasser', version = version + 1 where points ? 'wasser';
update deckel.words set word = 'Melone' where word = 'Wassermelone';
update deckel.words set hint = 'Kapitän' where word = 'Kreuzfahrt';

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
    ('kronkorken','rahmen',300), ('hopfen','rahmen',350), ('brezel','rahmen',400), ('donut','rahmen',450), ('fass','rahmen',500),
    ('schaum','rahmen',600), ('chip','rahmen',550), ('rosen','rahmen',650), ('lorbeer','rahmen',750), ('disco','rahmen',850),
    ('lichter','rahmen',950), ('diamant','rahmen',2500), ('zahnrad','rahmen',800), ('krake','rahmen',900), ('schlange','rahmen',1000),
    ('eis','rahmen',1100), ('fluegel','rahmen',1300), ('weltall','rahmen',1400), ('lava','rahmen',1600), ('drache','rahmen',2000),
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

-- Blackjack: Bei Gleichstand kommt der Einsatz zurück, zwei gleichwertige Startkarten kann man splitten.
-- Einmal im SQL-Editor ausführen, darf man auch mehrmals.
alter table deckel.casino_sitz add column if not exists karten2 int[] not null default '{}';   -- zweiter Stapel nach dem Splitten
alter table deckel.casino_sitz add column if not exists hand int not null default 0;           -- 0 nicht gesplittet, 1 oder 2: dieser Stapel ist dran. einsatz gilt dann für beide zusammen

create or replace function deckel.casino_black_ende(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; b int[]; p int[]; s deckel.casino_sitz; a int[]; k int[]; n bigint; x bigint; zurueck bigint; summe bigint; je jsonb; e jsonb := '{}'; einzeln jsonb := '{}';
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel; b := t.mitte; p := deckel.casino_bj(b);
  -- Die Bank zieht nur, wenn noch jemand gegen sie steht
  if exists (select 1 from deckel.casino_sitz q where q.group_id = g and q.spiel = p_spiel and not q.wartet and not q.raus and q.einsatz > 0 and (
      (q.hand = 0 and (deckel.casino_bj(q.karten))[1] <= 21 and not (cardinality(q.karten) = 2 and (deckel.casino_bj(q.karten))[1] = 21))
      or (q.hand > 0 and least((deckel.casino_bj(q.karten))[1], (deckel.casino_bj(q.karten2))[1]) <= 21))) then
    while p[1] < 17 or (p[1] = 17 and p[2] = 1) loop b := b || t.deck[1]; t.deck := t.deck[2:]; p := deckel.casino_bj(b); end loop;
  end if;
  for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and einsatz > 0 order by platz loop
    n := case when s.hand > 0 then s.einsatz / 2 else s.einsatz end; zurueck := 0; summe := 0; je := '[]';
    for i in 1..case when s.hand > 0 then 2 else 1 end loop
      k := case when i = 2 then s.karten2 else s.karten end; a := deckel.casino_bj(k);
      x := case when s.raus or a[1] > 21 then -n
        when s.hand = 0 and cardinality(k) = 2 and a[1] = 21 then case when cardinality(b) = 2 and p[1] = 21 then 0 else greatest(1, n * 6 / 5) end
        when cardinality(b) = 2 and p[1] = 21 then -n
        when p[1] > 21 or a[1] > p[1] then n when a[1] = p[1] then 0 else -n end;
      if x >= 0 then zurueck := zurueck + n + x; end if;
      summe := summe + x; je := je || to_jsonb(x);
    end loop;
    if zurueck > 0 then perform deckel.casino_gib(s.player_id, zurueck); end if;
    e := e || jsonb_build_object(s.player_id, summe);
    if s.hand > 0 then einzeln := einzeln || jsonb_build_object(s.player_id, je); end if;
  end loop;
  update deckel.casino_sitz set einsatz = 0, bereit = false, hand = 0, karten2 = '{}' where group_id = g and spiel = p_spiel;
  update deckel.casino_tisch set mitte = b, phase = 'pause', frist = case when p_spiel = 'black' then now() + interval '30 seconds' end where group_id = g and spiel = p_spiel;
  perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'ende', 'b', b, 'g', e, 'je', einzeln));
end $$;

create or replace function deckel.casino_black_tat(g uuid, p_spiel text, p_was text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz; k int[]; e jsonb; fertig boolean;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and platz = t.zug;
  k := case when s.hand = 2 then s.karten2 else s.karten end; e := jsonb_build_object('t', 'tat', 'id', s.player_id, 'was', p_was);
  if p_was in ('doppelt', 'teilen') then
    -- Verdoppeln nur mit 10 oder 11, Splitten nur mit zwei gleichwertigen Karten. Nach dem Splitten geht beides nicht mehr, beide Stapel haben immer denselben Einsatz.
    if s.hand > 0 or cardinality(k) <> 2 or (select chips from deckel.casino_konto where player_id = s.player_id) < s.einsatz
      or (p_was = 'doppelt' and (deckel.casino_bj(k))[1] not in (10, 11))
      or (p_was = 'teilen' and (deckel.casino_bj(k[1:1]))[1] <> (deckel.casino_bj(k[2:2]))[1]) then raise exception 'bus_zug'; end if;
    perform deckel.casino_gib(s.player_id, -s.einsatz); update deckel.casino_sitz set einsatz = einsatz * 2 where group_id = g and spiel = p_spiel and player_id = s.player_id;
  elsif p_was not in ('karte', 'stehen') then raise exception 'bus_zug'; end if;
  if p_was = 'teilen' then
    e := e || jsonb_build_object('c', t.deck[1:2]); s.karten := array[k[1], t.deck[1]]; s.karten2 := array[k[2], t.deck[2]]; s.hand := 1; t.deck := t.deck[3:]; k := s.karten;
  elsif p_was <> 'stehen' then
    e := e || jsonb_build_object('c', t.deck[1]); k := k || t.deck[1]; t.deck := t.deck[2:];
    if s.hand = 2 then s.karten2 := k; else s.karten := k; end if;
  end if;
  fertig := p_was in ('stehen', 'doppelt') or (deckel.casino_bj(k))[1] >= 21;
  if fertig and s.hand = 1 then s.hand := 2; fertig := (deckel.casino_bj(s.karten2))[1] >= 21; end if;
  update deckel.casino_sitz set karten = s.karten, karten2 = s.karten2, hand = s.hand where group_id = g and spiel = p_spiel and player_id = s.player_id;
  update deckel.casino_tisch set deck = t.deck, frist = case when p_spiel = 'black' then now() + interval '35 seconds' end where group_id = g and spiel = p_spiel;
  perform deckel.casino_log(g, p_spiel, e);
  if fertig then perform deckel.casino_black_weiter(g, p_spiel); end if;
end $$;
create or replace function deckel.casino_zeit(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  if t.phase = 'spiel' then
    select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and platz = t.zug;
    if not found then perform deckel.casino_abbruch(g, p_spiel); return; end if;              -- wurde aus der Runde geloescht
    if s.faul >= 1 then perform deckel.casino_weg(g, p_spiel, s.player_id); return; end if;
    update deckel.casino_sitz set faul = faul + 1 where group_id = g and spiel = p_spiel and player_id = s.player_id;
    if p_spiel = 'poker' then perform deckel.casino_poker_tat(g, case when s.einsatz >= t.hoch then 'mit' else 'pass' end, 0); else
      perform deckel.casino_black_tat(g, p_spiel, 'stehen');
      -- Nach dem Splitten bleiben beide Stapel stehen, sonst waere der zweite schon das zweite Versaeumnis
      if exists (select 1 from deckel.casino_tisch where group_id = g and spiel = p_spiel and phase = 'spiel' and zug = t.zug) then perform deckel.casino_black_tat(g, p_spiel, 'stehen'); end if;
    end if;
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



-- Anonymes Feedback: Jeder in der Runde kann schreiben, lesen und loeschen kann nur Tom.
-- Wer etwas geschrieben hat, wird nirgends gespeichert, auch keine Uhrzeit, nur der Tag. Deshalb steht hier absichtlich kein player_id.
-- Kann gefahrlos mehrfach laufen und aendert keine anderen Daten.
create table if not exists deckel.feedback (
  id uuid primary key,                       -- vom Handy ausgewuerfelt, damit bei schlechtem Netz nichts doppelt ankommt
  group_id uuid not null references deckel.groups on delete cascade,
  tag date not null,
  text text not null check (char_length(text) between 1 and 500)
);
create index if not exists feedback_group on deckel.feedback (group_id, tag);
alter table deckel.feedback enable row level security;

-- Die Bremse zaehlt fuer die ganze Runde (40 am Tag), denn je Person ginge sie nur mit Namen.
create or replace function public.deckel_feedback(p_token text, p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t text := btrim(coalesce(p_text,''), E' \n\r\t'); h date := (now() at time zone 'Europe/Berlin')::date;
begin
  if p_id is null or char_length(t) not between 1 and 500 then raise exception 'feedback'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;
  if exists (select 1 from deckel.feedback where id = p_id) then return; end if;
  if (select count(*) from deckel.feedback where group_id = m.group_id and tag = h) >= 40 then raise exception 'feedback_voll'; end if;
  insert into deckel.feedback (id, group_id, tag, text) values (p_id, m.group_id, h, t);
end $$;

-- Innerhalb eines Tages nach der zufaelligen Kennung sortiert: Die Reihenfolge verraet nichts.
create or replace function public.deckel_feedback_liste(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'tag', f.tag, 'text', f.text) order by f.tag desc, f.id) from deckel.feedback f where f.group_id = m.group_id), '[]');
end $$;

create or replace function public.deckel_feedback_weg(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  delete from deckel.feedback where id = p_id and group_id = m.group_id;
end $$;

revoke all on table deckel.feedback from public, anon, authenticated;
revoke all on function public.deckel_feedback(text, uuid, text) from public;
revoke all on function public.deckel_feedback_liste(text) from public;
revoke all on function public.deckel_feedback_weg(text, uuid) from public;
grant execute on function public.deckel_feedback(text, uuid, text) to anon, authenticated;
grant execute on function public.deckel_feedback_liste(text) to anon, authenticated;
grant execute on function public.deckel_feedback_weg(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Admin-Rahmen um Toms Profilbild: Tom schaltet ihn fuer alle Handys ein und aus.
-- Aendert keine vorhandenen Daten. Kann gefahrlos mehrfach laufen. Braucht update-kasten.sql.
alter table deckel.groups add column if not exists rahmen boolean not null default true;

create or replace function public.deckel_rahmen(p_token text, p_an boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  update deckel.groups set rahmen = coalesce(p_an, true) where id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; h int; v bigint;
begin
  select * into g from deckel.groups where id = m.group_id;
  h := deckel.happy_phase(g.happy); if h = 1 and not m.is_admin then h := 0; end if;
  v := g.version * 10 + h;
  if v = p_version then return null; end if;
  return jsonb_build_object(
    'version', v, 'name', g.name, 'code', g.code, 'points', g.points, 'extra', g.extra,
    'me', m.id, 'admin', m.is_admin, 'rahmen', g.rahmen,
    'happy', case h when 2 then jsonb_build_object('kind', g.happy->'kind', 'from', g.happy->'start', 'left', extract(epoch from (g.happy->>'ende')::timestamptz - now()))
      when 1 then jsonb_build_object('plan', true, 'kind', g.happy->'wish', 'von', g.happy->'von', 'bis', g.happy->'bis') end,
    'kasten', coalesce((select jsonb_agg(jsonb_build_object('id', k.drink_id, 'player', k.player_id, 'at', k.at) order by k.at desc)
      from deckel.kasten k where k.group_id = g.id and k.at > now() - interval '7 days'), '[]'),
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0),
        'kinds',coalesce((select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) n from deckel.drinks
          where player_id = p.id and (p_since is null or created_at >= p_since) group by kind) k), '{}'),
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id),
        -- Tage hintereinander mit Getraenk: beste Streak, letzte Streak und ihr letzter Tag. Ob sie noch laeuft, entscheidet die App.
        'streak',(select jsonb_build_object('best', coalesce(max(r.n), 0), 'run', coalesce((array_agg(r.n order by r.last desc))[1], 0), 'last', max(r.last))
          from (select count(*) n, max(t.day) last from (select u.day, u.day - (row_number() over (order by u.day))::int part
            from (select distinct deckel.day_of(created_at) as day from deckel.drinks where player_id = p.id and kind <> 'wasser') u) t group by t.part) r)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id),
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id),
        'last',(select coalesce(jsonb_agg(jsonb_build_object('player',c.player_id,'text',c.text) order by c.at),'[]')
          from (select * from deckel.comments where drink_id = d.id order by at desc limit 2) c))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

revoke all on function public.deckel_rahmen(text, boolean) from public;
revoke all on function public.deckel_state(text, timestamptz, bigint) from public;
grant execute on function public.deckel_rahmen(text, boolean) to anon, authenticated;
grant execute on function public.deckel_state(text, timestamptz, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Team-Abend: Wer im Siegerteam ist oder die meisten Punkte von allen hat, bekommt seine eigenen Punkte des Abends zusaetzlich als Chips fuers Casino.
-- Die Punkte in der Rangliste bleiben. Kann gefahrlos mehrfach laufen. Braucht update-team.sql, update-casino.sql und pg_cron.
-- chips: null = noch nicht abgerechnet, sonst {Spieler: Chips}. Abende, die beim ersten Lauf schon vorbei sind, gehen leer aus.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'deckel' and table_name = 'teams' and column_name = 'chips') then
    alter table deckel.teams add column chips jsonb;
    update deckel.teams set chips = '{}' where least(ended_at, until) <= now();
  end if;
end $$;

-- Rechnet einen beendeten Team-Abend genau einmal ab. Es zaehlen nur Getraenke, wie in der App.
-- Teilen sich mehrere, aber nicht alle Teams den ersten Platz, bekommen sie alle ihre Chips. Haben alle gleich viel, hat kein Team gewonnen.
-- Wer die meisten Punkte von allen hat, bekommt seine immer als Chips, auch im Verliererteam und bei Gleichstand (einmal, nie doppelt).
-- Reihenfolge der Sperren wie im Casino: erst die Casino-Sperre der Runde, dann alles andere.
create or replace function deckel.team_lohn(p_team uuid) returns void
language plpgsql set search_path = '' as $$
declare t deckel.teams; wer record; aus jsonb;
begin
  select * into t from deckel.teams where id = p_team;
  if t.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('casino' || t.group_id::text, 0));
  select * into t from deckel.teams where id = p_team and chips is null and least(ended_at, until) <= now() for update;
  if t.id is null then return; end if;
  with p as (
    select x.player_id, x.side,
      (select coalesce(sum(d.points), 0) from deckel.drinks d where d.player_id = x.player_id and d.created_at >= x.since and d.created_at <= least(t.ended_at, t.until)) n
    from deckel.team_players x where x.team_id = t.id),
  s as (select z.side, coalesce(sum(p.n), 0) n from generate_series(0, t.teams - 1) z (side) left join p on p.side = z.side group by z.side)
  select coalesce(jsonb_object_agg(p.player_id, p.n), '{}') into aus from p join s on s.side = p.side
    where p.n > 0 and ((s.n = (select max(n) from s) and exists (select 1 from s x where x.n < s.n)) or p.n = (select max(n) from p));
  for wer in select key::uuid id, value::bigint n from jsonb_each_text(aus) loop
    perform deckel.casino_auf(t.group_id, wer.id);
    perform deckel.casino_gib(wer.id, wer.n);
  end loop;
  update deckel.teams set chips = aus where id = t.id;
  if aus <> '{}' then update deckel.casino set v = nextval('deckel.casino_v') where group_id = t.group_id; end if;
end $$;

-- Fuer die Abende, die von selbst um 6 Uhr enden
create or replace function deckel.team_lohn_alle() returns void
language plpgsql set search_path = '' as $$
declare x uuid;
begin
  for x in select id from deckel.teams where chips is null and least(ended_at, until) <= now() order by group_id, started_at loop
    perform deckel.team_lohn(x);
  end loop;
end $$;

-- wie in update-team.sql, dazu die Chips. Spielsiege zaehlen seit v107 nicht mehr (Wunsch Boss), win und wins bleiben als 0 fuer Handys mit alter App
create or replace function deckel.team_view(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'draw', t.draw, 'host', t.host, 'win', 0, 'teams', t.teams, 'start', t.started_at,
    'end', case when t.stop <= now() then t.stop end, 'chips', t.chips,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.player_id, 'side', p.side,
        'pts', (select coalesce(sum(d.points), 0) from deckel.drinks d where d.player_id = p.player_id and d.created_at >= p.since and d.created_at <= t.stop),
        'wins', 0)
      order by p.since, md5(p.player_id::text || t.draw)) from deckel.team_players p where p.team_id = t.id), '[]'))
  from (select x.*, least(x.ended_at, x.until) stop from deckel.teams x where x.group_id = p_group order by x.started_at desc limit 1) t
  where t.stop > now() - interval '12 hours';
$$;

create or replace function public.deckel_team_do(p_token text, p_do text, p_arg text, p_teams int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t deckel.teams; who uuid[]; flip int := floor(random() * 60); x uuid; a int;
begin
  if p_do = 'aus' then perform pg_advisory_xact_lock(hashtextextended('casino' || m.group_id::text, 0)); end if;      -- vor der Sperre der Runde, wie im Casino
  perform 1 from deckel.groups where id = m.group_id for update;       -- zwei Handys gleichzeitig: eins wartet
  select * into t from deckel.teams where group_id = m.group_id and ended_at is null and until > now() order by started_at desc limit 1;
  if p_do in ('los', 'dazu') then
    select coalesce(array_agg(p.id order by random()), '{}') into who from deckel.players p
      where p.group_id = m.group_id and p.id::text = any (string_to_array(coalesce(p_arg, ''), ','));
  end if;
  if p_do = 'los' then
    if t.id is not null then raise exception 'team_laeuft'; end if;
    if p_teams is null or p_teams not between 2 and 6 or cardinality(who) < p_teams then raise exception 'team_wenige'; end if;
    insert into deckel.teams (group_id, host, teams, until)
      values (m.group_id, m.id, p_teams, ((deckel.day_of(now()) + 1)::timestamp + interval '6 hours') at time zone 'Europe/Berlin') returning * into t;
    insert into deckel.team_players (team_id, player_id, side) select t.id, u.id, (u.n + flip) % p_teams from unnest(who) with ordinality u (id, n);
    return deckel.team_view(m.group_id);
  end if;
  if t.id is null then raise exception 'team_aus'; end if;
  if p_do = 'dazu' then
    foreach x in array who loop
      continue when exists (select 1 from deckel.team_players where team_id = t.id and player_id = x);
      select z.side into a from generate_series(0, t.teams - 1) z (side) order by      -- das kleinste Team, bei Gleichstand entscheidet das Los
        (select count(*) from deckel.team_players p where p.team_id = t.id and p.side = z.side), random() limit 1;
      insert into deckel.team_players (team_id, player_id, side) values (t.id, x, a);
    end loop;
    return deckel.team_view(m.group_id);
  end if;
  if not m.is_admin and t.host is distinct from m.id then raise exception 'team_recht'; end if;
  if p_do = 'neu' then
    if exists (select 1 from jsonb_array_elements(deckel.team_view(m.group_id) -> 'players') p where (p ->> 'pts')::bigint > 0 or (p ->> 'wins')::int > 0) then raise exception 'team_punkte'; end if;
    update deckel.team_players p set side = (o.n + flip) % t.teams, since = now()
      from (select player_id, row_number() over (order by random()) n from deckel.team_players where team_id = t.id) o where p.team_id = t.id and p.player_id = o.player_id;
    update deckel.teams set draw = draw + 1 where id = t.id;
  elsif p_do = 'aus' then
    update deckel.teams set ended_at = now() where id = t.id;
    perform deckel.team_lohn(t.id);
  end if;
  return deckel.team_view(m.group_id);
end $$;

revoke all on function deckel.team_lohn(uuid) from public;
revoke all on function deckel.team_lohn_alle() from public;
revoke all on function deckel.team_view(uuid) from public;
revoke all on function public.deckel_team_do(text, text, text, int) from public;
grant execute on function public.deckel_team_do(text, text, text, int) to anon, authenticated;
-- 6 Uhr in Berlin ist 4 Uhr (Sommer) oder 5 Uhr (Winter) UTC
select cron.schedule('deckel-team-chips', '0,1,5 4,5 * * *', 'select deckel.team_lohn_alle()');
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Admin-Look fuer Tom: roter Name und Titel ADMIN, dazu der Rahmen aus update-rahmen.sql. Tom schaltet jedes Teil fuer alle Handys ein und aus.
-- Aendert keine vorhandenen Daten. Kann gefahrlos mehrfach laufen. Braucht update-rahmen.sql.
alter table deckel.groups add column if not exists rotname boolean not null default true;
alter table deckel.groups add column if not exists admintitel boolean not null default true;

-- p_was: rahmen, rotname, admintitel oder alles
create or replace function public.deckel_adminlook(p_token text, p_was text, p_an boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  update deckel.groups set rahmen = case when p_was in ('rahmen', 'alles') then coalesce(p_an, true) else rahmen end,
    rotname = case when p_was in ('rotname', 'alles') then coalesce(p_an, true) else rotname end,
    admintitel = case when p_was in ('admintitel', 'alles') then coalesce(p_an, true) else admintitel end where id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

create or replace function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; h int; v bigint;
begin
  select * into g from deckel.groups where id = m.group_id;
  h := deckel.happy_phase(g.happy); if h = 1 and not m.is_admin then h := 0; end if;
  v := g.version * 10 + h;
  if v = p_version then return null; end if;
  return jsonb_build_object(
    'version', v, 'name', g.name, 'code', g.code, 'points', g.points, 'extra', g.extra,
    'me', m.id, 'admin', m.is_admin, 'rahmen', g.rahmen, 'rotname', g.rotname, 'admintitel', g.admintitel,
    'happy', case h when 2 then jsonb_build_object('kind', g.happy->'kind', 'from', g.happy->'start', 'left', extract(epoch from (g.happy->>'ende')::timestamptz - now()))
      when 1 then jsonb_build_object('plan', true, 'kind', g.happy->'wish', 'von', g.happy->'von', 'bis', g.happy->'bis') end,
    'kasten', coalesce((select jsonb_agg(jsonb_build_object('id', k.drink_id, 'player', k.player_id, 'at', k.at) order by k.at desc)
      from deckel.kasten k where k.group_id = g.id and k.at > now() - interval '7 days'), '[]'),
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0),
        'kinds',coalesce((select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) n from deckel.drinks
          where player_id = p.id and (p_since is null or created_at >= p_since) group by kind) k), '{}'),
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id),
        -- Tage hintereinander mit Getraenk: beste Streak, letzte Streak und ihr letzter Tag. Ob sie noch laeuft, entscheidet die App.
        'streak',(select jsonb_build_object('best', coalesce(max(r.n), 0), 'run', coalesce((array_agg(r.n order by r.last desc))[1], 0), 'last', max(r.last))
          from (select count(*) n, max(t.day) last from (select u.day, u.day - (row_number() over (order by u.day))::int part
            from (select distinct deckel.day_of(created_at) as day from deckel.drinks where player_id = p.id and kind <> 'wasser') u) t group by t.part) r)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id),
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id),
        'last',(select coalesce(jsonb_agg(jsonb_build_object('player',c.player_id,'text',c.text) order by c.at),'[]')
          from (select * from deckel.comments where drink_id = d.id order by at desc limit 2) c))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

revoke all on function public.deckel_adminlook(text, text, boolean) from public;
revoke all on function public.deckel_state(text, timestamptz, bigint) from public;
grant execute on function public.deckel_adminlook(text, text, boolean) to anon, authenticated;
grant execute on function public.deckel_state(text, timestamptz, bigint) to anon, authenticated;

-- ===== Dartzähler in der Rangliste (update-dart-zaehler.sql) =====
-- Dartzaehler zaehlt fuer die Dart-Rangliste. Braucht update-dart-liste.sql. Kann gefahrlos mehrfach laufen, vorhandene Daten bleiben.
-- Eine Zeile je Person aus der Runde: Wer gewinnt, bekommt einen Sieg, alle anderen eine Niederlage. Gaeste ohne App stehen hier nicht.
create table if not exists deckel.dart_zaehler (
  id uuid not null,                           -- Kennung des Spiels, vergibt das Handy
  group_id uuid not null references deckel.groups on delete cascade,
  player uuid not null references deckel.players on delete cascade,
  won boolean not null,
  created_at timestamptz not null default now(),
  primary key (id, player)
);
create index if not exists dart_zaehler_group on deckel.dart_zaehler (group_id);
create index if not exists dart_zaehler_player on deckel.dart_zaehler (player);
alter table deckel.dart_zaehler enable row level security;

-- Ergebnis eines Spiels melden. p_winner ist null, wenn ein Gast gewonnen hat. Ohne p_losers wird das Ergebnis zurueckgenommen.
-- Dieselbe Kennung ersetzt das alte Ergebnis, damit "Letzte Eingabe zuruecknehmen" nichts doppelt zaehlt.
create or replace function public.deckel_dart_zaehler(p_token text, p_id uuid, p_winner uuid, p_losers uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); l uuid[]; w uuid;
begin
  if p_id is null or coalesce(cardinality(p_losers), 0) > 8 then raise exception 'bus_zug'; end if;
  perform pg_advisory_xact_lock(hashtextextended('dartz' || p_id::text, 0));
  if exists (select 1 from deckel.dart_zaehler where id = p_id and group_id <> m.group_id) then raise exception 'bus_zug'; end if;
  delete from deckel.dart_zaehler where id = p_id;
  if coalesce(cardinality(p_losers), 0) = 0 then return; end if;
  select id into w from deckel.players where id = p_winner and group_id = m.group_id;
  select array_agg(id) into l from deckel.players where id = any(p_losers) and group_id = m.group_id and id is distinct from w;
  -- Es muessen mindestens zwei aus der Runde mitgespielt haben
  if coalesce(cardinality(l), 0) + (w is not null)::int < 2 then return; end if;
  insert into deckel.dart_zaehler (id, group_id, player, won) select p_id, m.group_id, x, false from unnest(l) x;
  if w is not null then insert into deckel.dart_zaehler (id, group_id, player, won) values (p_id, m.group_id, w, true); end if;
end $$;

-- Wie in update-dart-liste.sql, dazu die Ergebnisse vom Dartzaehler
create or replace function public.deckel_dart_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('p', x.p, 's', x.s, 'n', x.n)) from (
    select y.p, count(*) filter (where y.w) s, count(*) filter (where not y.w) n from (
      select winner p, true w from deckel.dart_result where group_id = m.group_id
      union all select loser, false from deckel.dart_result where group_id = m.group_id
      union all select player, won from deckel.dart_zaehler where group_id = m.group_id) y group by y.p) x), '[]');
end $$;

revoke all on function public.deckel_dart_zaehler(text, uuid, uuid, uuid[]) from public;
revoke all on function public.deckel_dart_list(text) from public;
grant execute on function public.deckel_dart_zaehler(text, uuid, uuid, uuid[]) to anon, authenticated;
grant execute on function public.deckel_dart_list(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Mehrere Happy Hours gleichzeitig: jede hat ihr Getraenk und ihre eigene Stunde. Kann gefahrlos mehrfach laufen.
-- Getraenke und Punkte bleiben, eine schon geplante oder laufende Happy Hour laeuft unveraendert weiter. Braucht update-adminlook.sql.
-- groups.happy ist jetzt eine Liste: [{id, wish, kind, von, bis, start, ende}], wish null = ausgelost. Vergangene bleiben 7 Tage stehen,
-- damit nachgereichte Fotos (update-netz.sql) noch richtig zaehlen.
update deckel.groups set happy = jsonb_build_array(happy || jsonb_build_object('id', gen_random_uuid())) where jsonb_typeof(happy) = 'object';

-- 2, wenn das Getraenk zu dieser Zeit in einer Happy Hour war, sonst 1
create or replace function deckel.happy_mal(p_happy jsonb, p_kind text, p_at timestamptz) returns int language sql stable set search_path = '' as $$
  select case when exists (select 1 from jsonb_array_elements(p_happy) h where h->>'kind' = p_kind
    and p_at >= (h->>'start')::timestamptz and p_at < (h->>'ende')::timestamptz) then 2 else 1 end $$;

-- Einschalten. p_kinds: diese Getraenke starten zusammen. Ohne p_kinds gilt p_kind, null lost eines aus. Jedes Getraenk nur einmal zur selben Zeit.
-- p_now startet sofort, sonst zufaellig zwischen 20 und 24 Uhr deutscher Zeit, nach 23:30 Uhr innerhalb der naechsten halben Stunde.
drop function if exists public.deckel_happy(text, text, boolean);
create or replace function public.deckel_happy(p_token text, p_kind text default null, p_now boolean default false, p_kinds text[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; k text; neu text; i int; l jsonb; e jsonb;
  wahl text[] := case when cardinality(p_kinds) > 0 then p_kinds else array[p_kind] end;
  abend timestamptz := (((now() at time zone 'Europe/Berlin') - interval '6 hours')::date + time '20:00') at time zone 'Europe/Berlin';
  von timestamptz := greatest(now(), abend); bis timestamptz := greatest(abend + interval '4 hours', von + interval '30 minutes');
  start timestamptz := case when p_now then now() else von + random() * (bis - von) end;
begin
  if not m.is_admin then raise exception 'recht'; end if;
  select * into g from deckel.groups where id = m.group_id for update;
  select coalesce(jsonb_agg(h order by n), '[]') into l from jsonb_array_elements(g.happy) with ordinality t(h, n) where (h->>'ende')::timestamptz > now() - interval '7 days';
  foreach k in array wahl loop
    if k is not null and not g.points ? k then raise exception 'getraenk'; end if;
    -- Ein freies Getraenk zum Auslosen: nicht belegt und nicht gerade selbst gewaehlt
    select p.key into neu from jsonb_each_text(g.points) p where p.value::int > 0 and not coalesce(p.key = any(wahl), false)
      and not exists (select 1 from jsonb_array_elements(l) h where h->>'kind' = p.key and deckel.happy_phase(h) > 0) order by random() limit 1;
    if k is null then
      if neu is null then raise exception 'happy_voll'; end if;
      e := jsonb_build_object('kind', neu);
    else
      select t.n - 1, t.h into i, e from jsonb_array_elements(l) with ordinality t(h, n) where t.h->>'kind' = k and deckel.happy_phase(t.h) > 0;
      if found then
        -- Ist das Getraenk nur heimlich ausgelost und noch nicht gestartet, wird dort neu gelost. So verraet sich nichts.
        if deckel.happy_phase(e) = 2 or e->>'wish' is not null or neu is null then raise exception 'happy_da'; end if;
        l := jsonb_set(l, array[i::text, 'kind'], to_jsonb(neu));
      end if;
      e := jsonb_build_object('kind', k);
    end if;
    l := l || jsonb_build_array(e || jsonb_build_object('id', gen_random_uuid(), 'wish', k, 'von', von, 'bis', bis, 'start', start, 'ende', start + interval '1 hour'));
  end loop;
  update deckel.groups set happy = l where id = g.id;
  perform deckel.bump(g.id);
end $$;

-- Eine beenden oder absagen, ohne p_id alle. Geplante verschwinden, laufende enden jetzt.
drop function if exists public.deckel_happy_stop(text);
create or replace function public.deckel_happy_stop(p_token text, p_id text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  update deckel.groups g set happy = (select jsonb_agg(case when deckel.happy_phase(h) = 2 and (p_id is null or h->>'id' = p_id) then h || jsonb_build_object('ende', now()) else h end order by n)
    from jsonb_array_elements(g.happy) with ordinality t(h, n) where not (deckel.happy_phase(h) = 1 and (p_id is null or h->>'id' = p_id))) where g.id = m.group_id;
  perform deckel.bump(m.group_id);
end $$;

-- Eintragen: wie in update-platz.sql, doppelt in jeder laufenden Happy Hour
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
  x := deckel.happy_mal(g.happy, p_kind, now()); pts := pts * x;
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

-- Nachgereichte Fotos: wie in update-netz.sql
create or replace function public.deckel_drink_spaeter(p_token text, p_id uuid, p_kind text, p_label text, p_photo text, p_ago int)
returns int language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; pts int; x int;
  t timestamptz := now() - make_interval(secs => least(greatest(coalesce(p_ago, 0), 0), 604800));
begin
  select * into g from deckel.groups where id = m.group_id for update;
  -- Kam es beim ersten Versuch doch schon an, bleibt alles, wie es ist
  select points into pts from deckel.drinks where id = p_id and player_id = m.id;
  if found then return pts; end if;
  pts := public.deckel_drink(p_token, p_id, p_kind, p_label, p_photo);
  -- Doppelt zaehlt, was in der Happy Hour eingetragen wurde, nicht was in ihr ankommt
  x := deckel.happy_mal(g.happy, p_kind, t);
  pts := (g.points ->> p_kind)::int * x;
  update deckel.drinks set created_at = t, angekommen = now(), mal = x, points = pts where id = p_id;
  return pts;
end $$;

-- Eigene Fehler korrigieren: wie in update-korrigieren.sql
create or replace function public.deckel_drink_fix(p_token text, p_drink uuid, p_kind text, p_label text) returns int
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; d deckel.drinks; x int := 1;
begin
  select * into g from deckel.groups where id = m.group_id for update;
  if not deckel.fixable(m.id, p_drink) then raise exception 'zu_spaet'; end if;
  select * into d from deckel.drinks where id = p_drink;
  if p_kind is distinct from d.kind then
    if p_kind is null or not g.points ? p_kind then raise exception 'getraenk'; end if;
    x := deckel.happy_mal(g.happy, p_kind, d.created_at);
    if not d.fixed then d.points := (g.points->>p_kind)::int * x; d.mal := x; end if;
  end if;
  update deckel.drinks set kind = coalesce(p_kind, d.kind), label = left(btrim(coalesce(p_label,'')),40), points = d.points, mal = d.mal where id = d.id;
  perform deckel.bump(g.id);
  return d.points;
end $$;

-- Stand der Runde: wie in update-adminlook.sql, dazu alle Happy Hours. Die Version zaehlt Starts und Enden mit, damit beides bei allen ankommt.
-- Geplante sieht nur Tom, ihre genaue Startzeit niemand.
create or replace function public.deckel_state(p_token text, p_since timestamptz default null, p_version bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g deckel.groups; n int; hs jsonb; v bigint;
begin
  select * into g from deckel.groups where id = m.group_id;
  select count(*) filter (where now() >= (h->>'start')::timestamptz) + count(*) filter (where now() >= (h->>'ende')::timestamptz) into n from jsonb_array_elements(g.happy) h;
  v := g.version * 1000 + least(n, 999);
  if v = p_version then return null; end if;
  select coalesce(jsonb_agg(case t.p when 2 then jsonb_build_object('id', h->'id', 'kind', h->'kind', 'from', h->'start', 'left', extract(epoch from (h->>'ende')::timestamptz - now()))
      else jsonb_build_object('id', h->'id', 'plan', true, 'kind', h->'wish', 'von', h->'von', 'bis', h->'bis') end order by t.p desc, t.i), '[]') into hs
    from (select x.h, x.i, deckel.happy_phase(x.h) p from jsonb_array_elements(g.happy) with ordinality x(h, i)) t where t.p = 2 or (t.p = 1 and m.is_admin);
  return jsonb_build_object(
    'version', v, 'name', g.name, 'code', g.code, 'points', g.points, 'extra', g.extra,
    'me', m.id, 'admin', m.is_admin, 'rahmen', g.rahmen, 'rotname', g.rotname, 'admintitel', g.admintitel,
    'happys', hs,
    'happy', nullif(hs->0, 'null'),      -- nur fuer Handys, die noch die alte App offen haben
    'kasten', coalesce((select jsonb_agg(jsonb_build_object('id', k.drink_id, 'player', k.player_id, 'at', k.at) order by k.at desc)
      from deckel.kasten k where k.group_id = g.id and k.at > now() - interval '7 days'), '[]'),
    'players', (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'admin',p.is_admin,
        'points',coalesce(s.pts,0),'drinks',coalesce(s.n,0),
        'kinds',coalesce((select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) n from deckel.drinks
          where player_id = p.id and (p_since is null or created_at >= p_since) group by kind) k), '{}'),
        'pic',(select floor(extract(epoch from a.at) * 1000)::bigint from deckel.avatars a where a.player_id = p.id),
        -- Tage hintereinander mit Getraenk: beste Streak, letzte Streak und ihr letzter Tag. Ob sie noch laeuft, entscheidet die App.
        'streak',(select jsonb_build_object('best', coalesce(max(r.n), 0), 'run', coalesce((array_agg(r.n order by r.last desc))[1], 0), 'last', max(r.last))
          from (select count(*) n, max(t.day) last from (select u.day, u.day - (row_number() over (order by u.day))::int part
            from (select distinct deckel.day_of(created_at) as day from deckel.drinks where player_id = p.id and kind <> 'wasser') u) t group by t.part) r)) order by coalesce(s.pts,0) desc, s.last, p.created_at)
      from deckel.players p left join (
        select player_id, sum(points) pts, count(*) filter (where kind <> 'wasser') n, max(created_at) last
        from deckel.drinks where group_id = g.id and (p_since is null or created_at >= p_since)
        group by player_id) s on s.player_id = p.id
      where p.group_id = g.id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'cheers',(select coalesce(jsonb_agg(c.player_id),'[]') from deckel.cheers c where c.drink_id = d.id),
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id),
        'last',(select coalesce(jsonb_agg(jsonb_build_object('player',c.player_id,'text',c.text) order by c.at),'[]')
          from (select * from deckel.comments where drink_id = d.id order by at desc limit 2) c))
        order by d.created_at desc)
      from (select * from deckel.drinks where group_id = g.id order by created_at desc limit 200) d), '[]'));
end $$;

revoke all on function deckel.happy_mal(jsonb, text, timestamptz) from public;
revoke all on function public.deckel_happy(text, text, boolean, text[]) from public;
revoke all on function public.deckel_happy_stop(text, text) from public;
revoke all on function public.deckel_drink(text, uuid, text, text, text) from public;
revoke all on function public.deckel_drink_spaeter(text, uuid, text, text, text, int) from public;
revoke all on function public.deckel_drink_fix(text, uuid, text, text) from public;
revoke all on function public.deckel_state(text, timestamptz, bigint) from public;
grant execute on function public.deckel_happy(text, text, boolean, text[]) to anon, authenticated;
grant execute on function public.deckel_happy_stop(text, text) to anon, authenticated;
grant execute on function public.deckel_drink(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.deckel_drink_spaeter(text, uuid, text, text, text, int) to anon, authenticated;
grant execute on function public.deckel_drink_fix(text, uuid, text, text) to anon, authenticated;
grant execute on function public.deckel_state(text, timestamptz, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Eigenen Namen nachträglich ändern. Punkte, Fotos und alles andere hängen an der Kennung und bleiben.
-- Tom bleibt Tom: An diesem Namen hängt beim Anmelden das Admin-Recht (deckel_join), deshalb ist er fest und für alle anderen gesperrt.
create or replace function public.deckel_name(p_token text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
        n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  if m.is_admin then raise exception 'name_tom'; end if;
  if char_length(n) not between 1 and 16 then raise exception 'name'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;
  if lower(n) = 'tom' or exists (select 1 from deckel.players where group_id = m.group_id and lower(name) = lower(n) and id <> m.id) then
    raise exception 'name_vergeben';
  end if;
  update deckel.players set name = n where id = m.id and name <> n;
  if found then perform deckel.bump(m.group_id); end if;
  return n;
end $$;
grant execute on function public.deckel_name(text, text) to anon, authenticated;
notify pgrst, 'reload schema';

-- Solo-Spiele mit Bestenliste (zuerst "Barkeeper"): hoechster Score jeder Person je Spiel. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Partie den Score. Ein weiteres Solo-Spiel braucht nur einen Namen in der Liste unten.
create table if not exists deckel.solo (
  player_id uuid not null references deckel.players on delete cascade,
  game text not null,
  best bigint not null check (best between 1 and 9999999999),
  at timestamptz not null default now(),      -- wann der Bestwert gespielt wurde, bei Gleichstand steht der aeltere oben
  primary key (player_id, game)
);
alter table deckel.solo enable row level security;

create or replace function deckel.solo_game(p_game text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if p_game is null or p_game not in ('barkeeper', 'bierturm', 'heimweg', 'zapfen') then raise exception 'spiel'; end if;
  return p_game;
end $$;

create or replace function deckel.solo_list(p_group uuid, p_game text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.player_id, 'best', s.best) order by s.best desc, s.at), '[]'::jsonb)
    from deckel.solo s join deckel.players p on p.id = s.player_id where p.group_id = p_group and s.game = p_game;
$$;

create or replace function public.deckel_solo(p_token text, p_game text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.solo_list(m.group_id, deckel.solo_game(p_game));
end $$;

-- Ein schwaecherer Score aendert nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_solo_score(p_token text, p_game text, p_points bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); g text := deckel.solo_game(p_game);
begin
  if p_points is null or p_points not between 1 and 9999999999 then raise exception 'score'; end if;
  insert into deckel.solo as s (player_id, game, best) values (m.id, g, p_points)
    on conflict (player_id, game) do update set best = excluded.best, at = now() where s.best < excluded.best;
  return deckel.solo_list(m.group_id, g);
end $$;

revoke all on table deckel.solo from public;
revoke all on function deckel.solo_game(text) from public;
revoke all on function deckel.solo_list(uuid, text) from public;
revoke all on function public.deckel_solo(text, text) from public;
revoke all on function public.deckel_solo_score(text, text, bigint) from public;
grant execute on function public.deckel_solo(text, text) to anon, authenticated;
grant execute on function public.deckel_solo_score(text, text, bigint) to anon, authenticated;
notify pgrst, 'reload schema';

-- Spiel "Perfekt gezapft": beste Punktzahl jeder Person. Kann gefahrlos mehrfach laufen und aendert nichts an den anderen Spielen.
-- Gespielt wird allein am eigenen Handy, die App meldet nach jeder Runde die Punkte.
create table if not exists deckel.zapfen (
  player_id uuid primary key references deckel.players on delete cascade,
  best bigint not null check (best between 1 and 99999999),
  at timestamptz not null default now()       -- wann der Bestwert gespielt wurde, bei Gleichstand steht der aeltere oben
);
alter table deckel.zapfen enable row level security;

create or replace function deckel.zapfen_list(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.player_id, 'best', f.best) order by f.best desc, f.at), '[]'::jsonb)
    from deckel.zapfen f join deckel.players p on p.id = f.player_id where p.group_id = p_group;
$$;

create or replace function public.deckel_zapfen(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return deckel.zapfen_list(m.group_id);
end $$;

-- Weniger Punkte aendern nichts, doppeltes Melden auch nicht.
create or replace function public.deckel_zapfen_score(p_token text, p_points bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_points is null or p_points not between 1 and 99999999 then raise exception 'score'; end if;
  insert into deckel.zapfen as f (player_id, best) values (m.id, p_points)
    on conflict (player_id) do update set best = excluded.best, at = now() where f.best < excluded.best;
  return deckel.zapfen_list(m.group_id);
end $$;

revoke all on function deckel.zapfen_list(uuid) from public;
revoke all on function public.deckel_zapfen(text) from public;
revoke all on function public.deckel_zapfen_score(text, bigint) from public;
grant execute on function public.deckel_zapfen(text) to anon, authenticated;
grant execute on function public.deckel_zapfen_score(text, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
-- ===== update-push.sql =====
-- Benachrichtigung aufs Handy, sobald eine Happy Hour startet. Fuer nichts anderes. Kann gefahrlos mehrfach laufen.
-- Braucht update-happy-mehr.sql und die Edge Function happy-push (supabase/functions/happy-push/index.ts).
-- Ablauf: Jede Minute schaut push_los() nach neuen Starts und weckt die Function. Die holt mit push_faellig() Text und Handys und verschickt.
create extension if not exists pg_net with schema extensions;

create table if not exists deckel.push (
  player_id uuid not null references deckel.players on delete cascade,
  endpoint text not null, p256dh text not null, auth text not null,
  created_at timestamptz not null default now(),
  primary key (player_id, endpoint)
);
create table if not exists deckel.push_gemeldet (id text primary key, at timestamptz not null default now());
-- Schluessel fuer den Versand. pub und priv wuerfelt die Function beim ersten Aufruf selbst aus, priv verlaesst die Datenbank nie Richtung App.
create table if not exists deckel.push_schluessel (nur int primary key default 1 check (nur = 1), geheim text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), pub text, priv text);
insert into deckel.push_schluessel default values on conflict do nothing;
alter table deckel.push enable row level security;
alter table deckel.push_gemeldet enable row level security;
alter table deckel.push_schluessel enable row level security;
revoke all on table deckel.push, deckel.push_gemeldet, deckel.push_schluessel from public, anon, authenticated;

-- Gerade gestartet, noch nicht gemeldet, und in der Runde will es jemand wissen
create or replace function deckel.push_neu() returns table (gruppe uuid, id text, kind text, ende timestamptz) language sql stable set search_path = '' as $$
  select g.id, h->>'id', h->>'kind', (h->>'ende')::timestamptz from deckel.groups g, jsonb_array_elements(g.happy) h
  where jsonb_typeof(g.happy) = 'array' and (h->>'start')::timestamptz between now() - interval '10 minutes' and now() and (h->>'ende')::timestamptz > now()
    and not exists (select 1 from deckel.push_gemeldet m where m.id = h->>'id')
    and exists (select 1 from deckel.push s join deckel.players p on p.id = s.player_id where p.group_id = g.id) $$;

create or replace function deckel.push_los() returns void language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from deckel.push_neu()) or exists (select 1 from deckel.push_schluessel where pub is null) then
    perform net.http_post(url := 'https://umpkucddwyastgoxxgku.supabase.co/functions/v1/happy-push', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-deckel', (select geheim from deckel.push_schluessel)), timeout_milliseconds := 20000);
  end if;
  -- Das Protokoll des Minutentakts klein halten
  if extract(minute from now()) = 0 then
    delete from cron.job_run_details d using cron.job j where j.jobid = d.jobid and j.jobname = 'deckel-push' and d.start_time < now() - interval '1 day';
  end if;
end $$;

-- Fuer die Function: hakt neue Starts ab (jeder nur einmal) und liefert je Runde Text und Handys. Zusammen Gestartetes ist eine Nachricht.
create or replace function deckel.push_faellig() returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb;
begin
  delete from deckel.push_gemeldet where at < now() - interval '2 days';
  with n as materialized (select * from deckel.push_neu()),
  a as (insert into deckel.push_gemeldet (id) select n.id from n on conflict do nothing returning id),
  w as (select n.gruppe, n.ende, coalesce((select e->>'name' from deckel.groups g, jsonb_array_elements(g.extra) e where g.id = n.gruppe and e->>'id' = n.kind limit 1),
      case n.kind when 'longdrink' then 'Mische' when 'wasser' then 'Alkoholfrei' else initcap(n.kind) end) as name from n join a using (id)),
  t as (select w.gruppe, count(*) c, array_agg(w.name order by w.name) l, max(w.ende) ende from w group by 1)
  select coalesce(jsonb_agg(jsonb_build_object('titel', 'Happy Hour!',
    'text', case when t.c = 1 then t.l[1] || ' zählt' else array_to_string(t.l[1:t.c::int - 1], ', ') || ' und ' || t.l[t.c::int] || ' zählen' end || ' bis ' || to_char(t.ende at time zone 'Europe/Berlin', 'HH24:MI') || ' Uhr doppelt.',
    'ttl', greatest(60, extract(epoch from t.ende - now())::int),
    'an', (select jsonb_agg(distinct jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth))) from deckel.push s join deckel.players p on p.id = s.player_id where p.group_id = t.gruppe))), '[]')
    into r from t;
  return r;
end $$;

-- Einschalten. Nur Adressen der Nachrichtendienste von Apple, Google, Mozilla und Microsoft, sonst liesse sich die Function auf fremde Server lenken.
create or replace function public.deckel_push(p_token text, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if p_endpoint is null or p_p256dh is null or p_auth is null or length(p_endpoint) > 1000 or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$' or p_auth !~ '^[A-Za-z0-9_-]{20,30}$'
    or p_endpoint !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|notify\.windows\.com)/[!-~]+$' then raise exception 'push'; end if;
  -- Ein Handy gehoert in einer Runde immer nur einer Person
  delete from deckel.push s using deckel.players p where p.id = s.player_id and p.group_id = m.group_id and s.endpoint = p_endpoint and p.id <> m.id;
  insert into deckel.push (player_id, endpoint, p256dh, auth) values (m.id, p_endpoint, p_p256dh, p_auth)
    on conflict (player_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from deckel.push where player_id = m.id and endpoint not in (select endpoint from deckel.push where player_id = m.id order by created_at desc limit 5);
end $$;

create or replace function public.deckel_push_weg(p_token text, p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  delete from deckel.push where player_id = m.id and endpoint = p_endpoint;
end $$;

revoke all on function deckel.push_neu() from public;
revoke all on function deckel.push_los() from public;
revoke all on function deckel.push_faellig() from public;
revoke all on function public.deckel_push(text, text, text, text) from public;
revoke all on function public.deckel_push_weg(text, text) from public;
grant execute on function public.deckel_push(text, text, text, text) to anon, authenticated;
grant execute on function public.deckel_push_weg(text, text) to anon, authenticated;
select cron.schedule('deckel-push', '* * * * *', 'select deckel.push_los()');
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;

-- Aeltere Fotos nachladen, Getraenke der letzten Tage und Rekorde aller Solo-Spiele. Liest nur, aendert keine Daten und keine andere Funktion.
-- Kann gefahrlos mehrfach laufen.

-- Fotowand: Eintraege ab p_before rueckwaerts, im selben Format wie "feed" in deckel_state. Nur so weit zurueck, wie es die Fotos noch gibt (30 Tage).
create or replace function public.deckel_mehr(p_token text, p_before timestamptz, p_limit int default 200) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); n int := least(greatest(coalesce(p_limit, 200), 1), 2000);
begin
  return (with x as (select * from deckel.drinks where group_id = m.group_id and created_at <= p_before and created_at > now() - interval '30 days' order by created_at desc limit n + 1),
    y as (select * from x order by created_at desc limit n)
    select jsonb_build_object('more', (select count(*) from x) > n, 'feed', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'player',d.player_id,'kind',d.kind,
        'label',d.label,'points',d.points,'mal',d.mal,'at',d.created_at,
        'react',(select coalesce(jsonb_object_agg(c.player_id, c.emoji),'{}') from deckel.cheers c where c.drink_id = d.id),
        'comments',(select count(*) from deckel.comments c where c.drink_id = d.id)) order by d.created_at desc) from y d), '[]')));
end $$;

-- Getraenke je Person und Tag (ein Tag geht bis 6 Uhr) fuer die letzten acht Tage
create or replace function public.deckel_tage(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  return coalesce((select jsonb_object_agg(z.player_id, z.t) from (select y.player_id, jsonb_object_agg(y.d, y.n) t from (
      select player_id, deckel.day_of(created_at) d, count(*) n from deckel.drinks
      where group_id = m.group_id and kind <> 'wasser' and created_at > now() - interval '9 days' and deckel.day_of(created_at) > deckel.day_of(now()) - 8 group by 1, 2) y group by y.player_id) z), '{}');
end $$;

-- Bestwert jeder Person je Spiel, der beste zuerst, dazu die Siege beim Dart
create or replace function public.deckel_rekorde(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); f jsonb; z jsonb;
begin
  select jsonb_agg(jsonb_build_object('id', x.player_id, 'best', x.best) order by x.best desc, x.at) into f
    from deckel.flipper x join deckel.players p on p.id = x.player_id where p.group_id = m.group_id;
  z := deckel.zapfen_list(m.group_id);
  return jsonb_build_object('flipper', coalesce(f, '[]'), 'zapf', z, 'bierturm', deckel.bierturm_list(m.group_id),
    'barkeeper', deckel.solo_list(m.group_id, 'barkeeper'), 'heimweg', deckel.solo_list(m.group_id, 'heimweg'),
    'dart', coalesce((select jsonb_agg(jsonb_build_object('id', w.winner, 'best', w.n) order by w.n desc) from (
      select winner, count(*) n from deckel.dart_result where group_id = m.group_id and winner is not null group by winner) w), '[]'));
end $$;

revoke all on function public.deckel_mehr(text, timestamptz, int) from public;
revoke all on function public.deckel_tage(text) from public;
revoke all on function public.deckel_rekorde(text) from public;
grant execute on function public.deckel_mehr(text, timestamptz, int) to anon, authenticated;
grant execute on function public.deckel_tage(text) to anon, authenticated;
grant execute on function public.deckel_rekorde(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
