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
