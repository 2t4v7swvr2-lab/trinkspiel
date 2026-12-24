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
