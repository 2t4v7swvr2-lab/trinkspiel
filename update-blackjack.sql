-- Blackjack: Bei Gleichstand kommt der Einsatz zurück, zwei gleichwertige Startkarten kann man splitten.
-- Einmal im SQL-Editor ausführen, darf man auch mehrmals.
alter table deckel.casino_sitz add column if not exists karten2 int[] not null default '{}';   -- zweiter Stapel nach dem Splitten
alter table deckel.casino_sitz add column if not exists hand int not null default 0;           -- 0 nicht gesplittet, 1 oder 2: dieser Stapel ist dran. einsatz gilt dann für beide zusammen

create or replace function deckel.casino_black_ende(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; b int[]; p int[]; s deckel.casino_sitz; a int[]; k int[]; n bigint; x bigint; zurueck bigint; summe bigint; je jsonb; e jsonb := '{}'; einzeln jsonb := '{}';
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel; b := t.mitte; p := deckel.casino_bj(b);
  -- Die Bank zieht nur, wenn noch jemand gegen sie steht
  if exists (select 1 from deckel.casino_sitz q where q.group_id = g and q.spiel = p_spiel and not q.wartet and not q.raus and q.einsatz > 0 and (
      (q.hand = 0 and (deckel.casino_bj(q.karten))[1] <= 21 and not (cardinality(q.karten) = 2 and (deckel.casino_bj(q.karten))[1] = 21))
      or (q.hand > 0 and least((deckel.casino_bj(q.karten))[1], (deckel.casino_bj(q.karten2))[1]) <= 21))) then
    while p[1] < 17 or (p[1] = 17 and p[2] = 1) loop b := b || t.deck[1]; t.deck := t.deck[2:]; p := deckel.casino_bj(b); end loop;
  end if;
  for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and einsatz > 0 order by platz loop
    n := case when s.hand > 0 then s.einsatz / 2 else s.einsatz end; zurueck := 0; summe := 0; je := '[]';
    for i in 1..case when s.hand > 0 then 2 else 1 end loop
      k := case when i = 2 then s.karten2 else s.karten end; a := deckel.casino_bj(k);
      x := case when s.raus or a[1] > 21 then -n
        when s.hand = 0 and cardinality(k) = 2 and a[1] = 21 then case when cardinality(b) = 2 and p[1] = 21 then 0 else greatest(1, n * 6 / 5) end
        when cardinality(b) = 2 and p[1] = 21 then -n
        when p[1] > 21 or a[1] > p[1] then n when a[1] = p[1] then 0 else -n end;
      if x >= 0 then zurueck := zurueck + n + x; end if;
      summe := summe + x; je := je || to_jsonb(x);
    end loop;
    if zurueck > 0 then perform deckel.casino_gib(s.player_id, zurueck); end if;
    e := e || jsonb_build_object(s.player_id, summe);
    if s.hand > 0 then einzeln := einzeln || jsonb_build_object(s.player_id, je); end if;
  end loop;
  update deckel.casino_sitz set einsatz = 0, bereit = false, hand = 0, karten2 = '{}' where group_id = g and spiel = p_spiel;
  update deckel.casino_tisch set mitte = b, phase = 'pause', frist = case when p_spiel = 'black' then now() + interval '30 seconds' end where group_id = g and spiel = p_spiel;
  perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'ende', 'b', b, 'g', e, 'je', einzeln));
end $$;

