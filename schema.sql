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
