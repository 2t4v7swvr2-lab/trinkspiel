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

-- Punkte eines einzelnen Eintrags aendern. Er behaelt sie, auch wenn sich die Sorte spaeter aendert.
create or replace function public.deckel_entry(p_token text, p_drink uuid, p_points int) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  if p_points is null or p_points not between 0 and 99 then raise exception 'punkte'; end if;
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
  owes int not null default 0,                -- so oft darf man noch verteilen
  drunk int not null default 0,
  primary key (group_id, player_id)
);
create index if not exists bus_players_player on deckel.bus_players (player_id);
alter table deckel.bus enable row level security;
alter table deckel.bus_players enable row level security;

create or replace function deckel.bus_deck(p_n int) returns int[] language sql volatile set search_path = '' as
$$ select array_agg(c order by random()) from generate_series(0, 32 * p_n - 1) c $$;

-- Reihe der Pyramide (1 unten bis 5 oben) fuer die n-te Karte, so viele Schlucke zaehlt sie
create or replace function deckel.bus_row(p_n int) returns int language sql immutable set search_path = '' as
$$ select case when p_n <= 5 then 1 when p_n <= 9 then 2 when p_n <= 12 then 3 when p_n <= 14 then 4 else 5 end $$;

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
  b deckel.bus; me deckel.bus_players; playing boolean; idle boolean; lead uuid; n int; c int; r int; s int; good boolean; a int; z int; t uuid;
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
    if n = 0 or (b.phase in ('raten','pyramide') and n < 2) then update deckel.bus set phase = 'aus' where group_id = g;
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
    update deckel.bus set phase = 'raten', round = 1, step = step + 1, deck = deckel.bus_deck(case when n > 4 then 2 else 1 end) where group_id = g;

  elsif p_do = 'guess' and b.phase = 'raten' then
    if me.ok is not null then return deckel.bus_view(g, m.id); end if;
    if p_arg is null or not p_arg = any (case b.round when 1 then array['rot','schwarz'] when 2 then array['hoch','tief']
      when 3 then array['innen','aussen'] else array['0','1','2','3'] end) then raise exception 'bus_zug'; end if;
    c := b.deck[cardinality(b.deck)]; r := c % 8; s := c / 8 % 4;
    a := least(me.hand[1] % 8, me.hand[2] % 8); z := greatest(me.hand[1] % 8, me.hand[2] % 8);
    -- Gleicher Wert zaehlt immer als falsch
    good := case p_arg when 'rot' then s >= 2 when 'schwarz' then s < 2 when 'hoch' then r > me.hand[1] % 8 when 'tief' then r < me.hand[1] % 8
      when 'innen' then r > a and r < z when 'aussen' then r < a or r > z else s = p_arg::int end;
    update deckel.bus set deck = trim_array(deck, 1) where group_id = g;
    update deckel.bus_players set hand = hand || c, ok = good, owes = good::int where group_id = g and player_id = m.id;
    if not good then perform deckel.bus_drink(g, m.id, null, 1); end if;

  elsif p_do = 'give' and b.phase in ('raten','pyramide') then
    if me.owes < 1 then return deckel.bus_view(g, m.id); end if;
    begin t := p_arg::uuid; exception when others then raise exception 'bus_zug'; end;
    if t is null or t = m.id or not exists (select 1 from deckel.bus_players where group_id = g and player_id = t and not gone) then raise exception 'bus_zug'; end if;
    if b.phase = 'pyramide' then                                  -- eine passende Karte ablegen
      select i into n from generate_subscripts(me.hand, 1) i where me.hand[i] % 8 = b.pyr[b.shown] % 8 limit 1;
      update deckel.bus_players set hand = hand[1:n-1] || hand[n+1:] where group_id = g and player_id = m.id;
    end if;
    update deckel.bus_players set owes = owes - 1 where group_id = g and player_id = m.id;
    perform deckel.bus_drink(g, t, m.id, case when b.phase = 'raten' then 1 else deckel.bus_row(b.shown) end);

  elsif p_do = 'drive' and b.phase = 'bus' then
    if b.crash then return deckel.bus_view(g, m.id); end if;
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    if p_arg is null or p_arg not in ('hoch','tief') then raise exception 'bus_zug'; end if;
    a := b.line[b.pos] % 8; r := b.line[b.pos + 1] % 8;
    good := case p_arg when 'hoch' then r > a else r < a end;
    if good then
      update deckel.bus set pos = pos + 1, step = step + 1, phase = case when b.pos = 4 then 'ende' else 'bus' end where group_id = g;
    else
      update deckel.bus set pos = pos + 1, step = step + 1, crash = true, fails = fails + 1 where group_id = g;
      perform deckel.bus_drink(g, b.driver, null, b.pos);
    end if;

  elsif p_do = 'next' and b.phase in ('raten','pyramide') then
    if not idle and (m.id <> lead or exists (select 1 from deckel.bus_players where group_id = g and not gone
      and (owes > 0 or (b.phase = 'raten' and ok is null)))) then raise exception 'bus_warten'; end if;
    -- Wer gerade weg ist, bekommt seine Karte oder legt passende ab, ohne Schlucke
    if b.phase = 'raten' then
      for t in select player_id from deckel.bus_players where group_id = g and not gone and ok is null order by seat loop
        update deckel.bus_players set hand = hand || (select deck[cardinality(deck)] from deckel.bus where group_id = g) where group_id = g and player_id = t;
        update deckel.bus set deck = trim_array(deck, 1) where group_id = g;
      end loop;
    else
      update deckel.bus_players set hand = array(select x from unnest(hand) with ordinality u(x, i) where x % 8 <> b.pyr[b.shown] % 8 order by i)
        where group_id = g and not gone and owes > 0;
    end if;
    update deckel.bus_players set ok = null, owes = 0 where group_id = g;
    if b.phase = 'raten' and b.round < 4 then update deckel.bus set round = round + 1, step = step + 1 where group_id = g;
    elsif b.shown < 15 then
      if b.phase = 'raten' then update deckel.bus set phase = 'pyramide', pyr = deck[1:15], deck = '{}' where group_id = g; end if;
      update deckel.bus set shown = shown + 1, step = step + 1 where group_id = g returning * into b;
      update deckel.bus_players p set owes = (select count(*) from unnest(p.hand) x where x % 8 = b.pyr[b.shown] % 8) where group_id = g and not gone;
    else
      -- Die meisten Karten uebrig, bei Gleichstand entscheidet das Los
      select player_id into t from deckel.bus_players where group_id = g and not gone order by cardinality(hand) desc, random() limit 1;
      update deckel.bus set phase = 'bus', driver = t, line = (deckel.bus_deck(1))[1:5], pos = 1, step = step + 1 where group_id = g;
    end if;

  elsif p_do = 'next' and b.phase = 'bus' and b.crash then
    if m.id is distinct from b.driver and not idle then raise exception 'bus_warten'; end if;
    update deckel.bus set line = (deckel.bus_deck(1))[1:5], pos = 1, crash = false, step = step + 1 where group_id = g;
  else raise exception 'bus_zug';
  end if;
  update deckel.bus set v = v + 1, changed_at = now() where group_id = g;
  return deckel.bus_view(g, m.id);
end $$;

revoke all on function public.deckel_bus(text, bigint) from public;
revoke all on function public.deckel_bus_do(text, text, text, int) from public;
grant execute on function public.deckel_bus(text, bigint) to anon, authenticated;
grant execute on function public.deckel_bus_do(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
