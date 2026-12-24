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
