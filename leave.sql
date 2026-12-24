create or replace function public.deckel_leave(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare m deckel.players := deckel.me(p_token);
begin
  perform 1 from deckel.groups where id = m.group_id for update;
  delete from deckel.players where id = m.id;
  if not exists (select 1 from deckel.players where group_id = m.group_id) then
    delete from deckel.groups where id = m.group_id;
    return;
  end if;
  -- Die Leitung geht an die Person, die am laengsten dabei ist.
  if not exists (select 1 from deckel.players where group_id = m.group_id and is_admin) then
    update deckel.players set is_admin = true
      where id = (select id from deckel.players where group_id = m.group_id order by created_at, id limit 1);
  end if;
  perform deckel.bump(m.group_id);
end $$;
revoke all on function public.deckel_leave(text) from public;
grant execute on function public.deckel_leave(text) to anon, authenticated;
notify pgrst, 'reload schema';
