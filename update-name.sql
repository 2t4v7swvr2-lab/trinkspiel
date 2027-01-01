-- Eigenen Namen nachträglich ändern. Punkte, Fotos und alles andere hängen an der Kennung und bleiben.
-- Tom bleibt Tom: An diesem Namen hängt beim Anmelden das Admin-Recht (deckel_join), deshalb ist er fest und für alle anderen gesperrt.
create or replace function public.deckel_name(p_token text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
        n text := btrim(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g'));
begin
  if m.is_admin then raise exception 'name_tom'; end if;
  if char_length(n) not between 1 and 16 then raise exception 'name'; end if;
  perform 1 from deckel.groups where id = m.group_id for update;
  if lower(n) = 'tom' or exists (select 1 from deckel.players where group_id = m.group_id and lower(name) = lower(n) and id <> m.id) then
    raise exception 'name_vergeben';
  end if;
  update deckel.players set name = n where id = m.id and name <> n;
  if found then perform deckel.bump(m.group_id); end if;
  return n;
end $$;
grant execute on function public.deckel_name(text, text) to anon, authenticated;
notify pgrst, 'reload schema';