create or replace function deckel.casino_black_tat(g uuid, p_spiel text, p_was text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz; k int[]; e jsonb; fertig boolean;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and platz = t.zug;
  k := case when s.hand = 2 then s.karten2 else s.karten end; e := jsonb_build_object('t', 'tat', 'id', s.player_id, 'was', p_was);
  if p_was in ('doppelt', 'teilen') then
    -- Verdoppeln nur mit 10 oder 11, Splitten nur mit zwei gleichwertigen Karten. Nach dem Splitten geht beides nicht mehr, beide Stapel haben immer denselben Einsatz.
    if s.hand > 0 or cardinality(k) <> 2 or (select chips from deckel.casino_konto where player_id = s.player_id) < s.einsatz
      or (p_was = 'doppelt' and (deckel.casino_bj(k))[1] not in (10, 11))
      or (p_was = 'teilen' and (deckel.casino_bj(k[1:1]))[1] <> (deckel.casino_bj(k[2:2]))[1]) then raise exception 'bus_zug'; end if;
    perform deckel.casino_gib(s.player_id, -s.einsatz); update deckel.casino_sitz set einsatz = einsatz * 2 where group_id = g and spiel = p_spiel and player_id = s.player_id;
  elsif p_was not in ('karte', 'stehen') then raise exception 'bus_zug'; end if;
  if p_was = 'teilen' then
    e := e || jsonb_build_object('c', t.deck[1:2]); s.karten := array[k[1], t.deck[1]]; s.karten2 := array[k[2], t.deck[2]]; s.hand := 1; t.deck := t.deck[3:]; k := s.karten;
  elsif p_was <> 'stehen' then
    e := e || jsonb_build_object('c', t.deck[1]); k := k || t.deck[1]; t.deck := t.deck[2:];
    if s.hand = 2 then s.karten2 := k; else s.karten := k; end if;
  end if;
  fertig := p_was in ('stehen', 'doppelt') or (deckel.casino_bj(k))[1] >= 21;
  if fertig and s.hand = 1 then s.hand := 2; fertig := (deckel.casino_bj(s.karten2))[1] >= 21; end if;
  update deckel.casino_sitz set karten = s.karten, karten2 = s.karten2, hand = s.hand where group_id = g and spiel = p_spiel and player_id = s.player_id;
  update deckel.casino_tisch set deck = t.deck, frist = case when p_spiel = 'black' then now() + interval '35 seconds' end where group_id = g and spiel = p_spiel;
  perform deckel.casino_log(g, p_spiel, e);
  if fertig then perform deckel.casino_black_weiter(g, p_spiel); end if;
end $$;
create or replace function deckel.casino_zeit(g uuid, p_spiel text) returns void language plpgsql set search_path = '' as $$
declare t deckel.casino_tisch; s deckel.casino_sitz;
begin
  select * into t from deckel.casino_tisch where group_id = g and spiel = p_spiel;
  if t.phase = 'spiel' then
    select * into s from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and platz = t.zug;
    if not found then perform deckel.casino_abbruch(g, p_spiel); return; end if;              -- wurde aus der Runde geloescht
    if s.faul >= 1 then perform deckel.casino_weg(g, p_spiel, s.player_id); return; end if;
    update deckel.casino_sitz set faul = faul + 1 where group_id = g and spiel = p_spiel and player_id = s.player_id;
    if p_spiel = 'poker' then perform deckel.casino_poker_tat(g, case when s.einsatz >= t.hoch then 'mit' else 'pass' end, 0); else
      perform deckel.casino_black_tat(g, p_spiel, 'stehen');
      -- Nach dem Splitten bleiben beide Stapel stehen, sonst waere der zweite schon das zweite Versaeumnis
      if exists (select 1 from deckel.casino_tisch where group_id = g and spiel = p_spiel and phase = 'spiel' and zug = t.zug) then perform deckel.casino_black_tat(g, p_spiel, 'stehen'); end if;
    end if;
  elsif t.phase = 'setzen' then
    for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not geht and einsatz = 0 and not raus loop
      if s.faul >= 1 then delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = s.player_id; perform deckel.casino_log(g, p_spiel, jsonb_build_object('t', 'raus', 'id', s.player_id));
      else update deckel.casino_sitz set faul = faul + 1, raus = true where group_id = g and spiel = p_spiel and player_id = s.player_id; end if;
    end loop;
    if exists (select 1 from deckel.casino_sitz where group_id = g and spiel = p_spiel and einsatz > 0) then perform deckel.casino_ab(g, p_spiel); else perform deckel.casino_runde(g, p_spiel); end if;
  elsif t.phase = 'pause' then
    for s in select * from deckel.casino_sitz where group_id = g and spiel = p_spiel and not wartet and not geht and not bereit loop
      if s.faul >= 1 then perform deckel.casino_gib(s.player_id, s.stack); delete from deckel.casino_sitz where group_id = g and spiel = p_spiel and player_id = s.player_id;
      else update deckel.casino_sitz set faul = faul + 1 where group_id = g and spiel = p_spiel and player_id = s.player_id; end if;
    end loop;
    perform deckel.casino_runde(g, p_spiel);
  end if;
end $$;

notify pgrst, 'reload schema';
select 'Fertig' as ergebnis;
