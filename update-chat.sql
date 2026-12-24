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
