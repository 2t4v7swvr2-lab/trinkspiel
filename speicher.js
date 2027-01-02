'use strict';
// Prüft beim Start alles, was die App auf diesem Handy gespeichert hat, bevor ein anderer Teil es liest.
// Ist etwas kaputt (abgebrochenes Schreiben, alte Version, von Hand geändert), fliegt nur dieser Teil raus und die App beginnt dort von vorn.
// Aus Listen fliegen nur die kaputten Einträge, damit noch nicht gemeldete Ergebnisse erhalten bleiben. Zugänge werden zuerst gerettet.
{
  const S = localStorage, text = x => typeof x === 'string', zahl = Number.isFinite, ganz = (x, von, bis) => Number.isInteger(x) && x >= von && x <= bis;
  const ding = x => !!x && typeof x === 'object' && !Array.isArray(x), liste = (x, f) => Array.isArray(x) && x.every(f), namen = (x, n = 1) => liste(x, text) && x.length >= n;
  const nur = f => x => Array.isArray(x) ? x.filter(f) : undefined, wenn = f => x => f(x) ? x : undefined;
  const jede = f => x => ding(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => f(v))) : undefined;      // { Spieler: Wert }
  const kennung = x => text(x) || zahl(x), zugang = x => ding(x) && text(x.token) && !!x.token;
  const dartleute = x => liste(x, p => ding(p) && zahl(p.rest) && zahl(p.pfeile) && zahl(p.punkte) && zahl(p.hoch) && (text(p.id) || ganz(p.bot, 0, 2)));
  // Schlüssel -> gibt den geprüften Wert zurück, undefined heißt: unbrauchbar
  const REGELN = {
    deckel: nur(zugang), deckelAlt: nur(text),
    'deckel-stand': wenn(x => ding(x) && text(x.t) && ding(x.d) && text(x.d.me) && ding(x.d.points) && text(x.d.name) && zahl(x.d.version) && liste(x.d.players, p => ding(p) && text(p.id) && text(p.name) && zahl(p.points)) && x.d.players.some(p => p.id === x.d.me)
      && liste(x.d.feed, f => ding(f) && text(f.id) && text(f.player) && text(f.kind) && ding(f.react) && zahl(Date.parse(f.at)))),
    'deckel-spiel': wenn(x => ding(x) && ['reveal', 'talk', 'vote', 'tally', 'end'].includes(x.phase) && namen(x.names, 3) && liste(x.liars, i => ganz(i, 0, x.names.length - 1)) && x.liars.length > 0 && text(x.word) && text(x.hint)
      && ganz(x.first, 0, x.names.length - 1) && ganz(x.i, 0, x.names.length - (['reveal', 'vote'].includes(x.phase) ? 1 : 0)) && ganz(x.round, 1, 99) && liste(x.votes, v => liste(v, i => ganz(i, 0, x.names.length - 1))) && (x.phase !== 'end' || x.votes.length === x.names.length) && Array.isArray(x.pick)),
    'deckel-karten': wenn(x => ding(x) && namen(x.names, 2) && liste(x.deck, c => ding(c) && text(c.t) && text(c.k) && (c.k !== 'lager' || namen(c.o, 2))) && x.deck.length > 0 && ganz(x.pos, 0, x.deck.length) && ding(x.turns) && ding(x.hits) && namen(x.who, 2)),
    'deckel-pferde': wenn(x => ding(x) && namen(x.names, 2) && liste(x.bets, b => Array.isArray(b) && ganz(b[0], 0, 3) && ganz(b[1], 1, 5)) && (x.phase === 'wetten' ? x.bets.length < x.names.length
      : x.phase === 'rennen' && x.bets.length === x.names.length && zahl(x.t0) && liste(x.track, c => ganz(c, 0, 51)) && x.track.length === 6 && liste(x.deck, c => ganz(c, 0, 51)) && x.deck.length === 42)),
    'deckel-wuerfel': wenn(x => ding(x) && zahl(x.id) && namen(x.names, 2) && liste(x.n, zahl) && x.n.length === x.names.length && Array.isArray(x.full) && x.full.length === 6 && (x.stage === 'wurf' ? true : ['leer', 'voll'].includes(x.stage) && ganz(x.roll, 1, 6)) && ganz(x.turn, 0, x.names.length - 1) && zahl(x.step) && zahl(x.again)),
    'deckel-karten-alt': jede(v => liste(v, text)), 'deckel-woerter': nur(text), 'deckel-zuletzt': nur(text), 'deckel-news': nur(text), 'deckel-feedback': nur(kennung),
    'deckel-kasten': nur(kennung), 'deckel-kasten-weg': nur(kennung), 'deckel-knall': wenn(zahl),
    'deckel-melden': nur(x => ding(x) && text(x.code) && text(x.p_id) && text(x.p_game) && liste(x.p_rows, r => ding(r) && text(r.name))),
    'deckel-dart-melden': nur(x => ding(x) && text(x.me) && text(x.p_id)),
    'deckel-bierturm': jede(v => Array.isArray(v) && zahl(v[0]) && zahl(v[1])),
    'deckel-casino': wenn(x => ding(x) && text(x.t) && zahl(x.um) && ding(x.d) && zahl(x.d.v) && ding(x.d.leute) && Object.values(x.d.leute).every(ding) && Array.isArray(x.d.kasten) && ding(x.d.tische) && Object.values(x.d.tische).every(t => ding(t) && Array.isArray(t.da))),
  };
  for (const g of ['flipper', 'zapf', 'barkeeper', 'heimweg']) REGELN['deckel-' + g] = jede(zahl);
  for (const g of ['flipper', 'zapf', 'barkeeper', 'heimweg', 'bierturm']) REGELN[`deckel-${g}-liste`] = jede(v => liste(v, x => ding(x) && text(x.id) && zahl(x.best)));
  const ANFANG = [
    ['deckel-leute-', wenn(x => ding(x) && namen(x.picked, 0) && namen(x.guests, 0))],
    ['deckel-dart-stand-', wenn(x => ding(x) && dartleute(x.leute) && x.leute.length > 0 && ganz(x.dran, 0, x.leute.length - 1) && ganz(x.start, 0, x.leute.length - 1) && zahl(x.vor) && liste(x.wurf, w => ding(w) && zahl(w.p) && text(w.kurz)))],
    ['deckel-dart-zaehler-', wenn(x => ding(x) && namen(x.leute) && zahl(x.start) && zahl(x.legs) && liste(x.ein, e => ding(e) && (e.aus || zahl(e.s) || zahl(e.n) && zahl(e.m))))],
    ['deckel-dart-rekord-2-', jede(zahl)],
    ['deckel-dart-wahl-', x => ding(x) && ['ueben', 'duell', 'bot', 'zaehler'].includes(x.art) && ganz(x.stufe, 0, 2) && namen(x.zl, 0) && namen(x.namen, 0) && zahl(x.start) && zahl(x.legs) ? x : undefined],
  ];
  const regel = k => REGELN[k] || ANFANG.find(([a]) => k.startsWith(a))?.[1];
  try {
    for (const k of Object.keys(S)) {
      const pruef = regel(k); if (!pruef) continue; const roh = S[k]; let x, neu;
      try { x = JSON.parse(roh); } catch { x = undefined; }
      if (x === null) continue;                                    // „nichts gespeichert“ ist in Ordnung
      try { neu = x === undefined ? undefined : pruef(x); } catch {}
      if (neu === undefined && k === 'deckel') neu = [...roh.matchAll(/"token"\s*:\s*"([^"]+)"/g)].map(m => ({ token: m[1] }));      // Zugang aus dem Rest retten
      if (neu === undefined || k === 'deckel' && !neu.length) S.removeItem(k); else if (JSON.stringify(neu) !== JSON.stringify(x)) S[k] = JSON.stringify(neu);
    }
  } catch {}                                                       // Speicher gesperrt (privates Surfen): Die App läuft dann ohne
}
