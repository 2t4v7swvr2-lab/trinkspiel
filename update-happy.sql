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
