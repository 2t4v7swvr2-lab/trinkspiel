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
