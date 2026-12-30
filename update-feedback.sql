-- Anonymes Feedback: Jeder in der Runde kann schreiben, lesen und loeschen kann nur Tom.
-- Wer etwas geschrieben hat, wird nirgends gespeichert, auch keine Uhrzeit, nur der Tag. Deshalb steht hier absichtlich kein player_id.
-- Kann gefahrlos mehrfach laufen und aendert keine anderen Daten.
create table if not exists deckel.feedback (
  id uuid primary key,                       -- vom Handy ausgewuerfelt, damit bei schlechtem Netz nichts doppelt ankommt
  group_id uuid not null references deckel.groups on delete cascade,
  tag date not null,
  text text not null check (char_length(text) between 1 and 500)
);
create index if not exists feedback_group on deckel.feedback (group_id, tag);
alter table deckel.feedback enable row level security;

-- Die Bremse zaehlt fuer die ganze Runde (40 am Tag), denn je Person ginge sie nur mit Namen.
create or replace function public.deckel_feedback(p_token text, p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token); t text := btrim(coalesce(p_text,''), E' \n\r\t'); h date := (now() at time zone 'Europe/Berlin')::date;
begin
  if p_id is null or char_length(t) not between 1 and 500 then raise exception 'feedback'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;
  if exists (select 1 from deckel.feedback where id = p_id) then return; end if;
  if (select count(*) from deckel.feedback where group_id = m.group_id and tag = h) >= 40 then raise exception 'feedback_voll'; end if;
  insert into deckel.feedback (id, group_id, tag, text) values (p_id, m.group_id, h, t);
end $$;

-- Innerhalb eines Tages nach der zufaelligen Kennung sortiert: Die Reihenfolge verraet nichts.
create or replace function public.deckel_feedback_liste(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'tag', f.tag, 'text', f.text) order by f.tag desc, f.id) from deckel.feedback f where f.group_id = m.group_id), '[]');
end $$;

create or replace function public.deckel_feedback_weg(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  if not m.is_admin then raise exception 'recht'; end if;
  delete from deckel.feedback where id = p_id and group_id = m.group_id;
end $$;

revoke all on table deckel.feedback from public, anon, authenticated;
revoke all on function public.deckel_feedback(text, uuid, text) from public;
revoke all on function public.deckel_feedback_liste(text) from public;
revoke all on function public.deckel_feedback_weg(text, uuid) from public;
grant execute on function public.deckel_feedback(text, uuid, text) to anon, authenticated;
grant execute on function public.deckel_feedback_liste(text) to anon, authenticated;
grant execute on function public.deckel_feedback_weg(text, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
