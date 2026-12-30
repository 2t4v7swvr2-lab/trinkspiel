'use strict';
// Dart 501 und Dartzähler. Regeln, Wurf und Anzeige. Nach außen nur DART.offen/weg/zurueck und stand/los/eilig fürs Spiel an zwei Handys, zum Testen DART.kern.
// Maße in mm, Mitte der Scheibe = (0,0), y zeigt nach unten.
const DART = (() => {
  // ---------- Regeln ----------
  const ZAHLEN = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const R = { bull: 7.5, halb: 17, t0: 97, t1: 107, d0: 160, d1: 170, brett: 226, rahmen: 259 };
  const feld = (n, m) => ({ n, m, p: n * m, kurz: n === 25 ? (m === 2 ? 'Bull' : '25') : n ? ['', '', 'D', 'T'][m] + n : '0' });
  const NULL = feld(0, 0);
  const treffer = (x, y) => {
    const r = Math.hypot(x, y); if (r <= R.bull) return feld(25, 2); if (r <= R.halb) return feld(25, 1); if (r > R.d1) return NULL;
    const i = Math.floor(((Math.atan2(x, -y) * 180 / Math.PI + 369) % 360) / 18);
    return feld(ZAHLEN[i], r >= R.d0 ? 2 : r >= R.t0 && r <= R.t1 ? 3 : 1);
  };
  const mitte = f => {                                            // Punkt, auf den man für ein Feld zielt
    if (f.n === 25) return f.m === 2 ? [0, 0] : [0, 12.3];
    const a = ZAHLEN.indexOf(f.n) * Math.PI / 10, r = f.m === 3 ? 102 : f.m === 2 ? 165 : 133; return [Math.sin(a) * r, -Math.cos(a) * r];
  };
  const ALLE = []; for (let n = 1; n <= 20; n++) for (const m of [1, 2, 3]) ALLE.push(feld(n, m)); ALLE.push(feld(25, 1), feld(25, 2));
  const LIEB = [20, 16, 8, 12, 18, 10, 4, 14, 6, 2, 25, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1];
  const muehe = f => f.m === 1 ? (f.n === 25 ? 1.5 : (20 - f.n) * .03) : f.m === 3 ? 1 + (20 - f.n) * .15 : f.n === 25 ? 2.5 : 3;
  const wege = new Map();
  // Kürzester guter Weg auf null mit höchstens n Pfeilen, sonst null
  const weg = (rest, da, n) => {
    if (rest < 1 || rest > n * 60) return null; const k = `${rest} ${da} ${n}`; if (wege.has(k)) return wege.get(k);
    let best = null, wert = 1e9;
    const suche = (r, tief, bis, kost) => {
      if (tief === 1) { for (const f of ALLE) if (f.p === r && (!da || f.m === 2)) { const w = kost + (da ? LIEB.indexOf(f.n) * .25 : muehe(f)); if (w < wert) { wert = w; best = [...bis, f]; } } return; }
      for (const f of ALLE) if (f.p < r && r - f.p <= (tief - 1) * 60) suche(r - f.p, tief - 1, [...bis, f], kost + muehe(f));
    };
    for (let l = 1; l <= n && !best; l++) suche(rest, l, [], 0);
    wege.set(k, best); return best;
  };
  // Was ein Pfeil bewirkt: neuer Rest, fertig oder überworfen
  const werte = (rest, f, da) => { const r = rest - f.p; return r === 0 && (!da || f.m === 2) ? { rest: 0, sieg: true } : r < (da ? 2 : 1) ? { rest, aus: true } : { rest: r }; };
  // Worauf der Bot zielt
  const ziel = (rest, da, n) => {
    const w = weg(rest, da, n); if (w) return w[0]; if (rest > 120) return feld(20, 3);
    for (const d of [40, 32, 36, 24, 16, 20, 8, 12, 4, 2]) for (const m of [1, 3]) { const f = ALLE.find(f => f.m === m && f.n < 25 && f.p === rest - d); if (f) return f; }
    return rest - 60 >= 2 ? feld(20, 3) : feld(rest > 21 ? 20 : 1, 1);
  };
  const zufall = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  const STUFEN = [['Anfänger', 34, 'trifft oft daneben'], ['Stammgast', 19, 'spielt ordentlich mit'], ['Profi', 10.5, 'macht wenig Fehler']];
  const botwurf = (rest, da, n, s) => { const [x, y] = mitte(ziel(rest, da, n)), g = STUFEN[s][1]; return [x + zufall() * g, y + zufall() * g]; };


  // ---------- Zähler: Der Stand entsteht immer neu aus allen Eingaben, deshalb geht "Zurück" beliebig weit ----------
  // Eingaben: {n, m} ein Pfeil, {s, z} eine ganze Aufnahme mit z Pfeilen, {aus: 1} überworfen
  const SUMMEN = (() => { const e = [0, ...new Set(ALLE.map(f => f.p))], a = new Set(); for (const x of e) for (const y of e) for (const z of e) a.add(x + y + z); return a; })();
  const zaehle = Z => {
    const n = Z.leute.length, je = v => Array(n).fill(v), t = { rest: je(Z.start), legs: je(0), punkte: je(0), pfeile: je(0), hoch: je(0), zuletzt: je(null), dran: 0, leg: 1, beginn: 0, wurf: [], vor: Z.start, sieger: null, ruf: null };
    const weiter = () => { t.dran = (t.dran + 1) % n; t.wurf = []; t.vor = t.rest[t.dran]; };
    for (const e of Z.ein) {
      const i = t.dran; t.ruf = null; let sieg = false, voll = false;
      if (e.aus || (e.s == null && werte(t.rest[i], feld(e.n, e.m), Z.da).aus) || (e.s != null && e.s !== t.rest[i] && t.rest[i] - e.s < (Z.da ? 2 : 1))) {
        const w = t.wurf.reduce((a, f) => a + f.p, 0); t.punkte[i] -= w; t.pfeile[i] += e.s != null || !t.wurf.length && e.aus ? 3 : e.aus ? 0 : 1; t.rest[i] = t.vor; t.zuletzt[i] = 0; t.ruf = ['Überworfen', `Zurück auf ${t.vor}`, 'aus']; weiter(); continue;
      }
      if (e.s != null) { t.rest[i] -= e.s; t.punkte[i] += e.s; t.pfeile[i] += e.z; t.hoch[i] = Math.max(t.hoch[i], e.s); t.zuletzt[i] = e.s; sieg = !t.rest[i]; voll = true; }
      else { const f = feld(e.n, e.m); t.wurf.push(f); t.rest[i] -= f.p; t.punkte[i] += f.p; t.pfeile[i]++; const w = t.wurf.reduce((a, f) => a + f.p, 0); t.hoch[i] = Math.max(t.hoch[i], w); sieg = !t.rest[i]; voll = t.wurf.length === 3; if (voll || sieg) t.zuletzt[i] = w; }
      if (sieg) { t.legs[i]++; if (t.legs[i] >= Z.legs) { t.sieger = i; break; } t.leg++; t.beginn = (t.beginn + 1) % n; t.rest = je(Z.start); t.zuletzt = je(null); t.dran = t.beginn; t.wurf = []; t.vor = Z.start; t.ruf = ['Spiel geht an', i, 'leg']; }
      else if (voll) { const w = t.zuletzt[i]; if (n > 1 || w >= 100) t.ruf = [w === 180 ? '180!' : String(w), '', w === 180 ? 'voll' : w >= 100 ? 'gut' : 'kurz']; weiter(); }
    }
    return t;
  };

  // ---------- Zustand ----------
  let O = null, el = null, G = null, ZL = null, wahl = null, cv, cx, W = 0, H = 0, Q = 1, MX = 0, MY = 0, HY = 0, K = 1, raf = 0, uhr = [], lauf = 0;
  let cam = { x: 0, y: 0, z: 1 }, soll = { x: 0, y: 0, z: 1 }, zug = null, flug = null, stecken = [], schrift = [], staub = [], blitz = null, stoss = 0, hand = { x: 0, y: 0, a: 0, da: 0 }, marke = null, selbst = false, frei = false, vorher = 0, wach = null, dreifach = 1, summe = '';
  const B = {}, bild = n => B[n] || (B[n] = Object.assign(new Image(), { src: O.pfad ? O.pfad(n) : n, onload: () => el?.classList.contains('spiel') && los() }));
  const $ = s => el.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), ton = n => { if (n) try { TON.play(n); } catch {} };
  const nach = (ms, f) => { const l = lauf; uhr.push(setTimeout(() => l === lauf && f(), ms)); };
  const halt = () => { lauf++; warte = false; uhr.forEach(clearTimeout); uhr = []; cancelAnimationFrame(raf); raf = 0; zug = flug = blitz = null; frei = false; schlaf(); };
  const lies = k => { try { return JSON.parse(localStorage[`${k}-${O.ich}`]); } catch { return null; } }, merke = (k, v) => { k += `-${O.ich}`; try { v == null ? delete localStorage[k] : localStorage[k] = JSON.stringify(v); } catch {} };
  const KS = 'deckel-dart-stand', KW = 'deckel-dart-wahl', KR = 'deckel-dart-rekord-2', KZ = 'deckel-dart-zaehler';
  const komma = n => n.toFixed(1).replace('.', ','), schnitt = p => p.pfeile ? komma(p.punkte / p.pfeile * 3) : '0,0';
  const disc = (t, f) => `<span class="disc"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="${f}"/><text x="50" y="66" text-anchor="middle" font-size="46" font-weight="700" fill="#fff">${esc(t)}</text></svg></span>`;
  const FARBEN = ['#a8323a', '#2f6f8f', '#8a5a1c', '#4d6f2a', '#6a4a8f', '#a34a78'];
  const ROBOTER = '<span class="disc"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#20695a"/><path d="M50 20v12" stroke="#f3ead6" stroke-width="5"/><circle cx="50" cy="18" r="6" fill="#e2232b"/><rect x="24" y="32" width="52" height="42" rx="12" fill="#f3ead6"/><circle cx="39" cy="50" r="6.500" fill="#14201d"/><circle cx="61" cy="50" r="6.500" fill="#14201d"/><path d="M38 63h24" stroke="#14201d" stroke-width="5" stroke-linecap="round"/></svg></span>';
  const wer = p => { const id = typeof p === 'object' ? p.id : p; if (p.bot != null) return { name: STUFEN[p.bot][0], disc: ROBOTER }; const l = O.leute.find(l => l.id === id); if (l) return l; const name = String(id ?? '').startsWith('x:') ? id.slice(2) : 'Jemand'; return { id, name, disc: disc([...name][0]?.toUpperCase() || '?', FARBEN[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % FARBEN.length]) }; };

  // ---------- Auswahl ----------
  const KREUZ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const POKAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 01-10 0zM7 5H3.500c0 4 1.500 6 4 6M17 5h3.500c0 4-1.500 6-4 6M12 14v4M8 20.500h8"/></svg>';
  const ZEICHEN = {
    ueben: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="11.500"/><circle cx="24" cy="24" r="3.500" fill="currentColor"/><path d="M24 5v7.500M24 35.500V43M5 24h7.500M35.500 24H43"/>',
    duell: '<path d="M7 41L31 17M41 41L17 17"/><path d="M31 17l1-8 8-3-1 5 5-1-3 8z" fill="currentColor"/><path d="M17 17l-1-8-8-3 1 5-5-1 3 8z" fill="currentColor"/>',
    bot: '<path d="M24 7v7"/><circle cx="24" cy="6" r="2.500" fill="currentColor"/><rect x="8" y="14" width="32" height="25" rx="7"/><circle cx="17.500" cy="25" r="2.500" fill="currentColor"/><circle cx="30.500" cy="25" r="2.500" fill="currentColor"/><path d="M18 32.500h12"/>',
    zaehler: '<path d="M10 9v30M18.500 9v30M27 9v30M35.500 9v30M4 33L42 15"/>' };
  const ARTEN = [['ueben', 'Üben', 'Allein auf null'], ['duell', '1 gegen 1', 'Gegen Freunde'], ['bot', 'Gegen den Bot', 'Drei Stärken'], ['zaehler', 'Dartzähler', 'Für die echte Scheibe']];
  const andere = () => O.leute.filter(l => l.id !== O.ich);
  const menue = () => {
    halt(); const alt = lies(KS), za = lies(KZ), rek = lies(KR) || {}, w = wahl, k = w.da ? 'da' : 'ea', z = w.art === 'zaehler'; el.className = 'menue'; const los = !(w.art === 'duell' && !andere().length) && !(z && !w.zl.length);
    const wahlen = (n, l, v) => `<div class="reihe" role="group">${l.map(([i, t]) => `<button data-n="${n}" data-v="${i}" aria-pressed="${i === v}">${t}</button>`).join('')}</div>`;
    const leute = (n, l, an, nr) => `<div class="leute" role="group">${l.map(l => `<button data-n="${n}" data-v="${esc(l.id)}" aria-pressed="${an(l.id)}">${l.disc}<span>${esc(l.name)}</span>${nr && an(l.id) ? `<em>${w.zl.indexOf(l.id) + 1}</em>` : ''}</button>`).join('')}</div>`;
    const weiter = (n, l) => `<div class="lauf"><button class="dweiter" data-n="${n}"><b>Weiterspielen</b><span>${l}</span></button><button data-n="loeschen" data-v="${n === 'zweiter' ? 'z' : ''}">Beenden</button></div>`; let wz = '';
    if (z && za) { const t = zaehle(za); wz = weiter('zweiter', za.leute.slice(0, 2).map((id, i) => `${esc(wer(id).name)} ${t.rest[i]}`).join(' : ') + (za.leute.length > 2 ? ' …' : '')); }
    el.innerHTML = `<button class="zu" data-n="zu" aria-label="Schließen">${KREUZ}</button><div class="inhalt"><header><h2>Dart</h2>${O.liste ? `<button class="rangk" data-n="rang">${POKAL}Rangliste</button>` : ''}</header><div class="fernk" aria-live="polite">${fernkarte()}</div>
      <div class="arten" role="group">${ARTEN.map(([i, t, s]) => `<button data-n="art" data-v="${i}" aria-pressed="${i === w.art}"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${ZEICHEN[i]}</svg><b>${t}</b><span>${i === 'ueben' && rek[k] ? `Rekord: ${rek[k]} Pfeile` : s}</span></button>`).join('')}</div>
      ${!z && alt ? weiter('weiter', alt.leute.map(p => `${esc(wer(p).name)} ${p.rest}`).join(' : ')) : wz}
      ${w.art === 'duell' ? `<h3>Gegen wen?</h3>${andere().length ? leute('gegen', andere(), i => i === w.gegen) : '<p class="klein">In deiner Runde ist noch niemand außer dir.</p>'}${wahlen('handy', [['eins', 'Ein Handy'], ['zwei', 'Jeder am eigenen']], w.handy)}${w.handy === 'zwei' ? '<p class="klein">Dein Gegenüber bekommt eine Einladung im Bereich Spiele.</p>' : ''}` : ''}
      ${w.art === 'bot' ? `<h3>Wie stark?</h3>${wahlen('stufe', STUFEN.map((s, i) => [i, s[0]]), w.stufe)}<p class="klein">Der ${STUFEN[w.stufe][0]} ${STUFEN[w.stufe][2]}.</p>` : ''}
      ${z ? `<h3>Wer wirft?</h3>${leute('zl', [...O.leute, ...w.namen.map(n => wer('x:' + n))], i => w.zl.includes(i), true)}<form class="name"><input type="text" id="dt-name" maxlength="20" placeholder="Weiterer Name" autocomplete="off" aria-label="Weiterer Name"><button>Dazu</button></form>
      <h3>Punkte am Anfang</h3>${wahlen('start', [[301, '301'], [501, '501'], [701, '701']], w.start)}<h3>Gewonnene Spiele zum Sieg</h3>${wahlen('legs', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], w.legs)}` : ''}
      </div><div class="fuss"><button class="dschalter" role="switch" aria-checked="${w.da}" data-n="da"><span><b>Doppelaus</b><small>${w.da ? 'Auf null nur mit Doppelfeld oder Bull' : 'Auf null mit jedem Feld'}</small></span><i></i></button><button class="los" data-n="los"${los ? '' : ' disabled'}>${z ? 'Zähler starten' : w.art === 'duell' && w.handy === 'zwei' ? 'Einladen' : 'Los geht’s'}</button></div>`;
    const f = $('form.name'); if (f) f.onsubmit = e => { e.preventDefault(); e.stopPropagation(); const n = $('#dt-name').value.trim(); if (!n) return; const da = O.leute.find(l => l.name.toLowerCase() === n.toLowerCase()), id = da ? da.id : 'x:' + n; if (!da && !w.namen.includes(n)) w.namen.push(n); if (!w.zl.includes(id) && w.zl.length < 8) w.zl.push(id); neu(); };
  };
  const neu = (unten = false) => { merke(KW, wahl); const y = $('.inhalt').scrollTop; menue(); $('.inhalt').scrollTop = unten ? ($('.arten').offsetTop + $('.arten').offsetHeight * .5 - 60) : y; };
  // X im Spiel: weiterspielen, später weiter oder ganz beenden. true heißt, das Fenster darf zu.
  const zurueck = () => {
    if (el.classList.contains('menue')) return true; const f = $('.pause'); if (f) { f.remove(); return false; }
    const z = el.classList.contains('zaehlt'); if (z ? !ZL.ein.length || zaehle(ZL).sieger != null : !el.classList.contains('spiel') || G.fertig || !G.nid && !G.leute.some(q => q.pfeile)) { menue(); return false; }
    const d = document.createElement('div'), g = !z && G.nid && esc(wer(G.leute[1]).name); d.className = 'ende pause'; d.innerHTML = `<div><h2>Aufhören?</h2><p>${g ? (G.step ? `Beendest du das Spiel, gewinnt ${g} und du bekommst eine Niederlage.` : 'Es ist noch kein Pfeil geflogen, das Spiel zählt also nicht.') : z ? 'Beendest du den Zähler, ist der Stand weg.' : G.art === 'duell' ? 'Beendet ihr das Spiel, zählt es für niemanden.' : 'Beendest du das Spiel, ist der Stand weg.'}</p><button class="los" data-n="zu">Weiterspielen</button><button class="spaeter" data-n="menue">Später weiterspielen</button><button class="stopp" data-n="aufhoeren">Spiel beenden</button></div>`; el.append(d); $('.pause .los').focus({ preventScroll: true }); return false;
  };
  const aufhoeren = async b => {
    if (ZL) { merke(KZ); return menue(); } if (!G.nid) { merke(KS); return menue(); }
    const g = G; g.fertig = true; post = []; if (V?.id === g.nid && V.phase === 'spiel') await tue('weg', { p_id: g.nid }, b); if (!el || G !== g) return;
    if (V?.id === g.nid && V.phase === 'spiel') g.fertig = false; else menue();      // ohne Netz geht das Spiel weiter
  };
  const klick = e => {
    const b = e.target.closest('[data-n]'); if (!b || !el.contains(b)) return; const n = b.dataset.n, v = b.dataset.v;
    if (n === 'zu') return zurueck() && O.zu();
    if (n === 'aufhoeren') return aufhoeren(b);
    if (n === 'loeschen') { if (!b.dataset.sicher) { b.dataset.sicher = 1; b.textContent = 'Wirklich?'; return; } merke(v === 'z' ? KZ : KS); return neu(); }
    if (n === 'menue') return menue(); if (n === 'k') return taste(v);
    if (n === 'rang') return rangliste(v);
    if (n === 'fern') return fernklick(v, b);
    if (n === 'nochmal' && G?.nid) return nochmal();
    if (n === 'los' && wahl.art === 'duell' && wahl.handy === 'zwei') return fordern(wahl.gegen, wahl.da, b);
    if (n === 'los') return wahl.art === 'zaehler' ? zstart({ leute: [...wahl.zl], start: wahl.start, da: wahl.da, legs: wahl.legs, ein: [] }) : beginne();
    if (n === 'nochmal') return ZL ? zstart({ ...ZL, leute: [...ZL.leute.slice(1), ZL.leute[0]], ein: [], id: null, zaehlt: null }) : beginne(G); if (n === 'weiter') { G = lies(KS); return G ? tisch() : menue(); } if (n === 'zweiter') { const z = lies(KZ); return z ? zstart(z) : menue(); }
    if (n === 'zl') { const i = wahl.zl.indexOf(v); i < 0 ? wahl.zl.length < 8 && wahl.zl.push(v) : wahl.zl.splice(i, 1); } else if (n === 'da') wahl.da = !wahl.da; else if (['stufe', 'start', 'legs'].includes(n)) wahl[n] = +v; else if (n in wahl) wahl[n] = v; else return;
    neu(n === 'art' && v !== 'ueben'); [...el.querySelectorAll(`[data-n="${n}"]`)].find(x => x.dataset.v === v)?.focus({ preventScroll: true });
  };
  const beginne = alt => {
    const neu = p => ({ ...p, rest: 501, pfeile: 0, punkte: 0, hoch: 0 }), w = wahl;
    if (alt?.leute) G = { ...alt, leute: alt.leute.map(neu), dran: (alt.start + 1) % alt.leute.length, start: (alt.start + 1) % alt.leute.length };
    else G = { art: w.art, da: w.da, leute: [neu({ id: O.ich }), ...(w.art === 'duell' ? [neu({ id: w.gegen })] : w.art === 'bot' ? [neu({ bot: w.stufe })] : [])], dran: 0, start: 0 };
    G.wurf = []; G.vor = 501; tisch();
  };

  // ---------- Tisch ----------
  const tisch = () => {
    halt(); ZL = null; el.className = 'spiel'; el.classList.toggle('allein', G.leute.length < 2);
    el.innerHTML = `<canvas></canvas><button class="zu" data-n="zu" aria-label="Zurück zur Auswahl">${KREUZ}</button><div class="regel">501 ${G.da ? 'mit' : 'ohne'} Doppelaus</div><div class="dtafel zwei"></div><div class="wurf"></div><p class="dtipp" aria-live="polite"></p><div class="ruf" aria-live="assertive"></div>`;
    cv = $('canvas'); cx = cv.getContext('2d'); stecken = G.wurf.filter(w => Math.hypot(w.x, w.y) <= R.brett).map(w => ({ x: w.x, y: w.y, f: farbe(), d: w.d })); schrift = []; staub = []; cam = { x: 0, y: 0, z: 1 }; soll = { ...cam }; hand = { x: 0, y: 0, a: 0, da: 0 }; marke = null; selbst = false;
    cv.onpointerdown = runter; cv.onpointermove = zieh; cv.onpointerup = hoch; cv.onpointercancel = ab; cv.oncontextmenu = e => e.preventDefault();
    tafel(); messe(); G.nid && V?.phase === 'ende' ? nach(300, ende) : G.wurf.length > 2 ? wechsel() : dran(true);
  };
  const farbe = () => G.dran ? 'blau' : 'rot', p = () => G.leute[G.dran], fremd = q => q.bot != null || q.fern;
  const felder = (wurf, w, s) => [0, 1, 2].map(i => `<span class="${wurf[i] ? 'da' : ''}">${wurf[i] ? wurf[i].kurz : w?.[i - wurf.length] ? `<i>${w[i - wurf.length].kurz}</i>` : ''}</span>`).join('') + `<b>${s}</b>`;
  const spalte = (l, an, rest, klein, legs = '') => `<div class="${an ? 'an' : ''}">${l.disc}<b>${esc(l.name)}</b>${legs}<strong>${rest}</strong><small>${klein}</small></div>`;
  const tafel = () => {
    $('.dtafel').innerHTML = G.leute.map((q, i) => spalte(wer(q), i === G.dran, q.rest, `Schnitt ${schnitt(q)}`)).join('') + (G.leute.length < 2 ? `<div class="mehr"><small>Pfeile</small><em>${p().pfeile}</em><small>Beste Aufnahme</small><em>${p().hoch}</em></div>` : '');
    const s = G.wurf.reduce((a, w) => a + w.p, 0), w = G.wurf.length < 3 && weg(p().rest, G.da, 3 - G.wurf.length); $('.wurf').innerHTML = felder(G.wurf, w, s);
    $('.wurf').setAttribute('aria-label', w ? `Weg auf null: ${w.map(f => f.kurz).join(', ')}` : `Diese Aufnahme: ${s}`);
  };
  let tippUhr = 0; const tipp = (t, ms = 0) => { let k = el && $('.dtipp'); if (!k) { if (!el || !t) return; k = document.createElement('p'); k.className = 'dtipp'; k.setAttribute('role', 'status'); el.append(k); void k.offsetWidth; } clearTimeout(tippUhr); if (t) k.textContent = t; k.classList.toggle('an', !!t); if (ms) tippUhr = setTimeout(() => k.classList.remove('an'), ms); };
  const ruf = (t, u = '', art = '') => { const k = $('.ruf'); k.className = 'ruf'; void k.offsetWidth; k.innerHTML = `<b>${esc(t)}</b>${u ? `<span>${esc(u)}</span>` : ''}`; k.className = `ruf an ${art}`; };
  const messe = () => {
    if (!el?.classList.contains('spiel')) return; W = el.clientWidth; H = el.clientHeight; Q = Math.min(2.5, devicePixelRatio || 1); cv.width = Math.round(W * Q); cv.height = Math.round(H * Q);
    const o = $('.dtafel').offsetTop + $('.dtafel').offsetHeight + 4, u = H - Math.max(152, H * .2); K = Math.min((W - 12) / 518, (u - o) / 520); MX = W / 2; MY = o + (u - o) / 2; HY = H - 146; $('.wurf').style.top = `${Math.round(MY + 263 * K)}px`; male();
  };
  // Das Ziel wählt das Spiel (T20, kurz vor Schluss der Weg auf null). Antippen ändert es für diese Aufnahme.
  const zielen = () => { if (!selbst || !marke) marke = ziel(p().rest, G.da, Math.max(1, 3 - G.wurf.length)); };
  const dran = erst => {
    const q = p(), n = wer(q).name; tafel(); soll = { x: 0, y: 0, z: 1 }; zielen();
    if (G.leute.length > 1 && !G.wurf.length) ruf(q.id === O.ich ? 'Du bist dran' : `${n} ist dran`, '', 'kurz');
    if (fremd(q)) { tipp(''); nach(erst ? 1300 : 1000, () => bot(q)); } else { nimm(); tipp(q.pfeile < 3 ? 'Nach oben wischen zum Werfen' : ''); abgleich(); }
    los();
  };
  const nimm = () => { frei = true; hand = { x: 0, y: 90, a: 0, da: 1 }; ton('dartnimm'); los(); };
  const bot = q => { if (q.fern) { warte = true; tipp(`${wer(q).name} wirft`); return abgleich(); } const [x, y] = botwurf(q.rest, G.da, 3 - G.wurf.length, q.bot ?? 1); wirf(x, y); };

  // ---------- Wischen: Richtung gegen die Linie Hand → Ziel, Tempo gegen einen breiten guten Bereich ----------
  const HART = 2.2, SCHWER = { quer: .95, lang: 48, rand: .3, steil: 150, zittern: 6.5 };      // gutes Tempo in Bildschirmhöhen je Sekunde; wie stark Richtung und Tempo zählen und wie viel Zufall dazukommt
  const wisch = (vx, vy) => {                                     // Geschwindigkeit in Pixel je Sekunde → Abweichung in mm und Hinweis
    const [zx, zy] = mitte(marke), dx = MX + zx * K - MX, dy = MY + zy * K - HY, weit = Math.hypot(dx, dy), soll = Math.atan2(dx, -dy), ist = Math.atan2(vx, -vy), wd = Math.max(-1.1, Math.min(1.1, ist - soll));
    const e = Math.log(Math.hypot(vx, vy) / H / HART), S = SCHWER, lang = Math.max(-190, Math.min(190, e * S.lang + (Math.abs(e) > S.rand ? (e - Math.sign(e) * S.rand) * S.steil : 0))), quer = Math.tan(wd) * weit / K * S.quer, c = Math.cos(soll), s = Math.sin(soll);
    return { x: zx + quer * c + lang * s, y: zy + quer * s - lang * c, quer, lang, tipp: Math.abs(quer) < 16 && Math.abs(lang) < 14 ? '' : Math.abs(quer) > Math.abs(lang) ? (quer < 0 ? 'Zu weit links gewischt' : 'Zu weit rechts gewischt') : lang < 0 ? 'Etwas schneller wischen' : 'Etwas sanfter wischen' };
  };
  const runter = e => { if (zug || e.button > 0 || flug) return; try { cv.setPointerCapture(e.pointerId); } catch {} zug = { id: e.pointerId, l: [[e.clientX, e.clientY, e.timeStamp]] }; los(); };
  const zieh = e => { if (!zug || e.pointerId !== zug.id) return; zug.l.push([e.clientX, e.clientY, e.timeStamp]); if (zug.l.length > 60) zug.l.splice(1, 1); };
  const hoch = e => {
    if (!zug || e.pointerId !== zug.id) return; const l = zug.l, r = cv.getBoundingClientRect(), t = e.timeStamp; l.push([e.clientX, e.clientY, t]); zug = null; los();
    const a = l[0], z = l.at(-1), weit = Math.hypot(z[0] - a[0], z[1] - a[1]);
    if (weit < 14) { if (t - a[2] < 600) tippe((z[0] - r.left - MX) / K, (z[1] - r.top - MY) / K); return; }
    if (!frei) return; const v = l.findLast(q => t - q[2] >= 110) || a, steht = l.filter(q => t - q[2] < 70 && q !== z), dt = Math.max(16, t - v[2]) / 1000, vx = (z[0] - v[0]) / dt, vy = (z[1] - v[1]) / dt, tempo = Math.hypot(vx, vy) / H;
    if (vy > 0 || tempo < .55 || !steht.length && t - v[2] > 130) return tipp(vy > 0 && weit > 40 ? 'Wisch nach oben, zur Scheibe' : 'Schneller nach oben wischen', 1800);
    const w = wisch(vx, vy); frei = false; tipp(w.tipp, 1500); const x = w.x + zufall() * SCHWER.zittern, y = w.y + zufall() * SCHWER.zittern; if (G.nid) senden(x, y); wirf(x, y, tempo);
  };
  const ab = () => { zug = null; los(); };
  const tippe = (x, y) => {
    if (!frei || Math.hypot(x, y) > R.d1 + 14) return; const r = Math.hypot(x, y); let f = treffer(x, y);
    if (r > 20) { const m = Math.abs(r - 102) < 13 ? 3 : r > 150 ? 2 : 1, k = r > R.d1 ? 160 / r : 1; f = feld(treffer(x * k, y * k).n, m); } else f = feld(25, r < 11 ? 2 : 1);
    marke = f; selbst = true; ton('dartziel'); tipp(`Ziel: ${f.kurz}`, 1100); los();
  };

  const wirf = (x, y, tempo = 2.5) => { const sieg = werte(p().rest, treffer(x, y), G.da).sieg, still = matchMedia('(prefers-reduced-motion:reduce)').matches; flug = { x, y, t0: performance.now(), f: farbe(), d: (Math.random() - .5) * .5, hx: MX + hand.x, hy: HY + hand.y, ha: hand.a, ms: sieg && !still ? 1000 : Math.max(290, 480 - tempo * 45), sieg }; frei = false; hand.da = 0; soll = still ? { x: 0, y: 0, z: 1 } : { x: x * .7, y: y * .7, z: sieg ? 1.9 : fremd(p()) ? 1.25 : 1.5 }; ton('dartwurf'); los(); };
  const gelandet = () => {
    const { x, y, f, d } = flug; flug = null; const j = performance.now(), q = p(), t = treffer(x, y), brett = Math.hypot(x, y) <= R.brett, e = werte(q.rest, t, G.da);
    if (brett) { stecken.push({ x, y, f, d, t0: j }); stoss = j; for (let i = 0; i < 9; i++) staub.push({ x, y, vx: (Math.random() - .5) * 130, vy: -Math.random() * 110, t0: j, r: .7 + Math.random() }); ton('dartsteck'); } else { stecken.push({ x, y, f, d, ab: j }); ton('dartwand'); }
    if (t.p) blitz = { f: t, t0: j }; if (t.m > 1) ton('dartgut'); schrift.push({ x, y, t: t.p ? t.kurz : 'Daneben', t0: j, g: t.m > 1 });
    G.wurf.push({ x, y, d, p: t.p, kurz: t.kurz }); q.pfeile++; if (G.nid) G.step++; const s = G.wurf.reduce((a, w) => a + w.p, 0);
    if (e.aus) { q.punkte -= s - t.p; q.rest = G.vor; while (G.wurf.length < 3) G.wurf.push({ x: 999, y: 999, d: 0, p: 0, kurz: '–' }); tafel(); $('.wurf b').textContent = '0'; sichern(); nach(450, () => { ruf('Überworfen', `Zurück auf ${G.vor}`, 'aus'); ton('dartaus'); nach(1500, wechsel); }); return; }
    q.rest = e.rest; q.punkte += t.p; q.hoch = Math.max(q.hoch, s); tafel();
    if (e.sieg) { if (!G.nid) merke(KS); nach(900, ende); return; }
    sichern();
    if (G.wurf.length === 3) nach(600, () => { soll = { x: 0, y: 0, z: 1 }; los(); ruf(s === 180 ? '180!' : String(s), s === 180 ? 'Mehr geht nicht' : '', s === 180 ? 'voll' : s >= 100 ? 'gut' : 'kurz'); ton(s === 180 ? 'darthundert' : s >= 100 ? 'dartgut' : ''); nach(s === 180 ? 2200 : 1050, wechsel); });
    else nach(fremd(q) ? 420 : 380, () => { soll = { x: 0, y: 0, z: 1 }; zielen(); if (fremd(q)) nach(420, () => bot(q)); else { nimm(); abgleich(); } los(); });
  };
  const sichern = () => { if (!G.nid) merke(KS, G); };
  const wechsel = () => { const j = performance.now(); stecken.forEach((s, i) => s.ab ??= j + i * 60); ton('dartzieh'); soll = { x: 0, y: 0, z: 1 }; los(); nach(420, () => { stecken = []; G.wurf = []; G.dran = (G.dran + 1) % G.leute.length; G.vor = p().rest; selbst = false; sichern(); dran(); }); };

  // ---------- Ende ----------
  const schluss = (l, titel, text, koepfe, z, knopf) => {
    $('.pause')?.remove(); const d = document.createElement('div'); d.className = 'ende'; d.innerHTML = `<div>${l.disc}<h2>${titel}</h2><p>${text}</p><div class="scroll"><table>${koepfe.length > 1 ? `<thead><tr><td></td>${koepfe.map(a => `<th>${esc(a)}</th>`).join('')}</tr></thead>` : ''}<tbody>${z.map(([t, ...f]) => `<tr><th>${t}</th>${f.map(a => `<td>${a}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="los" data-n="nochmal">${knopf}</button><button class="leise" data-n="${ZL ? 'k' : 'menue'}" data-v="${ZL ? 'zurueck' : ''}">${ZL ? 'Letzte Eingabe zurücknehmen' : 'Zur Auswahl'}</button></div>`; el.append(d); $('.ende .los').focus({ preventScroll: true });
  };
  const ende = () => {
    const q = p(), l = wer(q), ich = q.id === O.ich, solo = G.leute.length < 2, k = G.da ? 'da' : 'ea', rek = lies(KR) || {}; let neu = false; G.fertig = true; soll = { x: 0, y: 0, z: 1 }; los();
    if (solo) { neu = !rek[k] || q.pfeile < rek[k]; if (neu) merke(KR, { ...rek, [k]: q.pfeile }); }
    ton(solo || ich || !fremd(q) ? 'dartsieg' : 'dartaus');
    schluss(l, solo ? 'Auf null!' : ich ? 'Du gewinnst' : `${esc(l.name)} gewinnt`, solo ? `Du hast ${q.pfeile} Pfeile gebraucht.${neu ? ' Das ist dein neuer Rekord.' : ` Dein Rekord: ${rek[k]}.`}` : `Ausgemacht mit ${G.wurf.at(-1).kurz}.`, G.leute.map(a => wer(a).name),
      [['Pfeile', a => a.pfeile], ['Schnitt', schnitt], ['Beste Aufnahme', a => a.hoch], ['Rest', a => a.rest]].slice(0, solo ? 3 : 4).map(([t, f]) => [t, ...G.leute.map(f)]), solo ? 'Nochmal' : 'Revanche'); if (G.nid) revanche(); else if (G.art === 'duell') O.sieg?.(q.id, G.leute[1 - G.dran].id);
  };

  // ---------- 1 gegen 1, jeder am eigenen Handy ----------
  // Der Stand liegt in der Datenbank (update-dart.sql), V ist die letzte Antwort. Das andere Handy spielt jeden Pfeil nach,
  // eigene Pfeile fliegen sofort und gehen der Reihe nach raus, auch wenn das Netz kurz weg ist.
  let V = null, warte = false, will = false, post = [], versand = null, gefragt = false;
  const sag = e => O && tipp(typeof e === 'string' ? e : O.fern.text(e), 3500);
  const dort = v => v.a === O.ich ? v.b : v.a, name = id => wer(id).name;
  const fernkarte = () => {
    if (!V || !O.fern || V.phase === 'ende') return ''; const l = wer(dort(V)), n = esc(l.name), regel = `501 ${V.da ? 'mit' : 'ohne'} Doppelaus`, k = (v, t, c = '') => `<button data-n="fern" data-v="${v}" class="${c}">${t}</button>`, i = V.a === O.ich ? 0 : 1;
    const [t, s, b] = V.phase === 'spiel' ? [`Du spielst gegen ${n}`, `Du ${V.rest[i]}, ${n} ${V.rest[1 - i]}`, k('weiter', 'Weiterspielen', 'ja') + k('auf', 'Aufgeben')] : i ? [`${n} fordert dich heraus`, regel, k('an', 'Annehmen', 'ja') + k('weg', 'Ablehnen')] : [`Warte auf ${n}`, regel, k('weg', 'Einladung zurückziehen')];
    return `<div class="gegner">${l.disc}<span><b>${t}</b><small>${s}</small></span></div><div class="reihe">${b}</div>`;
  };
  const karte = () => { gefragt = false; $('.fernk').innerHTML = fernkarte(); };
  const tue = async (was, args, b) => { const l = lauf; if (b) b.disabled = true; try { await O.fern.tue(was, args); return l === lauf; } catch (e) { sag(e); return false; } finally { if (b) b.disabled = false; } };
  const fordern = async (wen, da, b) => { if (V?.phase === 'spiel') { sag(`Du spielst noch gegen ${name(dort(V))}. Spiel weiter oder gib auf.`); $('.inhalt')?.scrollTo(0, 0); return; } will = true; if (await tue('fordern', { p_player: wen, p_da: da }, b)) $('.inhalt')?.scrollTo(0, 0); will = false; };
  const annehmen = async b => { will = true; await tue('annehmen', { p_id: V.id }, b); will = false; };
  const fernklick = (v, b) => { if (!V) return; if (v === 'weiter') return fernlos(); if (v === 'an') return annehmen(b); if (v === 'auf' && !gefragt) { gefragt = true; b.textContent = V.step ? 'Als Niederlage aufgeben?' : 'Wirklich aufgeben?'; return; } tue('weg', { p_id: V.id }, b); };
  const ausV = () => {                                            // Spielstand aus der Antwort der Datenbank, eigene Seite links
    const l = V.a === O.ich ? [0, 1] : [1, 0]; G = { art: 'fern', nid: V.id, da: V.da, step: V.step, start: l.indexOf(V.first - 1), dran: l.indexOf(V.turn - 1), vor: V.before, leute: l.map(i => ({ id: i ? V.b : V.a, fern: (i ? V.b : V.a) !== O.ich, rest: V.rest[i], pfeile: V.darts[i], punkte: V.points[i], hoch: V.high[i] })), wurf: V.visit.map(([x, y]) => { const t = treffer(x, y); return { x, y, d: 0, p: t.p, kurz: t.kurz }; }) };
  };
  const fernlos = async () => { const l = lauf; if (versand) { sag('Dein letzter Pfeil ist noch unterwegs.'); await versand; if (l !== lauf) return; } if (V?.phase !== 'spiel' && V?.phase !== 'ende') return; ausV(); tisch(); };
  const senden = (x, y) => { post.push({ p_id: G.nid, p_step: G.step, p_x: x, p_y: y }); versand ||= (async () => {
    const F = O.fern; let still = false;
    while (post.length) try { const p = post[0]; await F.tue('wurf', p, () => post.shift()); still = false; } catch (e) { if (e.message !== 'netz') { post = []; sag(e); break; } if (!still) sag('Keine Verbindung. Dein Pfeil geht raus, sobald wieder Netz da ist.'); still = true; await new Promise(r => setTimeout(r, 2000)); }
    versand = null; if (el) abgleich();
  })(); };
  // Eigenes Bild mit der Datenbank vergleichen, sobald hier nichts mehr fliegt
  const abgleich = () => {
    if (!G?.nid || G.fertig || !el.classList.contains('spiel')) return;
    if (V?.id !== G.nid) { if (flug) return; halt(); G.fertig = true; const g = G.leute[1], n = esc(wer(g).name); schluss(wer(G.step ? O.ich : g), G.step ? 'Du gewinnst' : 'Spiel beendet', G.step ? `${n} hat aufgegeben.` : `${n} ist nicht mehr dabei.`, G.leute.map(a => wer(a).name), [['Rest', ...G.leute.map(a => a.rest)], ['Schnitt', ...G.leute.map(schnitt)]], 'Neu einladen'); return revanche(); }
    if (flug || zug || post.length || !(frei || warte)) return; const i = V.a === O.ich ? 0 : 1;
    if (V.step === G.step && V.rest[i] === G.leute[0].rest && V.rest[1 - i] === G.leute[1].rest) return;
    const n = warte && V.step - G.step < 7 && V.last.find(l => l[0] === G.step + 1); if (n) { warte = false; tipp(''); return wirf(n[1], n[2]); }
    ausV(); tisch();
  };
  // Knopf auf der Schlusstafel: Revanche anbieten, warten oder annehmen
  const revanche = () => {
    const b = $('.ende .los'), t = $('.ende p'), g = G.leute[1].id, n = esc(name(g)), mit = V?.phase === 'offen' && dort(V) === g; if (!b) return;
    if (mit && V.b === O.ich) { b.disabled = false; b.textContent = 'Revanche annehmen'; t.textContent = `${name(g)} will noch mal spielen.`; }
    else if (mit) { b.disabled = true; b.textContent = `Warte auf ${name(g)}`; G.wartet = true; }
    else { b.disabled = false; if (G.wartet) { b.textContent = 'Neu einladen'; t.innerHTML = `${n} will gerade nicht.`; G.wartet = false; } }
  };
  const nochmal = async () => {
    const g = G.leute[1].id, da = G.da, b = $('.ende .los'); if (V?.phase === 'offen' && V.a === g) return annehmen(b);
    if (V?.phase !== 'ende' || V.id !== G.nid) return fordern(g, da, b).then(() => G?.nid && G.fertig && revanche());
    will = true; await tue('revanche', { p_id: V.id }, b); if (V?.phase === 'offen' && V.a === g) await tue('annehmen', { p_id: V.id }, b); will = false; if (el && G?.fertig) revanche();      // beide haben gleichzeitig gedrückt
  };
  const stand = v => {
    const alt = V; V = v?.id ? v : null; if (!el || !O.fern) return; const m = el.classList.contains('menue');
    if (V?.phase === 'spiel' && V.id !== alt?.id || V?.phase === 'spiel' && alt.phase === 'offen') { if ((will || alt?.phase === 'offen') && (m || G?.nid && G.fertig)) { ausV(); return tisch(); } if (!m && alt?.phase === 'offen' && !(G?.nid === V.id)) sag(`${name(dort(V))} ist bereit für euer Spiel.`); }
    if (m) karte(); else if (G?.nid) G.fertig ? revanche() : abgleich();
  };

  // ---------- Rangliste: Siege und Niederlagen gegen andere aus der Runde ----------
  let L = null, LN = 0;
  const rangliste = async v => {
    halt(); el.className = 'rang'; const s = v !== 'n', nr = ++LN;
    const zeig = t => {
      const k = s ? 's' : 'n', a = s ? 'n' : 's', wort = (n, siege) => siege ? (n === 1 ? 'Sieg' : 'Siege') : n === 1 ? 'Niederlage' : 'Niederlagen', l = (L || []).filter(x => x[k] && O.leute.some(p => p.id === x.p)).sort((x, y) => y[k] - x[k] || x[a] - y[a]);
      el.innerHTML = `<button class="zu" data-n="zu" aria-label="Zurück zur Auswahl">${KREUZ}</button><div class="regel">Dart-Rangliste</div><div class="reihe" role="group">${[['s', 'Meiste Siege'], ['n', 'Meiste Niederlagen']].map(([i, t]) => `<button data-n="rang" data-v="${i}" aria-pressed="${s === (i === 's')}">${t}</button>`).join('')}</div>
        <div class="dtafel platz">${l.length ? l.map(x => { const p = wer(x.p); return `<div class="${x.p === O.ich ? 'an' : ''}"><i>${1 + l.filter(y => y[k] > x[k]).length}</i>${p.disc}<span><b>${esc(p.name)}</b><small>${x[a]} ${wort(x[a], !s)}</small></span><strong aria-label="${x[k]} ${wort(x[k], s)}">${x[k]}</strong></div>`; }).join('') : `<p>${t || (s ? 'Noch kein Sieg. Fordert euch zu einem Spiel heraus!' : 'Noch keine Niederlage.')}</p>`}</div>
        <p class="klein">Es zählen Spiele 1 gegen 1 und der Dartzähler, wenn mindestens zwei aus deiner Runde mitwerfen. Üben und Bot zählen nicht. Wer 1 gegen 1 am eigenen Handy aufgibt, verliert.</p>`;
    };
    zeig(L ? '' : 'Wird geladen …'); try { const l = await O.liste(); if (!el) return; L = l; if (nr === LN && el.classList.contains('rang')) zeig(); } catch (e) { if (el && nr === LN && el.classList.contains('rang')) L ? sag(e) : zeig(esc(O.fern.text(e))); }
  };

  // ---------- Dartzähler ----------
  const wecke = () => { if (!wach && ZL && !document.hidden) navigator.wakeLock?.request('screen').then(w => { if (!ZL) return w.release(); wach = w; w.addEventListener('release', () => { wach = null; }); }).catch(() => {}); };   // Bildschirm bleibt an
  const schlaf = () => { wach?.release().catch(() => {}); wach = null; };
  // Ergebnis für die Rangliste: Es zählt, wenn mindestens zwei aus der Runde mitwerfen. Nimmt jemand den letzten Pfeil zurück, fällt es wieder weg.
  const runde = Z => Z.leute.filter(id => O.leute.some(l => l.id === id));
  const melde = (Z, t) => {
    const w = t.sieger == null ? null : Z.leute[t.sieger], r = runde(Z); if (!O.zaehler || r.length < 2 || w === (Z.zaehlt ?? null)) return;
    Z.zaehlt = w; O.zaehler(Z.id, r.includes(w) ? w : null, w == null ? [] : r.filter(id => id !== w));
  };
  const zstart = z => { halt(); z.id ||= O.kennung?.(); ZL = z; G = null; dreifach = 1; summe = ''; el.className = 'zaehlt'; wecke(); zeige(); };
  const zeige = laut => {
    const Z = ZL, t = zaehle(Z), n = Z.leute.length, s = t.wurf.reduce((a, f) => a + f.p, 0), w = weg(t.rest[t.dran], Z.da, 3 - t.wurf.length), art = wahl.ein, sch = i => t.pfeile[i] ? komma(t.punkte[i] / t.pfeile[i] * 3) : '0,0', legs = i => Z.legs > 1 ? `<u aria-label="${t.legs[i]} Spiele gewonnen">${'<i class="v"></i>'.repeat(t.legs[i])}${'<i></i>'.repeat(Z.legs - t.legs[i])}</u>` : '';
    melde(Z, t); merke(KZ, Z.ein.length && t.sieger == null ? Z : null);
    const knopf = (k, x, kl = '', la = '') => `<button data-n="k" data-v="${k}" class="${kl}"${la ? ` aria-label="${la}"` : ''}>${x}</button>`, m = dreifach, ZUR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6L4 11l5 5M4 11h10a5.500 5.500 0 010 11h-3"/></svg>';
    const oben = $('.liste')?.scrollTop || 0;
    el.innerHTML = `<button class="zu" data-n="zu" aria-label="Zurück zur Auswahl">${KREUZ}</button><div class="regel">${Z.start} ${Z.da ? 'mit' : 'ohne'} Doppelaus${Z.legs > 1 ? `, Spiel ${t.leg}` : ''}</div>
      <div class="dtafel ${n < 3 ? 'zwei gross' : 'liste'}${n < 2 ? ' eins' : ''}">${n < 3 ? Z.leute.map((id, i) => spalte(wer(id), i === t.dran, t.rest[i], `Schnitt ${sch(i)}${t.zuletzt[i] != null ? `<br>Zuletzt ${t.zuletzt[i]}` : ''}`, legs(i))).join('') : Z.leute.map((id, i) => { const l = wer(id); return `<div class="${i === t.dran ? 'an' : ''}">${l.disc}<span><b>${esc(l.name)}</b>${legs(i)}</span><small>${t.zuletzt[i] ?? ''}</small><strong>${t.rest[i]}</strong></div>`; }).join('')}</div>
      <div class="wurf">${art === 'summe' ? `<span class="weg">${w ? `Weg: <i>${w.map(f => f.kurz).join(' ')}</i>` : 'Punkte dieser Aufnahme'}</span><b>${summe || '0'}</b>` : felder(t.wurf, w, s)}</div>
      <div class="feld"><div class="reihe" role="group">${[['pfeil', 'Jeder Pfeil'], ['summe', 'Nur Summe']].map(([i, x]) => `<button data-n="k" data-v="ein-${i}" aria-pressed="${i === art}">${x}</button>`).join('')}</div>
      ${art === 'summe' ? `<div class="tasten summe">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => knopf('z' + i, i, 'hell')).join('')}${knopf('zurueck', ZUR, 'neben', summe ? 'Ziffer löschen' : 'Zurück')}${knopf('z0', 0, 'hell')}${knopf('fertig', 'Fertig', 'gut')}</div>`
        : `<div class="tasten m${m}">${Array.from({ length: 20 }, (_, i) => knopf(i + 1, `${m > 1 ? `<small>${m === 2 ? 'D' : 'T'}</small>` : ''}${i + 1}`, (i + (i / 5 | 0)) % 2 ? 'hell' : 'dunkel')).join('')}${knopf('d', 'Doppel', `mod${m === 2 ? ' an' : ''}`)}${knopf('t', 'Triple', `mod${m === 3 ? ' an' : ''}`)}${knopf('25', m === 2 ? 'Bull' : '25', 'bull')}${knopf('0', 'Daneben', 'neben klein')}${knopf('zurueck', ZUR, 'neben', 'Letzte Eingabe zurücknehmen')}</div>`}</div><p class="dtipp" aria-live="polite"></p><div class="ruf" aria-live="assertive"></div>`;
    const li = $('.liste'); if (li) { li.scrollTop = oben; const a = li.children[t.dran]; if (a.offsetTop < li.scrollTop || a.offsetTop + a.offsetHeight > li.scrollTop + li.clientHeight) li.scrollTop = a.offsetTop - 40; }
    if (t.sieger != null) { const i = t.sieger, l = wer(Z.leute[i]); if (laut) ton('dartsieg'); schluss(l, n < 2 ? 'Auf null!' : l.id === O.ich ? 'Du gewinnst' : `${esc(l.name)} gewinnt`, (n < 2 ? `Geschafft mit ${t.pfeile[i]} Pfeilen.` : Z.legs > 1 ? `${t.legs[i]} Spiele gewonnen.` : `Mit ${t.pfeile[i]} Pfeilen auf null.`) + (Z.zaehlt ? '<br>Zählt für die Dart-Rangliste.' : ''), Z.leute.map(a => wer(a).name), [...(Z.legs > 1 ? [['Spiele', ...t.legs]] : []), ['Pfeile', ...t.pfeile], ['Schnitt', ...Z.leute.map((_, i) => sch(i))], ['Beste Aufnahme', ...t.hoch], ['Rest', ...t.rest]], n < 2 ? 'Nochmal' : 'Revanche'); }
    else if (laut && t.ruf) { const [a, b, c] = t.ruf; c === 'leg' ? ruf(`Spiel für ${wer(Z.leute[b]).name}`, '', 'leg') : ruf(a, b, c); ton(c === 'voll' ? 'darthundert' : c === 'aus' ? 'dartaus' : c === 'leg' ? 'dartsieg' : c === 'gut' ? 'dartgut' : 'dartzieh'); }
  };
  const taste = k => {
    const Z = ZL; if (!Z) return; const t = zaehle(Z), r = t.rest[t.dran], gib = e => { Z.ein.push(e); dreifach = 1; summe = ''; ton('dartsteck'); zeige(true); };
    if (k.startsWith('ein-')) { if (t.wurf.length && k === 'ein-summe') return tipp('Erst diese Aufnahme fertig eingeben', 1800); wahl.ein = k.slice(4); merke(KW, wahl); summe = ''; return zeige(); }
    if (k === 'd' || k === 't') { const m = k === 'd' ? 2 : 3; dreifach = dreifach === m ? 1 : m; ton('dartnimm'); return zeige(); }
    if (k === 'zurueck') { if (summe) summe = summe.slice(0, -1); else Z.ein.pop(); dreifach = 1; ton('dartnimm'); return zeige(); }
    if (/^z\d$/.test(k)) { const s = String(+(summe + k[1])); if (+s > 180) return tipp('Mehr als 180 geht nicht', 1600); summe = s; ton('dartnimm'); return zeige(); }
    if (/^mit\d$/.test(k)) return gib({ s: r, z: +k[3] });
    if (k === 'fertig') {
      const s = +summe || 0; if (!SUMMEN.has(s)) return tipp(`${s} geht mit drei Pfeilen nicht`, 2000);
      if (s === r) { const m = [1, 2, 3].filter(n => weg(r, Z.da, n)); if (!m.length) return tipp(Z.da ? `${s} geht mit Doppelaus nicht auf null` : `${s} geht nicht auf null`, 2200); if (m.length > 1) { const d = document.createElement('div'); d.className = 'ende frage'; d.innerHTML = `<div><h2>Auf null!</h2><p>Mit welchem Pfeil?</p><div class="reihe">${m.map(n => `<button data-n="k" data-v="mit${n}">${n}.</button>`).join('')}</div><button class="leise" data-n="k" data-v="nein">Doch nicht</button></div>`; el.append(d); return; } return gib({ s, z: m[0] }); }
      return gib({ s, z: 3 });
    }
    if (k === 'nein') return zeige();
    const n = +k, m = n === 0 ? 0 : n === 25 ? (dreifach === 2 ? 2 : 1) : dreifach; gib({ n, m });
  };

  // ---------- Bild ----------
  const los = () => { if (!raf && el?.classList.contains('spiel')) { vorher = performance.now(); raf = requestAnimationFrame(schritt); } };
  const schritt = j => {
    raf = 0; if (!el || !el.classList.contains('spiel')) return; const dt = Math.min(.05, Math.max(0, (j - vorher) / 1000)); vorher = j;
    const k = 1 - Math.exp(-dt * (flug?.sieg ? 3.2 : 8)); for (const a of 'xyz') cam[a] += (soll[a] - cam[a]) * k;
    if (hand.da) { let x = 0, y = 0, a = 0; if (zug) { const l = zug.l, z = l.at(-1); x = Math.max(-70, Math.min(70, (z[0] - l[0][0]) * .6)); y = Math.max(-90, Math.min(46, (z[1] - l[0][1]) * .6)); a = Math.max(-.5, Math.min(.5, x / 150)); } const h = 1 - Math.exp(-dt * (zug ? 30 : 11)); hand.x += (x - hand.x) * h; hand.y += (y - hand.y) * h; hand.a += (a - hand.a) * h; }
    male(j); if (flug && j - flug.t0 >= flug.ms) gelandet();
    schrift = schrift.filter(s => j - s.t0 < 1100); staub = staub.filter(s => j - s.t0 < 700); if (blitz && j - blitz.t0 > 700) blitz = null;
    if (zug || flug || blitz || frei || schrift.length || staub.length || stecken.some(s => s.ab) || Math.abs(soll.z - cam.z) > .002 || Math.abs(soll.x - cam.x) + Math.abs(soll.y - cam.y) > .1) raf = requestAnimationFrame(schritt);
  };
  const ort = (x, y) => [MX + (x - cam.x) * K * cam.z, MY + (y - cam.y) * K * cam.z];
  // Ein Pfeil: Spitze bei sx,sy, i = Bild 0 (in der Hand) bis 11 (steckt), g = Pixel je mm
  const pfeil = (n, i, sx, sy, g, dreh, a = 1) => { const b = bild(`dart-${n}.webp`); if (!b.naturalWidth) return; cx.save(); cx.globalAlpha = a; cx.translate(sx, sy); cx.rotate(dreh); cx.drawImage(b, i * 300, 0, 300, 510, -50 * g, -14 * g, 100 * g, 170 * g); cx.restore(); };
  const schatten = (sx, sy, g, dreh, a) => { const b = bild('dart-schatten.webp'); if (!b.naturalWidth) return; cx.save(); cx.globalAlpha = a; cx.translate(sx, sy); cx.rotate(dreh * .7 - .16); cx.scale(1, 1.18); cx.drawImage(b, -50 * g, -14 * g, 100 * g, 170 * g); cx.restore(); };
  const umriss = (f, g) => {                                      // Fläche eines Feldes als Pfad
    const [x, y] = ort(0, 0); cx.beginPath(); if (f.n === 25) { cx.arc(x, y, (f.m === 2 ? R.bull : R.halb) * g, 0, 7); return; }
    const a = (ZAHLEN.indexOf(f.n) * 18 - 99) * Math.PI / 180, b = a + Math.PI / 10; for (const [u, o] of f.m === 3 ? [[R.t0, R.t1]] : f.m === 2 ? [[R.d0, R.d1]] : [[R.halb, R.t0], [R.t1, R.d0]]) { cx.moveTo(x + Math.cos(a) * u * g, y + Math.sin(a) * u * g); cx.lineTo(x + Math.cos(a) * o * g, y + Math.sin(a) * o * g); cx.arc(x, y, o * g, a, b); cx.lineTo(x + Math.cos(b) * u * g, y + Math.sin(b) * u * g); cx.arc(x, y, u * g, b, a, true); cx.closePath(); }
  };
  const male = (j = performance.now()) => {
    if (!cx || !W) return; const st = stoss && j - stoss < 170 ? Math.sin((j - stoss) * .11) * 3 * (1 - (j - stoss) / 170) : 0; cx.setTransform(Q, 0, 0, Q, 0, st * Q); cx.fillStyle = '#0d1411'; cx.fillRect(0, -9, W, H + 18); const g = K * cam.z, w = bild('dart-wand.webp'), G9 = g * .92;
    if (w.naturalWidth) { const [x, y] = ort(-400, -540), q = w.naturalWidth / 800; if (y > 0) cx.drawImage(w, 0, 0, w.naturalWidth, 4 * q, x, -9, 800 * g, y + 11); cx.drawImage(w, x, y, 800 * g, 1280 * g); }
    if (blitz) { const t = (j - blitz.t0) / 700; cx.globalCompositeOperation = 'lighter'; cx.fillStyle = `rgba(255,205,110,${.75 * (1 - t) ** 1.6})`; umriss(blitz.f, g); cx.fill(); cx.globalCompositeOperation = 'source-over'; }
    if (marke && !fremd(p()) && (frei || flug) && G.wurf.length < 3) { const s = .5 + .5 * Math.sin(j / 260), a = frei ? 1 : .35; cx.globalAlpha = a; umriss(marke, g); cx.fillStyle = `rgba(255,214,120,${.10 + .16 * s})`; cx.fill(); cx.lineJoin = 'round'; cx.lineWidth = 4.5; cx.strokeStyle = '#1a0f02cc'; cx.stroke(); cx.lineWidth = 2.2; cx.strokeStyle = '#ffd678'; cx.stroke(); cx.globalAlpha = 1; }
    for (const s of stecken) if (!s.ab) schatten(...ort(s.x, s.y), G9, s.d, .55);
    for (const s of stecken) { let [x, y] = ort(s.x, s.y); const t = s.ab ? Math.max(0, (j - s.ab) / 1000) : 0, z = s.t0 && j - s.t0 < 260 ? Math.sin((j - s.t0) * .07) * .10 * (1 - (j - s.t0) / 260) : 0; if (t > .7) continue; pfeil(s.f, 11, x + t * 40 * s.d, y + t * t * 1500 - t * 120, G9, s.d + z + t * s.d * 5); }
    cx.fillStyle = '#d9c08e'; for (const s of staub) { const t = (j - s.t0) / 700, [x, y] = ort(s.x + s.vx * t * .5, s.y + s.vy * t * .6 + 170 * t * t); cx.globalAlpha = 1 - t; cx.beginPath(); cx.arc(x, y, s.r * g, 0, 7); cx.fill(); } cx.globalAlpha = 1;
    // Tresen liegt näher am Auge und wandert beim Heranfahren schneller aus dem Bild
    const th = bild('dart-theke.webp'), hb = W * .6, tz = 1 + (cam.z - 1) * 1.5; if (th.naturalWidth) cx.drawImage(th, MX - W / 2 * tz - cam.x * K * 1.5 * (cam.z - 1), H + 26 - hb * tz + (cam.z - 1) * 210, W * tz, hb * tz);
    if (flug) {
      const t = Math.min(1, (j - flug.t0) / flug.ms), v = flug.sieg ? t : 1 - (1 - t) ** 1.6, [x, y] = ort(flug.x, flug.y), gr = K * 1.6 + (G9 - K * 1.6) * v, bei = u => [flug.hx + (x - flug.hx) * u, flug.hy + (y - flug.hy) * u - Math.sin(Math.PI * u) * 40, flug.d * u + (1 - u) * (Math.atan2(x - flug.hx, flug.hy - y) * .7)]; schatten(x, y + (1 - t) * 70 * g, G9, flug.d, .5 * t * t);
      for (const [u, a] of [[.10, .10], [.05, .2], [0, 1]]) if (v > u) { const [px, py, pa] = bei(v - u); pfeil(flug.f, Math.min(11, Math.floor(v * 12)), px, py, gr, pa, a); }
    } else if (hand.da) pfeil(farbe(), 0, MX + hand.x, HY + hand.y, K * 1.6, hand.a);
    if (frei && !zug && p().pfeile < 3 && hand.y < 20) for (let i = 0; i < 3; i++) { const u = (j / 1100 + i / 3) % 1, y = HY - 14 - u * 92; cx.globalAlpha = Math.sin(Math.PI * u); cx.lineCap = cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(MX - 15, y); cx.lineTo(MX, y - 13); cx.lineTo(MX + 15, y); cx.lineWidth = 8; cx.strokeStyle = '#120c05'; cx.stroke(); cx.lineWidth = 4; cx.strokeStyle = '#ffd678'; cx.stroke(); } cx.globalAlpha = 1;
    for (const s of schrift) { const t = (j - s.t0) / 1100, [x, y] = ort(s.x, s.y); wort(s.t, x, Math.max(140, y - 34 - 34 * t), s.g ? 42 : 32, Math.min(1, (1 - t) * 3), s.g ? '#ffd678' : '#fff3d9'); }
  };
  const wort = (t, x, y, gr, a, c) => { cx.globalAlpha = a; cx.font = `400 ${gr}px Siegerschrift, serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round'; cx.lineWidth = 7; cx.strokeStyle = '#120c05'; const b = cx.measureText(t).width / 2 + 8; x = Math.min(W - b, Math.max(b, x)); cx.strokeText(t, x, y); cx.fillStyle = c; cx.fillText(t, x, y); cx.globalAlpha = 1; };

  const sicht = () => { if (document.hidden) { if (zug) ab(); } else { los(); wecke(); } };
  return {
    // o: ich (Id), leute [{id, name, disc}], zu(), pfad(name), sieg(Gewinner, Verlierer) von einem Handy, zaehler(Kennung, Gewinner, Verlierer[]) vom Dartzähler, kennung(), liste() → [{p, s, n}], fern { tue(was, werte, gespeichert), text(Fehler) }
    offen(o) {
      O = o; el = document.createElement('div'); el.id = 'dt'; el.addEventListener('click', klick);
      wahl = { art: 'ueben', da: true, stufe: 1, handy: 'eins', gegen: null, start: 501, legs: 1, zl: [O.ich], namen: [], ein: 'pfeil', ...lies(KW) }; if (!andere().some(l => l.id === wahl.gegen)) wahl.gegen = andere()[0]?.id ?? null; wahl.zl = wahl.zl.filter(i => i.startsWith('x:') || O.leute.some(l => l.id === i));
      ['wand', 'theke', 'rot', 'blau', 'schatten'].forEach(n => bild(`dart-${n}.webp`)); menue(); addEventListener('resize', messe); document.addEventListener('visibilitychange', sicht); return el;
    },
    zurueck: () => !el || zurueck(),
    stand,
    // Knopf auf dem Plakat: 'weiter' ins laufende Spiel, 'an' nimmt die Einladung an
    los(v) { if (v === 'weiter' && V?.phase === 'spiel') fernlos(); else if (v === 'an' && V?.phase === 'offen' && V.b === O.ich) annehmen(); },
    // Muss die App gerade öfter nachfragen?
    eilig: () => !!(el && V && (V.phase === 'offen' || V.phase === 'spiel' && V[V.turn === 1 ? 'a' : 'b'] !== O.ich || V.phase === 'ende' && G?.nid === V.id)),
    weg() { ZL = null; halt(); removeEventListener('resize', messe); document.removeEventListener('visibilitychange', sicht); el = O = G = V = L = null; },
    kern: { treffer, mitte, weg, werte, ziel, botwurf, feld, zaehle, zufall, SUMMEN, ALLE, STUFEN, SCHWER, wisch: (...a) => wisch(...a), get G() { return G; }, get frei() { return frei; }, get marke() { return marke; }, set lage(l) { ({ H, K, MX, MY, HY } = l); marke = l.marke; }, get lage() { return { W, H, K, MX, MY, HY, cam }; }, tisch },
  };
})();
