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
