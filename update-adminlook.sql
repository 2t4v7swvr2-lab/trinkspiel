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
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
