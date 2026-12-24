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
