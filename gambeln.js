'use strict';
// Casino: Eingang, Poker, Roulette, Blackjack, Slots, Shop und Garderobe (innen heißt alles gambeln). Regeln in gambeln-kern.js, Tische in gambeln-3d.js.
// Nach außen: offen({ ich, leute, zu, netz, stand }), stand(x), weg() und zurueck(). Chips, Karten und Zufall kommen vom Server (update-casino.sql).
// Ein Tisch liefert das Protokoll der Runde (log), hier wird es Ereignis für Ereignis nachgespielt.
const GAMBELN = (() => {
  const K = GBK, B = n => `gambeln-${n}.webp`, HAUS = '#haus';
  let O, R, runde = 0, L, D3 = null, welt = null;             // Optionen, Wurzel, Zähler zum Abbrechen, Stand, 3D-Teil, offener Tisch
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), ton = n => TON.play(n), z = n => n.toLocaleString('de-DE');
  const el = (h, zu) => { const t = document.createElement('template'); t.innerHTML = h.trim(); const e = t.content.firstElementChild; zu?.append(e); return e; };
  const $ = s => R?.querySelector(s), $$ = s => [...(R?.querySelectorAll(s) || [])];
  const wer = id => O.leute.find(x => x.id === id) || { id, name: 'Jemand', disc: '<span class="disc"></span>' }, gilt = x => x && x.bis > Date.now();
  const name = id => id === O.ich ? 'Du' : id === HAUS ? 'Herr Maß' : esc(gilt(L.spitz[id]) ? L.spitz[id].n : wer(id).name), traegt = id => L.traegt[id] || {};
  let probt = false;      // Anprobe im Shop zeigt die Ware, nicht den Admin-Look
  const amt = id => !probt && wer(id)?.titel || traegt(id).titel;
  const nam = id => !probt && wer(id)?.rot ? `<span class="adminname">${name(id)}</span>` : traegt(id).goldname ? `<span class="goldname">${name(id)}</span>` : name(id);
  const ist = (id, du, sonst) => id === O.ich ? 'Du ' + du : `${name(id)} ${sonst}`;
  const schlaf = ms => { const r = runde; return new Promise(ok => setTimeout(() => r === runde && ok(), ms * (T?.eile ? .02 : 1))); };   // endet nie, wenn man den Tisch verlässt
  const chips = n => `${z(n)} ${Math.abs(n) === 1 ? 'Chip' : 'Chips'}`, vor = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + z(Math.abs(n));
  const SVG = { zu: '<path d="M7 7l12 12M19 7L7 19"/>', zurueck: '<path d="M16 5l-8 8 8 8"/>', info: '<circle cx="13" cy="13" r="10"/><path d="M13 12v6M13 8v.1"/>' };
  const ic = n => `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round">${SVG[n]}</svg>`;
  const ZIER = '<svg class="g-zier" viewBox="0 0 120 14" aria-hidden="true"><path d="M0 7h44M76 7h44M60 1l6 6-6 6-6-6zM49 7l3-3 3 3-3 3zM65 7l3-3 3 3-3 3z" fill="currentColor" stroke="currentColor"/></svg>';

  // ---------- Stand vom Server ----------
  let T = null;                                                 // Verbindung zum offenen Tisch
  const spaeter = s => ({ bis: Date.now() + s * 1000 });
  const nehmen = x => {
    if (!x || (L && x.v < L.v)) return; const alt = L; L = { v: x.v, jack: x.jack, zug: x.zug, hab: x.hab, konto: x.konto, chips: {}, traegt: {}, fleck: {}, spitz: {}, licht: x.licht && { id: x.licht.id, ...spaeter(x.licht.rest) }, kaesten: x.kasten.filter(k => k.player === O.ich), tische: x.tische };
    for (const [id, p] of Object.entries(x.leute)) { L.chips[id] = p.c; L.traegt[id] = p.t; if (p.f) L.fleck[id] = spaeter(p.f); if (p.s) L.spitz[id] = { n: p.s, ...spaeter(p.sr) }; } L.kasten = L.kaesten.length;
    if (T || spielt === 2) { L.konto = alt.konto; L.zug = Math.max(L.zug, alt.zug); }      // am Tisch und solange die Walzen laufen, ändert sich die Anzeige erst, wenn man das Ergebnis gesehen hat
  };
  const hat = id => id === O.ich ? L.konto : L.chips[id] ?? 0;
  const setze = n => { L.konto = n; geld(); };
  let spielt = 0, amAutomaten = null;                              // 1 steht am Automaten, 2 die Walzen laufen
  const hinweis = t => { if (!R) return; $('.g-hinweis')?.remove(); const e = el(`<p class="g-hinweis" role="alert">${t}</p>`, R); setTimeout(() => e.remove(), 3600); };
  // Anfrage an den Server; geht sie schief, steht der Grund oben und es kommt null zurück
  const frag = async f => { try { return await f(); } catch (e) { hinweis(esc(O.netz.text(e))); return null; } };
  const frisch = async () => { const n = runde, x = await frag(O.netz.alle); if (!x || !R) return; nehmen(x); if (n === runde) nachStand(); };
  // Neuer Stand: der Eingang wird neu gezeichnet, sonst nur die Chips oben
  const nachStand = () => { if (spielt === 1 && R) return amAutomaten(); if (T || spielt || !R || $('.g-schleier')) return; if ($('.g-held')) { const y = $('.g-seite').scrollTop; foyer(); $('.g-seite').scrollTop = y; } else if (R.classList.contains('shop') || R.classList.contains('garderobe')) geld(); };

  // ---------- Verbindung zu einem Tisch ----------
  const RUNDE = new Error('neue Runde'), WEG = new Error('kein Platz mehr');
  const verbinden = sp => {
    const t = { sp, v: null, runde: 0, i: 0, eile: false, frist: 0, tot: false, an: null, knapp: null }; let wart = null, holt = false, zeit = 0;
    const platz = () => t.v?.sitze.find(x => x.id === O.ich);
    t.platz = platz; t.nr = () => t.v.runde * 1000 + t.v.log.length;
    t.nimm = x => { if (!x || t.tot || (t.v && x.v && x.v < t.v.v)) return; t.v = x; t.frist = x.rest == null ? 0 : Date.now() + x.rest * 1000; const f = wart; wart = null; f?.(); t.an?.(); balken(); };
    t.tue = async (was, arg = {}, nr = null) => { const x = await frag(() => O.netz.tue(sp, was, arg, nr)); t.nimm(x); return x; };
    t.takt = async () => { if (t.tot || holt) return; if (t.frist && Date.now() > t.frist + 700 && Date.now() - zeit > 2500 && platz()) { zeit = Date.now(); holt = true; try { t.nimm(await O.netz.tue(sp, 'zeit', {}, null)); } catch {} finally { holt = false; } return; } if (t.frist && t.knapp && t.frist - Date.now() < 2500) { const f = t.knapp; t.knapp = null; f(); } holt = true; try { t.nimm(await O.netz.tisch(sp, t.v ? t.v.v : -1)); } catch {} finally { holt = false; } };
    const warte = () => new Promise(ok => { wart = ok; });
    // Das nächste Ereignis dieser Runde. Ist die Runde weitergezogen, wird abgebrochen und neu aufgesetzt.
    t.naechstes = async () => { for (;;) { if (t.tot) await new Promise(() => {}); if (!platz()) throw WEG; if (t.v.runde !== t.runde || t.v.phase === 'lobby') throw RUNDE; if (t.i < t.v.log.length) { const e = t.v.log[t.i++]; if (t.i >= t.v.log.length) t.eile = false; welt && (welt.tempo = t.eile ? .02 : 1); return e; } await warte(); } };
    // Wartet auf eine Runde, in der man mitspielt, und liefert ihr erstes Ereignis
    t.neue = async () => { for (;;) { if (t.tot) await new Promise(() => {}); if (!platz() || t.v.phase === 'lobby') throw WEG; if (t.v.runde !== t.runde && !platz().wartet && t.v.log[0]?.t === 'start') { const erst = !t.runde; t.runde = t.v.runde; t.i = 1; t.eile = t.v.log.length > 2 && erst || t.v.log.length > 6; if (welt) welt.tempo = t.eile ? .02 : 1; return t.v.log[0]; } await warte(); } };
    // Chips vor dieser Runde: Was schon gesetzt oder ausgezahlt ist, wird herausgerechnet, damit die Anzeige nichts verrät
    t.vorher = () => { let n = t.v.chips, e = 0; for (const x of t.v.log) { if (x.id === O.ich && x.t === 'satz') e = x.n ?? Object.values(x.e).reduce((a, b) => a + b, 0); if (x.id === O.ich && (x.was === 'doppelt' || x.was === 'teilen')) e *= 2; if (x.g && !Array.isArray(x.g) && O.ich in x.g) return n - x.g[O.ich]; } return n + e; };
    t.zu = () => { t.tot = true; if (T === t) T = null; };
    return t;
  };
  // Balken, der zeigt, wie lange noch Zeit ist
  const balken = () => { const b = $('.g-frist'); if (!b) return; const rest = T?.frist ? T.frist - Date.now() : 0; b.hidden = rest <= 0 || (T.v.phase === 'pause' && !T.an); if (b.hidden) return; if (b.dataset.f !== String(Math.round(T.frist / 2000))) { b.dataset.f = Math.round(T.frist / 2000); b.dataset.g = rest; } const u = b.firstElementChild; u.style.width = Math.max(0, rest / Math.max(+b.dataset.g, rest) * 100) + '%'; b.classList.toggle('eng', rest < 8000); };
  const FRIST = '<i class="g-frist" hidden><u></u></i>';
  let takt = null, uhrtakt = null;
  // Aufstehen: der Server bucht zurück, danach kommt der neue Stand
  const gehen = async () => { const t = T; if (!t) return foyer(); T = null; t.tot = true; foyer(); const x = await frag(() => O.netz.tue(t.sp, 'weg', {}, null)); if (!x) await frag(() => O.netz.tue(t.sp, 'weg', {}, null)); await frisch(); };
  // Der Platz ist weg oder die anderen sind weg
  const vorbei = async sp => { const t = T, allein = t.platz(), pl = allein && t.v.phase === 'lobby'; T = null; t.tot = true; if (pl) await frag(() => O.netz.tue(sp, 'weg', {}, null)); foyer(); const x = await frag(O.netz.alle); nehmen(x); if (!R || !$('.g-held')) return; nachStand(); if (!hat(O.ich)) return pleite(); if (sp === 'solo') return; blatt(`<img class="g-ding" src="${B('figur-freut')}" alt=""><h2>${pl ? 'Du sitzt allein am Tisch' : 'Du bist aufgestanden'}</h2><p>${pl ? 'Die anderen sind gegangen oder pleite.' : 'Du hast eine Weile nicht reagiert. Deine Chips sind wieder auf deinem Konto.'}</p><button class="g-los" data-a="tisch" data-w="${sp}">Wieder hinsetzen</button><button class="g-still" data-a="zublatt">Schließen</button>`, 'kurz'); };
  // Pause zwischen zwei Runden: weiter geht es, wenn alle bereit sind oder die Zeit um ist
  const pause = async (fuss, text, kann = true) => {
    let da = T.platz()?.bereit; const t = T, nr = t.runde;
    const mal = () => { if (T !== t || t.v.runde !== nr) return; const fehlt = t.v.sitze.filter(x => !x.wartet && !x.bereit && x.id !== O.ich).map(x => name(x.id)); fuss.innerHTML = da ? `<p class="g-hand">${text}</p><p class="g-warten">${fehlt.length ? `Warten auf ${fehlt.length > 2 ? `${fehlt[0]} und ${fehlt.length - 1} andere` : fehlt.join(' und ')}` : 'Gleich geht es weiter'}</p>` : `<p class="g-hand">${text}</p><div class="g-tasten"><button data-t="weg">Aufstehen</button>${kann ? '<button data-t="ok" class="gold">Nächste Runde</button>' : ''}</div>`; };
    mal(); t.an = mal; zurueckTun = gehen;
    fuss.onclick = async e => { const x = e.target.closest('button')?.dataset.t; if (!x || da) return; $('.g-ruf')?.remove(); if (x === 'weg') { fuss.onclick = null; return kann ? gehen() : (await gehen(), $('.g-held') && !hat(O.ich) && !$('.g-schleier') && pleite()); } da = true; mal(); if (!await t.tue('bereit', {}, nr)) { da = false; mal(); } };
    const st = await t.neue().finally(() => { t.an = null; fuss.onclick = null; }); $('.g-ruf')?.remove(); return st;
  };

  let gezeigt = null, amTisch = 0;                              // Chips, die gerade vor mir auf dem Pokertisch liegen, zählen oben mit
  const geld = () => { if (!R) return; const ziel = hat(O.ich) + amTisch, a = gezeigt ?? ziel; gezeigt = ziel; for (const b of $$('.g-geld b')) { if (a === ziel || ruhig) { b.textContent = z(ziel); continue; } const t0 = performance.now(), lauf = t => { if (gezeigt !== ziel) return; const p = Math.max(0, Math.min(1, (t - t0) / 700)); b.textContent = z(Math.round(a + (ziel - a) * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(lauf); }; requestAnimationFrame(lauf); b.parentElement.classList.remove('hoch', 'runter'); void b.offsetWidth; b.parentElement.classList.add(ziel > a ? 'hoch' : 'runter'); } };
  const erster = () => { const j = new Date(); return new Date(j.getFullYear(), j.getMonth() + 1, 1).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }); };

  // ---------- Bausteine ----------
  const kopf = (id, k = '', an = null) => { if (id === HAUS) return `<span class="g-kopf haus ${k}"><img src="${B('figur-normal')}" alt=""></span>`; const t = { ...traegt(id), ...an }, f = an?.fleck ?? gilt(L.fleck[id]); return `<span class="g-kopf ${k} ${t.rahmen ? 'r-' + t.rahmen : ''}">${wer(id).disc}${t.rahmen === 'feuer' ? `<img class="fl a" src="${B('feuer1')}" alt=""><img class="fl b" src="${B('feuer2')}" alt="">` : ['gold', 'neon'].includes(t.rahmen) ? '' : K.ring(t.rahmen)}${t.kopf ? `<img class="hut ${t.kopf}" src="${B(t.kopf)}" alt="">` : ''}${f ? `<img class="fleck" src="${B('klecks')}" alt="">` : ''}</span>`; };
  const muenze = n => B('chip' + [1000, 500, 100, 50, 25, 10, 5, 1].find(s => n >= s));
  const lage = e => { const a = e.getBoundingClientRect(), b = R.getBoundingClientRect(); return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2]; };
  const flieg = (von, nach, n = 5, s = 10) => {
    if (!von || !nach || ruhig) return Promise.resolve(); const [x, y] = lage(von), [u, v] = lage(nach); ton('gbchip');
    return Promise.all(Array.from({ length: Math.min(n, 9) }, (_, i) => { const b = el(`<img class="g-flug" src="${B('chip' + s)}" alt="">`, R), q = (Math.random() - .5) * 60; return b.animate([{ transform: `translate(${x}px,${y}px) scale(.8)` }, { transform: `translate(${(x + u) / 2 + q}px,${(y + v) / 2 - 40}px) scale(1.15) rotate(${q * 4}deg)`, offset: .5 }, { transform: `translate(${u}px,${v}px) scale(.7) rotate(${q * 8}deg)` }], { duration: 480, delay: i * 45, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' }).finished.then(() => b.remove()); })).then(() => ton('gbchip'));
  };
  const regen = (n = 34) => { if (ruhig || !R) return; const h = R.clientHeight, w = R.clientWidth; for (let i = 0; i < n; i++) { const b = el(`<img class="g-flug regen" src="${B('chip' + K.wahl([1, 5, 10, 25, 50, 100, 500]))}" alt="">`, R), x = Math.random() * w, k = .4 + Math.random() * .9; b.animate([{ transform: `translate(${x}px,-60px) scale(${k}) rotate3d(1,.4,.2,0deg)` }, { transform: `translate(${x + (Math.random() - .5) * 120}px,${h + 60}px) scale(${k}) rotate3d(1,.4,.2,${900 + Math.random() * 900}deg)` }], { duration: 1500 + Math.random() * 1300, delay: Math.random() * 900, easing: 'cubic-bezier(.35,0,.8,.7)', fill: 'both' }).finished.then(() => b.remove()); } };
  const ruf = (gross, klein = '', art = '') => { $('.g-ruf')?.remove(); const r = el(`<div class="g-ruf ${art}" role="status"><i></i><b>${gross}</b>${klein ? `<span>${klein}</span>` : ''}</div>`, R); setTimeout(() => r.classList.add('weg'), art.includes('riesig') ? 4200 : 2500); setTimeout(() => r.remove(), art.includes('riesig') ? 4600 : 2900); };
  const sage = t => { const m = $('.g-ansage'); if (m) { m.innerHTML = t; m.classList.remove('neu'); void m.offsetWidth; m.classList.add('neu'); } };
  const zublatt = () => $$('.g-schleier').forEach(x => { x.weg?.(); x.remove(); });
  const blatt = (h, k = '') => { zublatt(); const b = el(`<div class="g-schleier"><section class="g-blatt ${k}" role="dialog" aria-modal="true">${h}</section></div>`, R); b.addEventListener('click', e => { if (e.target === b && !b.dataset.fest) zublatt(); }); return b; };
  const oben = (titel = '', rechts = '') => `<header class="g-oben"><button class="g-rund" data-a="zurueck" aria-label="Zurück">${ic('zurueck')}</button><span class="g-geld"><img src="${B('chip100')}" alt="Deine Chips"><b>${z(hat(O.ich))}</b></span>${titel ? `<span class="g-titel">${titel}</span>` : ''}${rechts}</header>`;
  let zurueckTun = null, waechter = null, mass = null;
  const seite = (h, k) => { runde++; zublatt(); welt?.ende(); welt = null; mass = null; waechter?.disconnect(); amTisch = 0; spielt = 0; $$('.g-flug,.g-ruf,.g-zu,.g-papier').forEach(x => x.remove()); R.className = k; $('.g-seite').innerHTML = h; $('.g-seite').scrollTop = 0; };

  // ---------- Eingang ----------
  const SPIELE = {
    poker: { n: 'Poker', bis: 6, wer: '2 bis 6 Leute',
      regeln: ['Jeder bekommt zwei Karten, fünf liegen für alle in der Mitte. Die besten fünf aus sieben gewinnen den Pott.', 'Du sitzt mit allen deinen Chips am Tisch und kannst jederzeit alles setzen. Beim Aufstehen nimmst du mit, was übrig ist.', 'Reihenfolge: Straight Flush, Vierling, Full House, Flush, Straße, Drilling, zwei Paare, Paar, höchste Karte.', 'Das Haus nimmt sich 10 Prozent von jedem Pott ab 10 Chips.', 'Los geht es mit Blinds von 1 und 2, nach je fünf Runden steigen sie.'] },
    roulette: { n: 'Roulette', bis: 6, wer: '2 bis 6 Leute',
      regeln: ['Alle setzen gegen Herrn Maß, so viel sie wollen und auf so viele Felder, wie sie wollen.', 'Eine Zahl zahlt 35 zu 1, Dutzend und Reihe 2 zu 1, Farbe, gerade und halb 1 zu 1.', 'Es gibt 39 Fächer: 1 bis 36, dazu 0, 00 und den Krug.', 'Bei 0 und 00 gewinnt nur, wer genau darauf gesetzt hat. Beim Krug bekommt Herr Maß alles.'] },
    black: { n: 'Blackjack', bis: 4, wer: 'Ab 1 Person',
      regeln: ['Du spielst gegen Herrn Maß, allein oder mit bis zu drei anderen am Tisch. Setzen kannst du, so viel du willst.', 'Komm näher an 21 als er, aber nicht darüber. Bilder zählen 10, das Ass 1 oder 11.', 'Bei Gleichstand bekommst du deinen Einsatz zurück.', 'Ass und Zehnerkarte sind ein Blackjack und zahlen 6 zu 5.', 'Verdoppeln geht nur mit 10 oder 11: doppelter Einsatz und genau eine Karte.', 'Splitten geht mit zwei gleichwertigen Startkarten: Du spielst zwei Stapel nacheinander, der zweite bekommt denselben Einsatz. 21 zahlt dort 1 zu 1.', 'Herr Maß zieht bis 16 und auch bei 17 mit einem Ass, das als 11 zählt.'] },
    slots: { n: 'Slots', bis: 1, wer: 'Nur allein',
      regeln: ['Du spielst allein gegen den Automaten. Tipp so viele Chips zusammen, wie du willst, und zieh.', 'Drei gleiche Bilder auf einer der fünf Linien zahlen: drei quer, zwei schräg.', `Drei Sieben zahlen den 100-fachen Einsatz. Ab ${K.JACKAB} Chips Einsatz gibt es den Jackpot dazu.`, 'Auf Dauer gewinnt der Automat. Er gibt ungefähr 80 von 100 Chips zurück.'] },
  };
  const fort = () => Math.min(100, hat(O.ich) / K.KASTEN * 100);
  const setzbreite = () => $$('[data-p]').forEach(u => { u.style.width = u.dataset.p + '%'; });
  const zeile = (id, platz) => `<div class="${id === O.ich ? 'g_ich' : ''}"><i>${platz}</i>${kopf(id)}<span class="wen">${nam(id)}${amt(id) ? `<small>${esc(amt(id))}</small>` : ''}</span><b>${z(punkte(id))}</b></div>`;
  const punkte = id => L.chips[id] ?? 100;                      // mit den Chips, die gerade auf dem Pokertisch liegen
  const rampe = id => `<section class="g-rampe"><i></i>${kopf(id, 'riese')}<b>${nam(id)}</b><span>steht im Rampenlicht</span></section>`;
  const foyer = () => {
    const tisch = k => { const t = L.tische[k], da = (t?.da || []).filter(id => id !== O.ich || t.phase !== 'lobby'); return da.length ? `<em>${da.slice(0, 3).map(id => kopf(id)).join('')}<i>${da.includes(O.ich) ? 'weiter' : t.phase === 'lobby' ? da.length > 1 ? 'warten' : 'wartet' : da.length > 1 ? 'spielen' : 'spielt'}</i></em>` : ''; }, rang = [...O.leute].sort((a, b) => punkte(b.id) - punkte(a.id)), zeug = Object.keys(L.hab).length + L.kasten, lic = gilt(L.licht) ? L.licht.id : null;
    seite(`<div class="g-held"><img src="${B('held')}" alt="Casino"></div>${lic ? rampe(lic) : ''}
      <section class="g-konto"><span>Deine Chips</span><b class="g-geld gross"><b>${z(hat(O.ich))}</b></b>${ZIER}<p>100 neue am ${erster()}</p></section>
      <div class="g-kacheln">${Object.entries(SPIELE).map(([k, s]) => `<button data-a="tisch" data-w="${k}"><img src="${B('kachel-' + k)}" alt=""><b>${s.n}</b><span>${s.wer}</span>${tisch(k)}</button>`).join('')}</div>
      <button class="g-werbung" data-a="shop"><img src="${B('kasten')}" alt=""><span class="g-siegel">Gratis</span><b>Kasten Bier</b><span>${hat(O.ich) >= K.KASTEN ? 'Er gehört dir. Hol ihn dir ab!' : `Geschenkt für ${z(K.KASTEN)} Chips`}</span><i class="g-balken"><u data-p="${Math.max(2, fort())}"></u></i><small>${z(hat(O.ich))} von ${z(K.KASTEN)}</small></button>
      <div class="g-zwei"><button data-a="shop"><img src="${B('krone')}" alt=""><b>Shop</b><span>Für dein Bild und mehr</span></button><button data-a="garderobe">${kopf(O.ich, 'riese')}<b>Garderobe</b><span>${zeug ? `${zeug} ${zeug === 1 ? 'Sache' : 'Sachen'}` : 'Noch leer'}</span></button></div>
      <section class="g-reich"><h3>Die Reichsten</h3>${ZIER}${rang.map((x, i) => zeile(x.id, i + 1)).join('')}</section>
      <p class="g-klein mitte">Chips sind Spielgeld. Man kann sie nicht für echtes Geld kaufen und nicht auszahlen lassen.</p>`, 'foyer');
    setzbreite(); R.append(el(`<button class="g-rund g-zu" data-a="zu" aria-label="Schließen">${ic('zu')}</button>`)); zurueckTun = null; gezeigt = hat(O.ich);
  };

  // ---------- Hinsetzen ----------
  const hinsetzen = async k => {
    if (k === 'slots') return hat(O.ich) ? tischSlots() : pleite(); const s = SPIELE[k], drin = L.tische[k]?.da.includes(O.ich); if (!hat(O.ich) && !drin && !L.tische['solo-' + O.ich]) return punkte(O.ich) ? hinweis('Deine Chips liegen noch auf dem Pokertisch') : pleite();
    runde++; let allein = k === 'black' && !drin && !L.tische.black?.da.length, sitzt = false, t = null; const n0 = runde;
    const b = blatt(`<img class="g-bb" src="${B('kachel-' + k)}" alt=""><h2>${s.n}</h2><p class="g-klein">${s.regeln[k === 'poker' ? 1 : 0]} <button class="g-link" data-a="regeln" data-w="${k}">Alle Regeln</button></p>
      ${k === 'black' ? '<div class="g-wahl zwei"><button data-solo="1"><b>Allein</b>gegen Herrn Maß</button><button data-solo="0"><b>Zusammen</b>mit deinen Leuten</button></div>' : ''}
      <div class="am-tisch"><h3>Am Tisch</h3><div class="g-warte"></div><p class="g-klein mitte was"></p></div><button class="g-los" data-los disabled>Moment</button>`);
    const los = b.querySelector('[data-los]'), da = () => t?.v?.sitze || [];
    const malen = () => {
      if (!b.isConnected) return; for (const x of b.querySelectorAll('[data-solo]')) x.setAttribute('aria-pressed', !!+x.dataset.solo === allein); b.querySelector('.am-tisch').hidden = allein; if (allein) { los.disabled = false; los.textContent = 'Allein spielen'; return; }
      const l = da(), lobby = t?.v?.phase === 'lobby', chef = l[0]?.id === O.ich, lange = t?.v?.alt > 20; const h = Array.from({ length: s.bis }, (_, i) => l[i] ? `<span>${kopf(l[i].id)}${nam(l[i].id)}</span>` : '<span class="leer"><i></i>frei</span>').join(''), w = b.querySelector('.g-warte'); if (w.dataset.h !== h) { w.innerHTML = h; w.dataset.h = h; }
      b.querySelector('.was').textContent = !sitzt ? '' : l.length < 2 ? 'Die anderen sehen im Casino, dass du wartest. Lass das Fenster offen.' : '';
      los.disabled = !sitzt || !lobby || l.length < 2 || !(chef || lange); los.textContent = !sitzt ? 'Moment' : !lobby ? 'Du spielst ab der nächsten Runde mit' : l.length < 2 ? 'Warten auf Mitspieler' : chef || lange ? `Losspielen mit ${l.length} Leuten` : `${name(l[0].id)} startet gleich`;
    };
    const ab = () => { b.weg = null; const v = t; t = null; T = v; v.an = null; ton('gbkarte'); ({ poker: tischPoker, roulette: tischRoulette, black: tischBlack })[k](v); };
    const platz = async () => {      // hinsetzen und warten, bis die Runde beginnt
      const v = t = verbinden(k); let anz = 0; malen(); v.an = () => { if (t !== v || !b.isConnected) return; if (v.v.sitze.length > anz && anz) ton('gbchip'); anz = v.v.sitze.length; const p = v.platz(); if (sitzt && !p) { zublatt(); hinweis('Du bist aufgestanden'); return; } if (p && !p.wartet && v.v.phase !== 'lobby') return ab(); malen(); };
      const x = await frag(() => O.netz.tue(k, 'platz', {}, null)); if (t !== v) { if (x) O.netz.tue(k, 'weg', {}, null).catch(() => {}); return; } if (!x) { zublatt(); return; } sitzt = true; ton('gbchip'); v.nimm(x);
    };
    const auf = () => { const v = t; t = null; const s0 = sitzt; sitzt = false; if (v) { v.tot = true; if (s0) O.netz.tue(k, 'weg', {}, null).catch(() => {}).then(frisch); } };
    b.weg = auf; b.takt = () => t?.takt();
    b.addEventListener('click', async e => { const a = e.target.closest('[data-solo]'); if (a) { const n = !!+a.dataset.solo; if (n === allein) return; allein = n; ton('gbchip'); allein ? auf() : platz(); malen(); }
      if (e.target.closest('[data-los]') && !los.disabled) { los.disabled = true; if (!allein) { await t?.tue('los'); malen(); return; } los.textContent = 'Moment'; const v = verbinden('solo'), x = await v.tue('platz'); if (!b.isConnected || n0 !== runde) { if (x) O.netz.tue('solo', 'weg', {}, null).catch(() => {}); return; } if (!x) return malen(); b.weg = null; T = v; tischBlack(v); } });
    malen(); if (!allein) platz(); ton('gbkarte'); dreid().catch(() => { D3 = null; });
  };
  const slotTafel = () => `<table class="g-tafel"><tr><th>Drei gleiche</th><th>zahlen</th></tr>${Object.entries(K.SYMBOL).reverse().map(([k, v]) => `<tr><td><img src="${B(k)}" alt="${v[0]}">${v[0]}</td><td>${v[1]}× Einsatz${k === 'sieben' ? ' + Jackpot' : ''}</td></tr>`).join('')}</table>`;
  const regeln = k => blatt(`<h2>${SPIELE[k].n}</h2>${ZIER}<ul class="g-regeln">${SPIELE[k].regeln.map(t => `<li>${t}</li>`).join('')}</ul>${k === 'slots' ? slotTafel() : ''}<button class="g-los" data-a="zublatt">Alles klar</button>`, 'rg');
  const aufstehen = (text, ja) => { const b = blatt(`<h2>Aufstehen?</h2><p>${text}</p><button class="g-los" data-a="zublatt">Sitzen bleiben</button><button class="g-still" data-ja>Aufstehen</button>`, 'kurz'); b.querySelector('[data-ja]').onclick = () => ja(); };
  const infoknopf = k => `<button class="g-rund g-info" data-a="regeln" data-w="${k}" aria-label="Regeln">${ic('info')}</button>`;
  const pleite = () => blatt(`<img class="g-ding" src="${B('figur-lacht')}" alt=""><h2>Du bist pleite</h2><p>Herr Maß bedankt sich. Am ${erster()} bekommst du 100 neue Chips.</p><button class="g-los" data-a="zublatt">Mist</button>`, 'kurz');
  // Chips zum Setzen. „Alles“ setzt, was noch da ist.
  const sorten = hab => hab >= 1000 ? [1, 10, 100, 500, 1000] : hab >= 250 ? [1, 5, 25, 100, 500] : [1, 5, 10, 25, 100];
  const muenzen = (hab, rest, wahl) => `<div class="g-muenzen">${sorten(hab).map(m => `<button data-m="${m}" ${wahl != null ? `aria-pressed="${m === wahl}"` : ''} ${m > rest ? 'disabled' : ''} aria-label="${m} Chips"><img src="${B('chip' + m)}" alt=""></button>`).join('')}<button class="alles" data-m="alles" ${wahl != null ? `aria-pressed="${wahl === 'alles'}"` : ''} ${rest < 1 ? 'disabled' : ''}>Alles</button></div>`;

  // ---------- 3D-Tisch aufstellen ----------
  const dreid = () => D3 ||= import('./gambeln-3d.js?v=90').then(async m => { await m.laden(); return m; });
  const rundum = (a, b, y = .1) => Array.from({ length: 24 }, (_, i) => [a * Math.cos(i / 12 * Math.PI), y, b * Math.sin(i / 12 * Math.PI)]);
  const raum = k => `<div class="g-welt"><img class="raum" src="${B('raum-' + k)}" alt=""><div class="g-licht"></div><div class="g-herr"><img src="${B('figur-normal')}" alt=""></div><div class="g-marken"></div></div>`;
  const herr = (pose, ms = 2600) => { const i = $('.g-herr img'); if (!i) return; i.src = B('figur-' + pose); i.classList.remove('hopp'); void i.offsetWidth; i.classList.add('hopp'); if (pose !== 'normal') { const r = runde; setTimeout(() => r === runde && $('.g-herr img')?.src.includes(pose) && herr('normal'), ms); } };
  let goldtisch = false;
  const aufstellen = async (k, da) => {
    goldtisch = da.some(id => traegt(id).karten);
    const r = runde; let m; try { m = await dreid(); } catch { if (r === runde) { D3 = null; gehen(); blatt('<h2>Der Tisch lädt nicht</h2><p>Prüf dein Netz und versuch es noch mal.</p><button class="g-los" data-a="zublatt">Okay</button>', 'kurz'); } return null; } if (r !== runde) return null;
    try { welt = m.buehne($('.g-welt'), $('.g-feld'), k, !!goldtisch); } catch { gehen(); blatt('<h2>Dein Gerät schafft das nicht</h2><p>Für die Tische braucht der Browser 3D-Grafik.</p><button class="g-los" data-a="zublatt">Okay</button>', 'kurz'); return null; }
    const w = welt, V = w.V; $('.g-welt').classList.add('da');
    if (k !== 'roulette') { const f = $('.g-feld'), hoch = Math.max(1.35, Math.min(3, (f.clientHeight / f.clientWidth - .85) * 4.6)), h = $('.g-herr'), fuss = V(0, -.1, -(w.Bz + .62)), kopfp = V(0, hoch, -(w.Bz + .62)), steil = hoch > 2 ? 1.12 : 1.0; w.marke(h, { f() { const [x, y] = w.zeige(fuss), o = w.zeige(kopfp)[1]; h.style.transform = `translate(${x}px,${y}px)`; h.style.setProperty('--hh', Math.max(40, y - o) + 'px'); } });
      const halt = [...rundum(w.A + .3, w.Bz + .5), [0, hoch * .96, -(w.Bz + .6)]].map(p => V(...p)); const sicht = { winkel: steil, ziel: V(0, 0, 0), halt }; w.kamera({ winkel: .62, ziel: V(0, 0, 0), halt }); w.kamera(sicht, 1100); }
    return w;
  };
  const marke = (h, x, y, zz) => { const e = el(h, $('.g-marken')); welt.marke(e, welt.V(x, y, zz)); return e; };

  // ---------- Poker ----------
  const PLATZ = { 1: [[-1.75, -1.95]], 2: [[-1.95, -1.6], [1.95, -1.6]], 3: [[-2.12, 1.7], [-1.8, -1.85], [1.95, -1.6]], 4: [[-2.12, 1.7], [-1.8, -1.85], [1.8, -1.85], [2.12, 1.7]], 5: [[-2.12, 1.7], [-2.2, -1.05], [-1.2, -2.55], [1.3, -2.5], [2.2, -1.05]] };
  const tischPoker = async t => {
    seite(`${raum('poker')}${oben('', infoknopf('poker'))}<div class="g-feld"></div><p class="g-ansage" role="status"></p>${FRIST}<footer class="g-unten"></footer>`, 'g_tisch poker');
    const r = runde, fuss = $('.g-unten'); let sitze = [], p = null, laeuft = false;
    zurueckTun = gehen; fuss.innerHTML = '<p class="g-warten">Der Tisch wird gedeckt</p>'; let st; try { st = await t.neue(); } catch { return vorbei('poker'); } setze(t.v.chips);
    const w = await aufstellen('poker', st.s.map(x => x.id)); if (!w) return; const V = w.V; w.tempo = t.eile ? .02 : 1; const auf = () => { const ich = p?.s.find(x => x.id === O.ich); laeuft && ich && !ich.raus ? aufstehen(`Du nimmst ${chips(ich.stack)} mit. Was schon im Pott liegt, ist weg.`, gehen) : gehen(); };
    let S = {}, brett = [], pottl; const pott = w.haufen(V(0, .01, -1.15), 7), geberk = el('<i class="g-geber">D</i>', $('.g-marken'));
    const aufbau = () => {
      for (const s of Object.values(S)) { s.karten.forEach(k => k.weg()); s.satz.weg(); w.ohne(s.e); w.ohne(s.b); s.e.remove(); s.b.remove(); } for (const k of brett) k.weg(); brett = []; pott.weg(); S = {}; if (pottl) { w.ohne(pottl); pottl.remove(); } pottl = marke('<b class="g-betrag pott"></b>', 0, .1, -.66);
      const i0 = sitze.findIndex(x => x.id === O.ich), n = sitze.length - 1;
      sitze.forEach((s, i) => { const j = (i - i0 + sitze.length) % sitze.length, [x, y] = j ? PLATZ[n][j - 1] : [0, 2.5], ich = !j; const bx = ich ? -1.15 : x * .56, bz = ich ? 1.55 : y * .5 + (y < 0 ? -.18 : .12);
        S[s.id] = { x, z: y, ich, karten: [], satz: w.haufen(V(bx, .01, bz), 6), b: marke('<b class="g-betrag"></b>', bx, .05, bz + .38), e: marke(`<div class="g-sitz ${ich ? 'g_ich' : x < -1.9 ? 'links' : x > 1.9 ? 'rechts' : ''}">${ich ? '' : kopf(s.id)}<span>${ich ? '' : `<b>${nam(s.id)}</b>`}<u></u></span><i class="tat"></i></div>`, ich ? 0 : x * 1.06, .1, ich ? 3.42 : y + .42) }; });
    };
    const kartenort = (s, i) => s.ich ? [V(-.44 + i * .88, .62 + i * .02, 2.32), { r: [.72, i ? -.05 : .05, 0], s: 1.32 }] : [V(s.x * .93 + (i - .5) * .34, .03 + i * .03, s.z - .28), { r: [0, (i ? -.12 : .12) - s.x * .05, 0], s: .74 }];
    const zeig = (dran = null) => {
      for (const x of p.s) { const s = S[x.id]; s.e.classList.toggle('raus', x.raus); s.e.classList.toggle('dran', x === dran); s.e.querySelector('u').textContent = z(x.stack); if (s.ich && amTisch !== x.stack) { amTisch = x.stack; geld(); } s.e.querySelector('.tat').textContent = x.tat; if (s.satz.n !== x.einsatz) s.satz.setz(x.einsatz, V(s.x, .2, s.z)); s.b.textContent = x.einsatz ? z(x.einsatz) : ''; if (x.raus && s.karten.length && !s.ich) { for (const k of s.karten.splice(0)) k.nach(V(0, .05, -2.3), { zu: true, ms: 350, s: .7 }).then(() => k.weg()); } if (x.raus && s.ich) s.karten.forEach(k => k.dunkel(1)); }
      const liegt = p.pott - p.s.reduce((a, x) => a + x.einsatz, 0); pottl.textContent = liegt ? `Pott ${z(liegt)}` : ''; const ich = p.s.find(x => x.id === O.ich); if (ich?.karten.length && !ich.raus) fuss.dataset.hand = K.blatt([...ich.karten, ...p.tisch]).name; else delete fuss.dataset.hand;
    };
    const einsammeln = async () => { const l = p.s.filter(x => S[x.id].satz.n); if (l.length) { ton('gbchip'); await Promise.race([Promise.all(l.map(x => { S[x.id].b.textContent = ''; return S[x.id].satz.zu(pott.ort, 420); })), schlaf(1300)]); } };
    const ruhe = t => { fuss.innerHTML = `<p class="g-hand">${fuss.dataset.hand ? `Du hast: <b>${fuss.dataset.hand}</b>` : ''}</p><p class="g-warten">${t}</p>`; };
    const frage = x => {
      const n = p.mit(x), max = x.stack + x.einsatz, min = p.mindest(x), kann = max > p.hoch; let auf = min;
      const menue = () => { fuss.innerHTML = `<p class="g-hand">Du hast: <b>${fuss.dataset.hand}</b></p><div class="g-tasten"><button data-t="pass">Passen</button><button data-t="mit" class="gut">${n ? (n === x.stack ? `All-in ${z(n)}` : `Mitgehen ${z(n)}`) : 'Schieben'}</button>${kann ? `<button data-t="mehr" class="gold">${p.hoch ? 'Erhöhen' : 'Setzen'}</button>` : ''}</div>`; };
      const mehr = () => { const topf = p.pott + n, l = [['Minimum', min], ['½ Pott', p.hoch + Math.round(topf / 2)], ['Pott', p.hoch + topf], ['All-in', max]].map(([t, v]) => [t, Math.max(min, Math.min(max, v))]);
        fuss.innerHTML = `<div class="g-schnell">${l.map(([t, v]) => `<button data-v="${v}">${t}</button>`).join('')}</div><div class="g-regler"><input type="range" min="${min}" max="${max}" value="${auf}" aria-label="Einsatz"><output>${z(auf)}</output></div><div class="g-tasten"><button data-t="doch">Zurück</button><button data-t="auf" class="gold">${p.hoch ? 'Erhöhen auf' : 'Setzen:'} <b>${z(auf)}</b></button></div>`;
        const re = fuss.querySelector('input'), an = () => { auf = +re.value; fuss.querySelector('output').textContent = z(auf); fuss.querySelector('[data-t=auf] b').textContent = z(auf); re.style.setProperty('--p', (max === min ? 100 : (auf - min) / (max - min) * 100) + '%'); }; re.oninput = an; an(); };
      menue(); navigator.vibrate?.(30);
      fuss.onclick = e => { const b = e.target.closest('button'); if (!b || !fuss.onclick) return; const t = b.dataset.t; if (b.dataset.v) { const re = fuss.querySelector('input'); re.value = b.dataset.v; re.oninput(); ton('gbchip'); return; } if (t === 'mehr') return mehr(); if (t === 'doch') return menue(); fuss.onclick = null; $$('.g-tasten button').forEach(b => { b.disabled = true; }); const nr = T.nr(); T.tue('tat', { art: t, auf }, nr).then(() => { if (r === runde && T?.nr() === nr) frage(x); }); };
    };
    for (;;) try {
      if (r !== runde) return; zurueckTun = auf; sitze = st.s; pott.setz(0); aufbau(); setze(t.v.chips);
      p = new K.Poker(sitze, st.sb, st.geber); for (const x of p.s) x.karten = x.id === O.ich ? t.v.hand : [null, null]; laeuft = true; if (st.steigt) { ruf('Blinds steigen', `Jetzt ${p.sb} und ${p.bb}`); ton('gbzahl'); await schlaf(1500); }
      { const g = S[p.s[p.geber].id]; w.marke(geberk, g.ich ? V(1.25, .1, 3.3) : V(g.x * .72, .05, g.z + .1)); } sage(`Blinds ${p.sb} und ${p.bb}`); ruhe('Karten werden gegeben'); herr('freut', 1500);
      const wege = []; for (let i = 0; i < 2; i++) p.s.forEach((x, j) => { const s = S[x.id], k = w.karte(), q = i * p.s.length + j, [o, a] = kartenort(s, i); if (s.ich && x.karten[i] != null) k.zeig(x.karten[i]); s.karten.push(k); wege.push(k.nach(o, { ...a, zu: true, warte: q * 95, ms: 460, hoch: 1 })); setTimeout(() => r === runde && ton('gbkarte'), q * 95); });
      zeig(); await Promise.race([Promise.all(wege), schlaf(4000)]); if (r !== runde) return; S[O.ich].karten.forEach((k, i) => setTimeout(() => r === runde && k.auf(), i * 130)); ton('gbflip'); zeig(); await schlaf(600);
      let was = p.weiter(); while (was !== 'ende') {
        if (was === 'karten') {
          const e = await t.naechstes(); if (e.t !== 'karten') continue; p.tisch.splice(-e.k.length, e.k.length, ...e.k); await einsammeln(); if (r !== runde) return; zeig(); const liegt = p.pott; pott.setz(liegt); const neu = p.tisch.slice(brett.length).map(c => { const k = w.karte(), i = brett.length; k.zeig(c); brett.push(k); return [k, i]; });
          await Promise.race([Promise.all(neu.map(([k, i], j) => k.nach(V(-1.72 + i * .86, .02, .3), { zu: true, warte: j * 110, s: 1.12, hoch: .9 }))), schlaf(2500)]); if (r !== runde) return; for (const [k] of neu) { k.auf(); ton('gbflip'); await schlaf(210); } zeig(); await schlaf(p.aktiv.filter(x => x.stack > 0).length < 2 ? 1200 : 420); was = p.weiter(); continue;
        }
        const x = p.s[p.zug]; zeig(x); const vorher = x.einsatz; if (x.id === O.ich) { sage(p.mit(x) ? `Du bist dran, ${z(p.mit(x))} zum Mitgehen` : 'Du bist dran'); if (!t.eile) frage(x); } else { sage(`${name(x.id)} ist dran`); ruhe(`${name(x.id)} überlegt`); }
        const e = await t.naechstes(); if (r !== runde) return; if (e.t === 'raus') { const y = p.s.find(y => y.id === e.id); if (!y) continue; y.raus = true; y.stack = 0; y.tat = 'Steht auf'; ton('gbkarte'); zeig(); if (y !== x && p.aktiv.length > 1) continue; fuss.onclick = null; was = p.weiter(); continue; }
        if (e.t !== 'tat') continue; fuss.onclick = null; p.tu(e.art, e.auf); was = p.weiter(); if (was === 'karten') x.tat ||= ''; ton(x.einsatz > vorher ? 'gbchip' : e.art === 'pass' ? 'gbkarte' : 'gbklopf'); zeig(); ruhe(''); if (x.tat === 'All-in') { herr('freut'); ton('gbzahl'); } if (x.id !== O.ich) await schlaf(350);
      }
      let en; do en = await t.naechstes(); while (en.t !== 'ende'); balken(); await einsammeln(); if (r !== runde) return; pott.setz(p.pott); for (const x of p.s) if (en.h[x.id]) x.karten = en.h[x.id]; const a = p.abrechnung(); laeuft = false; for (const x of p.s) { x.einsatz = 0; x.stack = en.s[x.id] ?? 0; } pottl.textContent = a.haus ? `Haus nimmt ${z(a.haus)}` : '';
      if (a.haende.size) for (const x of p.s) if (!x.raus && x.id !== O.ich) { const s = S[x.id]; s.karten.forEach((k, i) => { k.zeig(x.karten[i]); k.nach(V(s.x * .84 + (i - .5) * .62, .2 + i * .03, s.z - .5), { s: .86, ms: 450 }); }); ton('gbflip'); s.e.querySelector('.tat').textContent = a.haende.get(x.id).name.split(',')[0]; await schlaf(600); }
      if (r !== runde) return; const g = a.gewinne[0], mein = a.gewinne.find(y => y.id === O.ich); if (g.hand) { const best = new Set(g.hand.karten); brett.forEach(k => k.dunkel(!best.has(k.c))); S[g.id].karten.forEach(k => k.dunkel(!best.has(k.c))); }
      for (const x of p.s) S[x.id].e.classList.toggle('g_sieger', a.gewinne.some(y => y.id === x.id));
      ruf(a.gewinne.length > 1 ? 'Geteilter Pott' : g.id === O.ich ? `Du gewinnst ${z(g.n)}` : `${name(g.id)} gewinnt ${z(g.n)}`, g.hand ? g.hand.name : 'Alle anderen haben gepasst', mein ? 'sieg' : ''); ton(mein ? 'gbgewinn' : 'gbchip'); herr(mein ? 'traurig' : 'lacht'); if (mein && mein.n >= 25) regen(24);
      await Promise.race([pott.zu(V(S[g.id].x, .2, S[g.id].ich ? 3.1 : S[g.id].z), 700), schlaf(2200)]); if (r !== runde) return; for (const x of p.s) S[x.id].e.querySelector('u').textContent = z(x.stack); sage('');
      const ich = p.s.find(x => x.id === O.ich); amTisch = ich?.stack || 0; geld(); st = await pause(fuss, ich?.stack ? `Du hast noch ${chips(ich.stack)} am Tisch` : 'Deine Chips am Tisch sind weg', !!ich?.stack);
    } catch (e) { if (r !== runde) return; laeuft = false; fuss.onclick = null; if (e !== RUNDE) { if (e !== WEG) console.error(e); return vorbei('poker'); } try { st = await t.neue(); } catch { return vorbei('poker'); }
    }
  };

  // ---------- Blackjack: allein oder zusammen, immer gegen Herrn Maß ----------
  const tischBlack = async t => {
    seite(`${raum('black')}${oben('', infoknopf('black'))}<div class="g-feld"></div><p class="g-ansage" role="status"></p>${FRIST}<footer class="g-unten"></footer>`, 'g_tisch black'); const r = runde, fuss = $('.g-unten'), bank = HAUS; let offen = false, letzter = 0;
    zurueckTun = gehen; fuss.innerHTML = '<p class="g-warten">Der Tisch wird gedeckt</p>'; let st; try { st = await t.neue(); } catch { return vorbei(t.sp); } setze(t.vorher());
    const w = await aufstellen('black', st.da); if (!w) return; const V = w.V; w.tempo = t.eile ? .02 : 1; let S = {}; const auf = () => offen ? aufstehen('Dein Einsatz geht an Herrn Maß.', gehen) : gehen();
    for (;;) try {
      if (r !== runde) return; zurueckTun = auf; const da = [HAUS, ...st.da]; setze(t.vorher()); offen = false;
      for (const s of Object.values(S)) { s.p.flatMap(q => q.karten).forEach(k => k.weg()); s.satz.weg(); for (const m of [s.e, s.b, ...s.p.map(q => q.w)]) { w.ohne(m); m.remove(); } } S = {};
      const sp = da.filter(x => x !== bank), h = Object.fromEntries(da.map(x => [x, { e: 0 }])), anderen = sp.filter(x => x !== O.ich);
      const orte = { 0: [], 1: [[-1.8, -.35]], 2: [[-1.85, -.35], [1.85, -.35]], 3: [[-1.85, .75], [-1.6, -.95], [1.85, .3]] }[anderen.length];
      // Ein Stapel Karten mit eigener Wertanzeige, nach dem Splitten hat ein Platz zwei davon
      const wohin = q => { const s = S[q.id]; q.wo.z = s.ich ? s.z + q.gr * .42 : s.z - q.gr * .48; };
      const stapel = (id, x, gr) => { const q = { id, x, gr, k: [], karten: [], wo: V(x + gr * .75, .1, 0) }; q.w = w.marke(el('<i class="g-wert"></i>', $('.g-marken')), q.wo); S[id].p.push(q); wohin(q); return q; };
      for (const id of da) { const ich = id === O.ich, b = id === bank && !ich, [x, zz] = ich ? [0, 1.75] : b ? [0, -1.5] : orte[anderen.indexOf(id)], gr = ich ? 1.3 : b ? 1.08 : .84; S[id] = { x, z: zz, gr, ich, p: [], satz: w.haufen(ich ? V(-1.35, .01, 1.55) : V(x * .62, .01, zz + .78), 6), b: marke('<b class="g-betrag"></b>', ich ? -1.35 : x * .62, .05, ich ? 1.98 : zz + 1.12), e: marke(`<div class="g-sitz ${ich ? 'g_ich' : ''}">${ich ? '' : kopf(id)}<span><b>${ich ? 'Du' : nam(id)}</b>${b ? '<u>Bank</u>' : ''}</span></div>`, ich ? 0 : x * 1.04, .1, ich ? 3.2 : b ? -2.62 : zz + .8) }; stapel(id, x, gr); }
      const satz = (id, von) => { const s = S[id]; s.b.textContent = !h[id].e ? '' : s.p.length > 1 ? `2 × ${z(h[id].e / 2)}` : z(h[id].e); s.satz.setz(h[id].e, von || V(s.x, .3, s.z + 1)); };
      const wert = (q, verdeckt) => { const p = K.punkte(verdeckt ? q.k.slice(0, 1) : q.k), m = q.w, geteilt = S[q.id].p.length > 1, bj = p.bj && !geteilt && !verdeckt; m.textContent = !q.k.length ? '' : p.s > 21 ? (q.id === O.ich && !geteilt ? `${p.s} zu viel` : p.s) : bj ? 'Blackjack' : p.s; m.className = 'g-wert' + (p.s > 21 ? ' aus' : bj ? ' bj' : ''); };
      const legen = (q, alle, ms = 200) => { const s = S[q.id], n = q.karten.length, a = q.gr * (s.p.length > 1 ? Math.min(.42, .66 / Math.max(1, n - 1)) : n > 2 ? .34 : .5); q.wo.x = Math.min(2.35, q.x + (n - 1) / 2 * a + q.gr * .4); wohin(q); return Promise.all(q.karten.map((k, i) => { const o = V(q.x + (i - (n - 1) / 2) * a, .02 + i * .022, s.z + (i % 2) * .03); k.ziel = o; return i < n - 1 || alle ? k.nach(o, { r: k.r, s: q.gr, zu: k.zuge, ms, hoch: 0 }) : 0; })); };
      const nimm = async (q, c, zu) => { q.k.push(c); const k = w.karte(); if (c != null) k.zeig(c); k.zuge = true; k.r = [0, (Math.random() - .5) * .06, 0]; q.karten.push(k); legen(q); ton('gbkarte'); await Promise.race([k.nach(k.ziel, { r: k.r, s: q.gr, zu: true, ms: 400, hoch: .9 }), schlaf(900)]); if (!zu && r === runde) { k.zuge = false; ton('gbflip'); k.auf(300); wert(q); await schlaf(270); } };
      // Splitten: Die zweite Karte wandert auf einen eigenen Stapel, jeder bekommt eine neue dazu
      const teile = async (id, c) => { const s = S[id], a = s.p[0], [x1, x2, gr] = s.ich ? [-.29, 1.31, .96] : s.x < 0 ? [s.x - .12, s.x + .66, .6] : [s.x - .66, s.x + .12, .6]; const b = stapel(id, x2, gr); a.x = x1; a.gr = gr; b.k = a.k.splice(1); b.karten = a.karten.splice(1); h[id].e *= 2; satz(id); ton('gbchip'); wert(a); wert(b); await Promise.race([Promise.all([legen(a, 1, 380), legen(b, 1, 380)]), schlaf(900)]); if (r !== runde) return; await nimm(a, c[0]); if (r === runde) await nimm(b, c[1]); };
      const aktiv = (id, i) => S[id].p.forEach((q, j) => q.w.classList.toggle('jetzt', S[id].p.length > 1 && i === j));
      sage('Setz, so viel du willst');
      // Setzen: Die eigenen Chips liegen erst nur hier, mit dem goldenen Knopf gehen sie an den Server
      const setzen = () => {
        const hab = hat(O.ich), mal = () => { const e = h[O.ich].e; fuss.innerHTML = `${muenzen(hab, hab - e)}<div class="g-tasten"><button data-t="weg" ${e ? '' : 'disabled'}>Zurücknehmen</button>${e || !letzter ? `<button data-t="ok" class="gold" ${e ? '' : 'disabled'}>${e === hab ? `Alles setzen: ${z(e)}` : e ? `${z(e)} setzen` : 'Tipp auf Chips'}</button>` : `<button data-t="wieder" class="gold">Wieder ${z(Math.min(letzter, hab))}</button>`}</div>`; }; mal();
        const ab = async () => { t.knapp = null; letzter = h[O.ich].e; fuss.onclick = null; wartet(); if (!await t.tue('satz', { n: letzter }, t.runde) && r === runde && t.v.phase === 'setzen') setzen(); };
        t.knapp = () => { if (h[O.ich].e) ab(); };
        fuss.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.m) { h[O.ich].e += b.dataset.m === 'alles' ? hab - h[O.ich].e : +b.dataset.m; ton('gbchip'); satz(O.ich, V(0, 1.4, 3.6)); mal(); } else if (b.dataset.t === 'weg') { h[O.ich].e = 0; satz(O.ich); mal(); } else { if (b.dataset.t === 'wieder') { h[O.ich].e = Math.min(letzter, hab); ton('gbchip'); satz(O.ich, V(0, 1.4, 3.6)); } if (h[O.ich].e) ab(); } };
      };
      const gesetzt = new Set(), raus = new Set(), wartet = () => { const l = st.da.filter(x => x !== O.ich && !gesetzt.has(x) && !raus.has(x)); fuss.innerHTML = `<p class="g-warten">${l.length ? `Warten auf ${l.map(name).join(' und ')}` : 'Karten werden gegeben'}</p>`; };
      if (!t.v.log.some(x => x.t === 'satz' && x.id === O.ich) && t.v.phase === 'setzen') setzen(); let e;
      while ((e = await t.naechstes()).t !== 'geben') { if (r !== runde) return; if (e.t === 'satz') { gesetzt.add(e.id); if (h[e.id].e !== e.n || e.id !== O.ich) { h[e.id].e = e.n; ton('gbchip'); satz(e.id); } if (e.id === O.ich) offen = true; } else if (e.t === 'raus') { raus.add(e.id); S[e.id]?.e.classList.add('raus'); } if (gesetzt.has(O.ich)) wartet(); }
      t.knapp = null; fuss.onclick = null; if (r !== runde) return; sage(''); if (!e.h[O.ich] && h[O.ich].e) { h[O.ich].e = 0; satz(O.ich); } if (!e.h[O.ich]) sage('Du setzt diese Runde aus'); fuss.innerHTML = '<p class="g-warten">Karten werden gegeben</p>'; const spielt = sp.filter(id => e.h[id]);
      for (const id of spielt) await nimm(S[id].p[0], e.h[id][0]); await nimm(S[bank].p[0], e.b); for (const id of spielt) await nimm(S[id].p[0], e.h[id][1]); const B0 = S[bank].p[0]; await nimm(B0, null, 1); if (r !== runde) return;
      // Steht jemand auf, solange er noch nicht dran war, geht es ohne ihn weiter
      const zug = async id => { for (;;) { const e = await t.naechstes(); if (e.t === 'raus') { raus.add(e.id); S[e.id]?.e.classList.add('raus'); if (e.id !== id) continue; return null; } return e; } };
      for (const id of spielt) {
        if (K.punkte(S[id].p[0].k).bj) { if (id === O.ich) { ruf('Blackjack', 'Zahlt 6 zu 5', 'sieg'); ton('gbgewinn'); } await schlaf(600); continue; }
        if (raus.has(id)) continue; S[id].e.classList.add('dran'); sage(ist(id, 'bist dran', 'ist dran'));
        let da = true;
        for (let i = 0; da && i < S[id].p.length; i++) {
          const q = S[id].p[i], geteilt = () => S[id].p.length > 1, dran = () => { if (!geteilt()) return; aktiv(id, i); sage(ist(id, `spielst den ${i ? 'rechten' : 'linken'} Stapel`, `spielt den ${i ? 'rechten' : 'linken'} Stapel`)); }; dran();
          while (K.punkte(q.k).s < 21) {
            const mehr = !geteilt() && hat(id) >= h[id].e * 2, darf2 = mehr && K.darfdoppelt(q.k), darf3 = mehr && K.darfteilen(q.k);
            const fragen = () => { fuss.innerHTML = `<div class="g-tasten"><button data-t="stehen">Stehen</button>${darf3 ? '<button data-t="teilen" class="gut">Splitten</button>' : ''}${darf2 ? '<button data-t="doppelt" class="gut">Verdoppeln</button>' : ''}<button data-t="karte" class="gold">Karte</button></div>`; if (!t.eile) navigator.vibrate?.(20); fuss.onclick = async e => { const b = e.target.closest('button'); if (!b?.dataset.t) return; fuss.onclick = null; fuss.querySelectorAll('button').forEach(x => { x.disabled = true; }); const nr = t.nr(); await t.tue('tat', { art: b.dataset.t }, nr); if (r === runde && t.nr() === nr) fragen(); }; };
            if (id !== O.ich) fuss.innerHTML = `<p class="g-warten">${name(id)} überlegt</p>`; else if (!t.eile) fragen();
            const e = await zug(id); if (r !== runde) return; fuss.onclick = null; if (!e) { da = false; break; } if (id === O.ich) fuss.innerHTML = '<p class="g-warten"></p>';
            if (e.was === 'stehen') { ton('gbklopf'); break; } if (e.was === 'teilen') { await teile(id, e.c); if (r !== runde) return; dran(); continue; }
            if (e.was === 'doppelt') { h[id].e *= 2; satz(id); ton('gbchip'); } await nimm(q, e.c); if (r !== runde) return; if (geteilt()) aktiv(id, i); if (e.was === 'doppelt') break;
          }
          if (K.punkte(q.k).s > 21) { q.karten.forEach(k => k.dunkel(1)); if (id === O.ich) { ton('gbaus'); navigator.vibrate?.(80); herr('lacht'); } } await schlaf(300); if (r !== runde) return;
        }
        aktiv(id, -1); S[id].e.classList.remove('dran');
      }
      fuss.innerHTML = '<p class="g-warten">Herr Maß deckt auf</p>'; sage('Herr Maß deckt auf'); let en; do { en = await t.naechstes(); if (en.t === 'raus') raus.add(en.id); } while (en.t !== 'ende'); S[bank].e.classList.add('dran'); await schlaf(400); B0.k[1] = en.b[1]; B0.karten[1].zeig(en.b[1]); B0.karten[1].zuge = false; B0.karten[1].auf(); ton('gbflip'); wert(B0); await schlaf(800); if (r !== runde) return;
      for (const c of en.b.slice(2)) { await nimm(B0, c); await schlaf(350); if (r !== runde) return; }
      S[bank].e.classList.remove('dran'); offen = false; let mein = 0; const bort = V(S[bank].x, .2, S[bank].z);
      for (const id of spielt) { const g = en.g[id], s = S[id]; if (g == null) continue; if (id === O.ich) mein = g; const je = en.je?.[id] || [g], n = h[id].e / je.length, art = x => x > 0 ? 'plus' : x < 0 ? 'minus' : 'gleich', zurueck = je.reduce((a, x) => a + (x < 0 ? 0 : n + x), 0);
        if (g) s.e.classList.add(g > 0 ? 'g_sieger' : 'verloren'); s.b.textContent = g ? vor(g) : zurueck > n ? '±0' : 'zurück'; s.b.classList.add(art(g)); if (je.length > 1) je.forEach((x, i) => { const q = s.p[i]; if (q) { if (s.ich) q.w.textContent = `${K.punkte(q.k).s}: ${x ? vor(x) : '±0'}`; q.w.classList.add(art(x)); } }); if (zurueck) s.satz.setz(zurueck, bort); else s.satz.zu(bort); ton('gbchip'); if (id === O.ich) setze(hat(id) + g); await schlaf(260); }
      if (en.g[O.ich] != null) {
        const zwei = en.je?.[O.ich], einzeln = x => x ? vor(x) : '±0';
        ruf(mein > 0 ? `Du gewinnst ${z(mein)}` : mein < 0 ? `Du verlierst ${z(-mein)}` : 'Unentschieden', zwei ? `Links ${einzeln(zwei[0])}, rechts ${einzeln(zwei[1])}` : mein ? `Herr Maß hat ${K.punkte(B0.k).s}` : 'Du bekommst deinen Einsatz zurück', mein > 0 ? 'sieg' : ''); ton(mein > 0 ? 'gbgewinn' : mein ? 'gbaus' : 'gbzahl'); herr(mein > 0 ? 'traurig' : mein ? 'lacht' : 'normal'); if (mein >= 15) regen(20);
      }
      sage(''); st = await pause(fuss, en.g[O.ich] == null ? 'Diese Runde hast du ausgesetzt' : `Diese Runde: <b>${mein ? vor(mein) : 'unentschieden'}</b>`, hat(O.ich) > 0);
    } catch (e) { if (r !== runde) return; t.knapp = null; fuss.onclick = null; if (e !== RUNDE) { if (e !== WEG) console.error(e); return vorbei(t.sp); } try { st = await t.neue(); } catch { return vorbei(t.sp); } }
  };

  // ---------- Roulette ----------
  const tischRoulette = async t => {
    const feld = (f, t, k, a) => `<button data-f="${f}" class="${k}" data-g="${a}">${t}<span></span></button>`, za = Array.from({ length: 36 }, (_, i) => i + 1);
    const plan = `<div class="g-plan">${feld('n0', '0', 'null', '1/3/2/6')}${feld('n37', '00', 'null', '1/6/2/9')}${['tief:1–18', 'gerade:Gerade', 'rot:', 'schwarz:', 'ungerade:Ungerade', 'hoch:19–36'].map((x, i) => { const [f, t] = x.split(':'); return feld(f, t || '<i></i>', t ? 'aussen' : 'raute ' + f, `${2 + i * 2}/1/${4 + i * 2}/2`); }).join('')}${['1–12', '13–24', '25–36'].map((t, i) => feld('d' + (i + 1), t, 'dutzend', `${2 + i * 4}/2/${6 + i * 4}/3`)).join('')}${za.map(n => { const y = 2 + ((n - 1) / 3 | 0), x = 3 + (n - 1) % 3 * 2; return feld('n' + n, n, K.FARB(n), `${y}/${x}/${y + 1}/${x + 2}`); }).join('')}${[1, 2, 3].map(i => feld('s' + i, '2 zu 1', 'reihe', `14/${1 + i * 2}/15/${3 + i * 2}`)).join('')}</div>`;
    seite(`<div class="g-welt"><div class="g-marken"></div></div>${oben('', infoknopf('roulette'))}<div class="g-feld"></div><div class="g-leute"></div><p class="g-ansage" role="status"></p>${plan}${FRIST}<footer class="g-unten"></footer>`, 'g_tisch rou'); $$('.g-plan [data-g]').forEach(b => { b.style.gridArea = b.dataset.g; });
    const fuss = $('.g-unten'), r = runde; let mz = 5, offen = false; const letzte = []; zurueckTun = () => offen ? aufstehen('Dein Einsatz bleibt liegen. Gewinnst du noch etwas, landet es auf deinem Konto.', gehen) : gehen();
    fuss.innerHTML = '<p class="g-warten">Der Kessel wird poliert</p>'; let st, da; const auf = zurueckTun; try { st = await t.neue(); } catch { return vorbei('roulette'); } setze(t.vorher()); const w = await aufstellen('roulette', st.da); if (!w) return; w.tempo = t.eile ? .02 : 1; const V = w.V, halt = rundum(1.47, 1.47, .15).map(p => V(...p)), flach = { winkel: .72, ziel: V(0, 0, 0), halt }, steil = { winkel: 1.0, ziel: V(0, 0, 0), halt }; w.kamera(flach);
    for (;;) try {
      if (r !== runde) return; zurueckTun = auf; da = st.da; offen = false; setze(t.vorher()); R.classList.remove('dreht', 'fertig');
      const ein = Object.fromEntries(da.map(x => [x, {}])), andere = da.filter(x => x !== O.ich), gesetzt = id => Object.values(ein[id] || {}).reduce((a, b) => a + b, 0), folge = [];
      const leute = () => { $('.g-leute').innerHTML = da.map(id => `<span data-s="${esc(id)}">${kopf(id)}<b>${nam(id)}</b><u>${gesetzt(id) ? z(gesetzt(id)) : '…'}</u></span>`).join('') + (letzte.length ? `<em>${letzte.slice(0, 7).map(n => `<i class="${K.FARB(n)}">${n === 38 ? 'K' : K.ZAHL(n)}</i>`).join('')}</em>` : ''); };
      const zeig = f => { const s = $(`[data-f="${f}"] span`), ich = ein[O.ich]?.[f] || 0, and = andere.filter(id => ein[id][f]); s.innerHTML = (ich ? `<img src="${muenze(ich)}" alt=""><b>${z(ich)}</b>` : '') + and.map(id => kopf(id)).join(''); s.className = ich ? 'g_ich' : ''; };
      $$('.g-plan button').forEach(b => { b.classList.remove('treffer', 'aus'); b.lastElementChild.innerHTML = ''; b.lastElementChild.className = ''; }); leute(); sage('Tipp auf ein Feld, so oft du willst');
      const wartet = () => { const l = da.filter(id => id !== O.ich && !gesetzt(id)); fuss.innerHTML = `<p class="g-warten">${l.length > 2 ? `Warten auf ${name(l[0])} und ${l.length - 1} andere` : l.length ? `Warten auf ${l.map(name).join(' und ')}` : 'Gleich rollt die Kugel'}</p>`; };
      const setzen = () => {
        const hab = hat(O.ich), mal = () => { const n = gesetzt(O.ich), rest = hab - n; if (mz !== 'alles' && mz > rest && rest) mz = [...sorten(hab)].reverse().find(m => m <= rest) || 1; fuss.innerHTML = `${muenzen(hab, rest, mz)}<div class="g-tasten"><button data-t="undo" ${n ? '' : 'disabled'}>Rückgängig</button><button data-t="ok" class="gold" ${n ? '' : 'disabled'}>${n ? `${n === hab ? 'Alles' : z(n)} gesetzt, los` : 'Tipp auf ein Feld'}</button></div>`; }; mal();
        const ab = async () => { t.knapp = null; fuss.onclick = $('.g-plan').onclick = null; wartet(); if (!await t.tue('satz', { e: ein[O.ich] }, t.runde) && r === runde && t.v.phase === 'setzen') setzen(); };
        t.knapp = () => { if (gesetzt(O.ich)) ab(); };
        $('.g-plan').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f, rest = hab - gesetzt(O.ich), n = mz === 'alles' ? rest : Math.min(mz, rest); if (n < 1) { sage('Du hast schon alles gesetzt'); ton('gbklopf'); return; } ein[O.ich][f] = (ein[O.ich][f] || 0) + n; folge.push([f, n]); ton('gbchip'); zeig(f); leute(); mal(); sage(`${K.FELD[f][0]} zahlt ${K.FELD[f][1]} zu 1`); };
        fuss.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.m) { mz = b.dataset.m === 'alles' ? 'alles' : +b.dataset.m; ton('gbchip'); mal(); if (mz === 'alles') sage('Alles auf ein Feld. Auf welches?'); } else if (b.dataset.t === 'undo') { const [f, n] = folge.pop(); ein[O.ich][f] -= n; if (!ein[O.ich][f]) delete ein[O.ich][f]; zeig(f); leute(); mal(); } else if (gesetzt(O.ich)) ab(); };
      };
      if (!t.v.log.some(x => x.t === 'satz' && x.id === O.ich) && t.v.phase === 'setzen') setzen(); let en;
      while ((en = await t.naechstes()).t !== 'kugel') { if (r !== runde) return; if (en.t === 'satz') { const alt = ein[en.id] || {}; ein[en.id] = { ...en.e }; for (const f of new Set([...Object.keys(alt), ...Object.keys(en.e)])) { zeig(f); if (en.id !== O.ich && !t.eile) flieg($(`.g-leute [data-s="${CSS.escape(en.id)}"]`), $(`[data-f="${f}"]`), 1, en.e[f] >= 5 ? 5 : 1); } if (en.id === O.ich) offen = true; } else if (en.t === 'raus') { da = da.filter(id => id !== en.id); } leute(); if (offen) wartet(); }
      t.knapp = null; fuss.onclick = $('.g-plan').onclick = null; if (mz === 'alles') mz = 5; if (r !== runde) return; if (en.g[O.ich] == null) { const f = Object.keys(ein[O.ich]); ein[O.ich] = {}; f.forEach(zeig); leute(); }
      R.classList.add('dreht'); sage('Nichts geht mehr'); fuss.innerHTML = `<div class="g-gesetzt">${Object.entries(ein[O.ich]).map(([f, n]) => `<span><img src="${muenze(n)}" alt="">${z(n)} auf ${K.FELD[f][0]}</span>`).join('')}</div>`;
      await Promise.race([w.kamera(steil, 800), schlaf(1500)]); if (r !== runde) return; const zahl = en.zahl, P = w.stand.p.clone(), Z = w.stand.z.clone(), p1 = V(0, 0, 0), z1 = V(0, 0, 0); let nah = 0;
      // Gegen Ende fährt die Kamera an die Kugel heran
      w.rad.nah = p => { if (p < .6) return null; nah = w.WEICH(Math.min(1, (p - .6) / .3)); const k = w.rad.ort(); z1.copy(Z).lerp(k, nah); p1.copy(P).lerp(k.clone().add(V(-k.x * .25, 1.75, 1.75)), nah); return { p: p1, z: z1 }; };
      ton('gbroll'); await w.rad.lauf(zahl, ton); offen = false; if (r !== runde) return; w.rad.nah = null; letzte.unshift(zahl); const farbe = K.FARB(zahl);
      R.append(el(`<div class="g-zahl ${farbe}">${zahl === 38 ? `<img src="${B('figur-lacht')}" alt=""><b>Krug</b>Alles für Herrn Maß` : `<b>${K.ZAHL(zahl)}</b>${{ rot: 'Rot', schwarz: 'Schwarz', null: 'Null' }[farbe]}`}</div>`)); ton('gbzahl'); navigator.vibrate?.(40); sage(''); await schlaf(1700); if (r !== runde) return;
      R.classList.remove('dreht'); R.classList.add('fertig'); setTimeout(() => $('.g-zahl')?.remove(), 350); w.kamera(flach, 900); $$('.g-plan button').forEach(b => { const t = K.FELD[b.dataset.f][2](zahl); b.classList.toggle('treffer', t); b.classList.toggle('aus', !t && !!b.lastElementChild.innerHTML); }); await schlaf(700);
      let mein = 0; leute(); for (const [id, g] of Object.entries(en.g)) { if (id === O.ich) { mein = g; setze(hat(id) + g); } const s = $(`.g-leute [data-s="${CSS.escape(id)}"]`); if (!s) continue; s.classList.add(g > 0 ? 'plus' : g < 0 ? 'minus' : 'gleich'); s.lastElementChild.textContent = vor(g); const bs = $('.g-feld'); if (g > 0) flieg(bs, s, 5, 25); else if (g < 0) flieg(s, bs, 4, 5); }
      ruf(en.g[O.ich] == null ? K.ZAHL(zahl) : mein > 0 ? `Du gewinnst ${z(mein)}` : mein < 0 ? `Du verlierst ${z(-mein)}` : 'Plus minus null', zahl === 38 ? 'Der Krug gehört Herrn Maß' : `Die Kugel liegt auf ${K.ZAHL(zahl)}`, mein > 0 ? 'sieg' : ''); ton(mein > 0 ? 'gbgewinn' : 'gbaus'); if (mein >= 20) regen(26);
      st = await pause(fuss, en.g[O.ich] == null ? 'Diese Runde hast du ausgesetzt' : `Diese Runde: <b>${vor(mein)}</b>`, hat(O.ich) > 0);
    } catch (e) { if (r !== runde) return; t.knapp = null; fuss.onclick = $('.g-plan').onclick = null; $('.g-zahl')?.remove(); w.rad.nah = null; w.kamera(flach); if (e !== RUNDE) { if (e !== WEG) console.error(e); return vorbei('roulette'); } try { st = await t.neue(); } catch { return vorbei('roulette'); } }
  };

  // ---------- Slots: allein gegen den Automaten ----------
  const tischSlots = async () => {
    const zelle = s => `<span><img src="${B(s)}" alt=""></span>`, LX = [17, 50, 83], LY = [17, 50, 83];
    seite(`<div class="g-welt da"><img class="raum" src="${B('raum-slots')}" alt=""><div class="g-licht"></div></div>${oben('', infoknopf('slots'))}<div class="g-feld"><div class="g-automat"><button class="hebel" aria-label="Am Hebel ziehen">${[0, 30, 60].map(w => `<img src="${B('arm' + w)}" alt="" ${w ? 'hidden' : ''}>`).join('')}</button><img class="kasten" src="${B('automat')}" alt=""><div class="jackpot"><span>Jackpot</span><b>${z(L.jack)}</b></div><div class="fenster">${K.ROLLE.map(l => `<div class="walze"><div class="trommel">${l.map(zelle).join('')}</div></div>`).join('')}<svg class="linien" viewBox="0 0 100 100" preserveAspectRatio="none">${K.LINIEN.map(l => `<polyline points="${l.map((y, i) => `${[0, 50, 100][i]},${l[0] === l[2] ? LY[y] : [0, 50, 100][y]}`).join(' ')}"/>`).join('')}</svg></div><div class="anzeige" role="status"></div></div></div><footer class="g-unten"></footer>`, 'g_tisch sl');
    const M = $('.g-automat'), fuss = $('.g-unten'), r = runde, anz = t => { const a = $('.anzeige'); a.innerHTML = t; a.classList.remove('neu'); void a.offsetWidth; a.classList.add('neu'); }, trommel = $$('.trommel'), walze = $$('.walze'), arm = $$('.hebel img');
    mass = () => { const f = $('.g-feld'); if (!f || !M.isConnected) return; const b = Math.min(f.clientWidth / 4.45, f.clientHeight / 7) * 4; M.style.setProperty('--u', b / 4 + 'px'); }; mass(); waechter = new ResizeObserver(() => mass?.()); waechter.observe($('.g-feld'));
    trommel.forEach(t => [...t.children].forEach((c, i) => { c.style.transform = `rotateX(${-i * 18}deg) translateZ(calc(var(--u)*2.49))`; })); let stand = K.dreh(), winkel = stand.map(s => (s + 1) * 18), ein = 0, dreht = false; const stell = i => { trommel[i].style.transform = `translateZ(calc(var(--u)*-2.49)) rotateX(${winkel[i]}deg)`; }; trommel.forEach((_, i) => stell(i));
    zurueckTun = () => { foyer(); frisch(); }; spielt = 1; anz('Setz und zieh'); const laeuft = v => { dreht = v; spielt = v ? 2 : 1; };
    const fussmalen = () => { const hab = hat(O.ich); if (!dreht) ein = Math.min(ein, hab); fuss.innerHTML = `${muenzen(hab, dreht ? 0 : hab - ein)}<div class="g-tasten"><button class="schmal" data-t="weg" ${ein && !dreht ? '' : 'disabled'}>Löschen</button><button class="gold" data-zieh ${dreht || !ein ? 'disabled' : ''}>${dreht ? 'Viel Glück' : ein ? `Ziehen für ${z(ein)}` : 'Tipp auf Chips'}</button></div><p class="g-klein mitte">${ein >= K.JACKAB ? 'Drei Sieben holen den Jackpot' : `Den Jackpot gibt es ab ${K.JACKAB} Chips Einsatz`}</p>`; M.classList.toggle('bereit', !dreht && !!ein); };
    const hebel = async () => { ton('gbhebel'); for (const i of [1, 2, 2, 2, 1, 0]) { arm.forEach((a, j) => { a.hidden = j !== i; }); await schlaf(65); } };
    const roll = (i, ziel, ms) => new Promise(ok => { const a = winkel[i], end = ((ziel + 1) * 18 % 360) - 360 * (2 + i + Math.round(ms / 900)), b = end > a - 360 ? end - 360 : end, t0 = performance.now(), nach = 7, lauf = t => { if (r !== runde) return; const p = Math.max(0, Math.min(1, (t - t0) / (ruhig ? 1 : ms))), q = p < .88 ? (1 - (1 - p / .88) ** 1.9) : 1, f = p < .88 ? 0 : Math.sin((p - .88) / .12 * Math.PI) * -nach * (1 - (p - .88) / .12); winkel[i] = a + (b - a) * q + f; stell(i); if (p < 1) requestAnimationFrame(lauf); else { winkel[i] = ((b % 360) + 360) % 360; stell(i); ok(); } }; requestAnimationFrame(lauf); });
    const ziehen = async () => {
      if (dreht) return; if (!ein) { anz('Erst setzen'); ton('gbklopf'); return; } laeuft(true); M.classList.remove('g_gewinn', 'gross', 'bereit'); $$('.linien .an,.trommel .an').forEach(x => x.classList.remove('an')); const e = ein;
      // Der Server zieht und bucht sofort, Weggehen ändert also nichts. Gezeigt wird der Gewinn erst am Ende.
      fussmalen(); hebel(); const x = await frag(() => O.netz.slots(e, L.zug)); if (r !== runde) return; if (!x) { laeuft(false); anz('Noch einmal'); const n = await frag(O.netz.alle); if (r !== runde) return; if (n) { nehmen(n); geld(); } fussmalen(); return; }
      L.zug = x.zug; stand = x.h; const g = K.slotGewinn(stand, e, x.jack), f = K.fenster(stand); $('.jackpot b').textContent = z(x.jack); L.jack = x.nun; setze(hat(O.ich) - e); fussmalen(); anz('…'); await schlaf(170); ton('gbwalze');
      const eng = K.LINIEN.some(l => { const a = f[0][l[0]]; return a === f[1][l[1]] && ['krug', 'krone', 'sieben'].includes(a); }), zeit = [1100, 1650, eng ? 4000 : 2200]; walze.forEach(w => w.classList.add('laeuft')); if (eng) setTimeout(() => { if (r === runde) { walze[2].classList.add('spannung'); ton('gbspannung'); anz('Noch eins …'); } }, 1700);
      await Promise.all(stand.map((s, i) => roll(i, s, zeit[i]).then(() => { walze[i].classList.remove('laeuft', 'spannung'); ton('gbstop'); navigator.vibrate?.(15); }))); if (r !== runde) return; if (!g.jack) $('.jackpot b').textContent = z(L.jack); setze(x.chips);
      if (g.n) { g.linien.forEach(t => { $$('.linien polyline')[t.linie].classList.add('an'); K.LINIEN[t.linie].forEach((y, i) => trommel[i].children[(stand[i] + y) % 20].classList.add('an')); }); M.classList.add('g_gewinn'); const viel = g.n >= e * 10; M.classList.toggle('gross', viel); anz(`Gewonnen <b>${z(g.n)}</b>`); ton(viel ? 'gbgewinn' : 'gbzahl'); if (g.jack) { ruf('Jackpot', `Du räumst ${z(g.n)} Chips ab`, 'sieg riesig'); ton('gbjackpot'); regen(70); $('.jackpot b').textContent = z(500); await schlaf(2000); } else if (viel) { ruf(`${z(g.n)} Chips`, `Drei ${K.SYMBOL[g.linien[0].s][0]}`, 'sieg'); regen(30); await schlaf(700); } }
      else { anz(K.wahl(['Knapp daneben', 'Leider nichts', 'Der Automat dankt', 'Nächstes Mal bestimmt', 'Fast'])); ton('gbklopf'); }
      if (r !== runde) return; if (!hat(O.ich)) { await schlaf(900); if (r !== runde) return; foyer(); frisch(); pleite(); return; } laeuft(false); fussmalen();
    };
    amAutomaten = () => { geld(); fussmalen(); };
    fussmalen(); if (!hat(O.ich)) { foyer(); pleite(); return; } fuss.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled || dreht) return; if (b.dataset.m) { ein = b.dataset.m === 'alles' ? hat(O.ich) : ein + +b.dataset.m; ton('gbchip'); anz(`Einsatz <b>${z(ein)}</b>`); fussmalen(); } else if (b.dataset.t === 'weg') { ein = 0; anz('Setz und zieh'); fussmalen(); } else ziehen(); }; $('.hebel').onclick = ziehen;
  };

  // ---------- Shop ----------
  const W = K.WARE, art = k => W[k][1], preis = k => W[k][3];
  const REDE = ['Meine Damen und Herren: ein ganzer Kasten!', 'Eiskalt. Prickelnd. Und bald deiner.', 'Der Hauptpreis. Kostet dich keinen Cent.', 'Andere tragen eine Krone. Du trägst den Kasten.', 'Ich würde ihn ja selbst nehmen, aber ich bin schon voll.'];
  const an = k => { const t = traegt(O.ich); return ['kopf', 'rahmen'].includes(art(k)) ? t[art(k)] === k : !!t[k]; };
  const opfer = () => O.leute.find(x => x.id !== O.ich && !traegt(x.id).kopf && !traegt(x.id).rahmen) || O.leute.find(x => x.id !== O.ich) || O.leute[0];
  const foto = gold => `<span class="g-foto ${gold ? 'gold' : ''}"><img src="${B('figur-freut')}" alt=""><i>Prost!</i></span>`;
  // So sieht die Sache aus: immer am echten Profilbild gezeigt
  const schau = k => ({
    kopf: () => kopf(O.ich, 'riese', { kopf: k, fleck: false }), rahmen: () => kopf(O.ich, 'riese', { rahmen: k, fleck: false }),
    goldname: () => `<span class="g-namen"><b class="goldname">Dein Name</b></span>`, titel: () => `<span class="g-namen"><b>Dein Name</b><small>${esc(traegt(O.ich).titel || K.TITEL[0])}</small></span>`,
    karten: () => `<span class="g-faecher"><img src="${B('goldrueck')}" alt=""><img src="${B('goldrueck')}" alt=""><img src="${B('goldrueck')}" alt=""></span>`, foto: () => foto(1), konfetti: () => `<img class="ding" src="${B('kanone')}" alt="">`,
    tomate: () => kopf(opfer().id, 'riese', { fleck: true }), spitz: () => `<span class="g-namen">${kopf(opfer().id)}<b>„Schnapsi“</b></span>`, licht: () => `<span class="g-spot"><i></i>${kopf(O.ich, 'riese')}</span>`,
  })[['kopf', 'rahmen'].includes(art(k)) ? art(k) : k]();
  const shop = () => {
    const da = hat(O.ich), reicht = da >= K.KASTEN, lauf = '<i>Kasten Bier</i><i>Gratis</i><i>Eiskalt</i><i>Der Hauptpreis</i>'.repeat(3), gruppen = [...new Set(Object.values(W).map(w => w[0]))];
    seite(`${oben('', `<button class="g-rund g-info" data-a="garderobe" aria-label="Garderobe">${kopf(O.ich, 'g_mini')}</button>`)}<section class="g-kasten"><div class="bild"><i class="g_strahlen"></i><img src="${B('kasten')}" alt="Kasten Bier"></div><p class="g-rede">„${REDE[0]}“</p><div class="g_titel"><small>Der Hauptpreis</small><h2>Kasten Bier</h2><strong>Kostenlos</strong><span>für ${z(K.KASTEN)} Chips</span></div><i class="g-balken"><u data-p="${Math.max(2, fort())}"></u></i><p class="stand"><b>${z(da)}</b> von ${z(K.KASTEN)} Chips</p><button class="g-los gross ${reicht ? 'bereit' : ''}" data-a="kasten" ${reicht ? '' : 'disabled'}>${reicht ? 'Kasten abholen' : `Noch ${chips(K.KASTEN - da)}`}</button></section>
      <div class="g-bandrand"><div class="g-band" aria-hidden="true"><div>${lauf}${lauf}</div></div></div>
      ${gruppen.map(g => `<section class="g-gruppe"><h3>${g}</h3>${ZIER}</section><div class="g-regal">${Object.keys(W).filter(k => W[k][0] === g).map(k => `<button data-a="ware" data-w="${k}" class="${!L.hab[k] && preis(k) > da ? 'teuer' : ''}"><span class="buehne">${schau(k)}</span><b>${W[k][2]}</b><span>${W[k][4]}</span>${L.hab[k] ? `<em class="deins">${an(k) ? 'An' : 'Aus'}</em>` : `<em>${z(preis(k))}</em>`}</button>`).join('')}</div>`).join('')}
      <p class="g-klein mitte g-fuss">Alles bleibt für immer deins, außer den Streichen. Punkte für die Rangliste gibt es hier nicht.</p>`, 'shop'); setzbreite();
    zurueckTun = foyer; const r = runde; let i = 0; const t = setInterval(() => { if (r !== runde || !R) return clearInterval(t); const q = $('.g-rede'); i = (i + 1) % REDE.length; q.classList.add('um'); setTimeout(() => { if (r === runde) { q.textContent = `„${REDE[i]}“`; q.classList.remove('um'); } }, 300); }, 4200);
  };
  // Papierschnipsel wie aus der Konfettikanone
  const konfetti = (n = 90) => { if (ruhig || !R) return; ton('gbgewinn'); const h = R.clientHeight, b = R.clientWidth, f = ['#f0c469', '#d4182f', '#2f7bff', '#1fb36a', '#fbf1dc', '#a53df0', '#ff8a1e']; for (let i = 0; i < n; i++) { const e = el('<i class="g-papier"></i>', R), li = i % 2, x = li ? -10 : b + 10, zx = Math.random() * b, zy = h * (.05 + Math.random() * .5); e.style.background = K.wahl(f); e.style.width = 6 + Math.random() * 7 + 'px'; e.animate([{ transform: `translate(${x}px,${h * .8}px) rotate(0)`, easing: 'cubic-bezier(.1,.8,.4,1)' }, { transform: `translate(${zx}px,${zy}px) rotate3d(1,.6,.2,${400 + Math.random() * 500}deg)`, offset: .3, easing: 'cubic-bezier(.4,0,.8,.6)' }, { transform: `translate(${zx + (Math.random() - .5) * 140}px,${h + 30}px) rotate3d(1,.6,.2,${1200 + Math.random() * 1400}deg)` }], { duration: 2600 + Math.random() * 1500, delay: Math.random() * 250, fill: 'both' }).finished.then(() => e.remove()); } };
  // Vor dem Kauf anprobieren: großes Bild und eine Zeile aus der Rangliste, so wie es alle sehen
  const probe = k => { const t = traegt(O.ich), neu = ['kopf', 'rahmen'].includes(art(k)) ? { [art(k)]: k } : art(k) === 'an' ? { [k]: 1 } : art(k) === 'titel' ? { titel: t.titel || K.TITEL[0] } : {}; const alt = L.traegt[O.ich]; L.traegt[O.ich] = { ...t, ...neu }; probt = true; const h = `<div class="g-reich eine">${zeile(O.ich, 1)}</div>`; probt = false; L.traegt[O.ich] = alt; return h; };
  const ware = k => {
    const w = W[k], fehlt = preis(k) - hat(O.ich), eigen = L.hab[k], reihe = ['kopf', 'rahmen', 'titel'].includes(art(k)) || k === 'goldname';
    blatt(`<div class="g-buehne">${schau(k)}</div><h2>${w[2]}</h2>${ZIER}<p>${w[5]}</p>${reihe ? `<div class="g-so"><span>So sehen dich alle in der Rangliste</span>${probe(k)}</div>` : ''}${k === 'konfetti' ? '<button class="g-still" data-a="zeigher" data-w="konfetti">Einmal knallen lassen</button>' : ''}
      ${eigen ? `<button class="g-los" data-a="um" data-w="${k}">${k === 'titel' ? 'Titel ändern' : an(k) ? 'Ausschalten' : 'Einschalten'}</button><button class="g-still" data-a="zublatt">Schließen</button>` : `<button class="g-los" data-a="kauf" data-w="${k}" ${fehlt > 0 ? 'disabled' : ''}>${fehlt > 0 ? `Dir fehlen ${chips(fehlt)}` : `Für ${chips(preis(k))} ${k === 'tomate' ? 'werfen' : 'kaufen'}`}</button><button class="g-still" data-a="zublatt">Lieber nicht</button>`}`, 'ware');
  };
  const zeigher = k => { if (k === 'konfetti') konfetti(); };
  // Kaufen: Der Server bucht, dabei fliegen die Chips. Klappt es nicht, bleibt alles, wie es ist.
  const zahle = async (k, mehr = {}) => { const b = $('.g-schleier'), kn = [...b.querySelectorAll('button')].filter(x => !x.disabled); b.dataset.fest = 1; kn.forEach(x => { x.disabled = true; }); const x = await frag(() => O.netz.shop('kauf', { p_ware: k, ...mehr })); if (!R || !b.isConnected) return null; if (!x) { delete b.dataset.fest; kn.forEach(y => { y.disabled = false; }); return null; } await Promise.race([flieg($('.g-geld'), b.querySelector('.g-buehne,h2'), 8, 100), schlaf(1200)]); $$('.g-flug').forEach(x => x.remove()); nehmen(x); geld(); ton('gbkauf'); return true; };
  const kauf = async k => {
    if (hat(O.ich) < preis(k) || (L.hab[k] && art(k) !== 'streich')) return; if (k === 'tomate' || k === 'spitz') return ziel(k); if (k === 'titel') return titel(1);
    if (!await zahle(k)) return; if (k === 'licht') { shop(); ton('gbgewinn'); const s = blatt(`${rampe(O.ich)}<h2>Alle schauen auf dich</h2><p>Bis ${uhr(L.licht.bis)} Uhr steht dein Bild groß ganz oben über der Rangliste und im Casino.</p><button class="g-los" data-a="zurueckfoyer">Ansehen</button>`, 'ware'); s.dataset.fest = 1; return; }
    fertig(k);
  };
  const uhr = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const fertig = k => { shop(); const s = blatt(`<div class="g-buehne neu">${schau(k)}</div><h2>Gehört dir</h2>${ZIER}<p>${{ kopf: 'Sitzt ab sofort auf deinem Bild.', rahmen: 'Ist ab sofort um dein Bild.', titel: 'Steht ab sofort unter deinem Namen.' }[art(k)] || { goldname: 'Dein Name schimmert ab sofort golden.', karten: 'Ab sofort wird an deinem Tisch mit Gold gespielt.', foto: 'Deine Fotos haben ab sofort einen goldenen Rand.', konfetti: 'Ab deinem nächsten Foto knallt es bei allen.' }[k]}</p><button class="g-los" data-a="garderobe">Zur Garderobe</button><button class="g-still" data-a="shop">Weiter einkaufen</button>`, 'ware'); s.dataset.fest = 1; k === 'konfetti' ? konfetti() : (ton('gbgewinn'), regen(18)); };
  // Tomate und Spitzname: erst jemanden aussuchen, dann zahlen
  const ziel = k => {
    const b = blatt(`<h2>${k === 'tomate' ? 'Wer bekommt sie ab?' : 'Wer bekommt den Namen?'}</h2><div class="g-auswahl">${O.leute.filter(x => x.id !== O.ich).map(x => `<button data-id="${esc(x.id)}">${kopf(x.id)}<b>${nam(x.id)}</b></button>`).join('')}</div><button class="g-still" data-a="zublatt">Doch nicht</button>`, 'ware');
    b.querySelector('.g-auswahl').onclick = async e => {
      const x = e.target.closest('[data-id]'); if (!x || x.disabled) return; const id = x.dataset.id;
      if (k === 'tomate') { if (!await zahle(k, { p_ziel: id })) return; const q = x.querySelector('.g-kopf'), [u, v] = lage(q), t = el(`<img class="g-tomate" src="${B('tomate')}" alt="">`, R); ton('gbkarte'); await Promise.race([t.animate([{ transform: `translate(${R.clientWidth / 2}px,${R.clientHeight + 60}px) scale(2.6) rotate(0)` }, { transform: `translate(${u}px,${v}px) scale(.5) rotate(540deg)` }], { duration: ruhig ? 1 : 520, easing: 'cubic-bezier(.3,.6,.7,1)', fill: 'both' }).finished, schlaf(900)]); t.remove(); x.querySelector('.g-kopf').outerHTML = kopf(id, 'platsch'); ton('gbaus'); navigator.vibrate?.(60); await schlaf(1100); shop(); const s = blatt(`<div class="g-buehne">${kopf(id, 'riese')}</div><h2>Volltreffer</h2><p>Die Tomate klebt bis ${uhr(L.fleck[id].bis)} Uhr an ${name(id)}. Alle können es sehen.</p><button class="g-los" data-a="shop">Herrlich</button>`, 'ware'); s.dataset.fest = 1; return; }
      const s = blatt(`<h2>Wie soll ${name(id)} heißen?</h2><form class="g-form"><input maxlength="16" autocomplete="off" placeholder="Spitzname" aria-label="Spitzname"><button class="g-los">Für ${chips(preis(k))} umtaufen</button></form><button class="g-still" data-a="zublatt">Doch nicht</button>`, 'ware');
      s.querySelector('form').onsubmit = async f => { f.preventDefault(); f.stopPropagation(); const n = s.querySelector('input').value.trim(), war = name(id); if (!n || s.dataset.fest) return; if (!await zahle(k, { p_ziel: id, p_text: n })) return; shop(); ton('gbgewinn'); const q = blatt(`<div class="g-buehne"><span class="g-namen gross">${kopf(id)}<b>${name(id)}</b></span></div><h2>Umgetauft</h2><p>${war} heißt 24 Stunden lang überall ${name(id)}.</p><button class="g-los" data-a="shop">Sehr gut</button>`, 'ware'); q.dataset.fest = 1; };
    };
  };
  const titel = neu => {
    const s = blatt(`<h2>Dein Titel</h2><div class="g-titelwahl">${K.TITEL.map(t => `<button type="button">${t}</button>`).join('')}</div><form class="g-form"><input maxlength="22" autocomplete="off" placeholder="Oder selbst schreiben" aria-label="Eigener Titel" value="${esc(traegt(O.ich).titel || '')}"><button class="g-los">${neu ? `Für ${chips(preis('titel'))} kaufen` : 'Speichern'}</button></form><button class="g-still" data-a="zublatt">Abbrechen</button>`, 'ware'), q = s.querySelector('input');
    s.querySelector('.g-titelwahl').onclick = e => { const b = e.target.closest('button'); if (b) { q.value = b.textContent; ton('gbchip'); } };
    s.querySelector('form').onsubmit = async f => { f.preventDefault(); f.stopPropagation(); const t = q.value.trim(); if (!t || s.dataset.fest) return; if (neu) return await zahle('titel', { p_text: t }) && fertig('titel'); const x = await frag(() => O.netz.shop('titel', { p_ware: 'titel', p_text: t })); if (x && R) { nehmen(x); garderobe(); } };
  };
  const kasten = async () => {
    if (hat(O.ich) < K.KASTEN) return; const b = blatt(`<h2>Kasten Bier abholen?</h2><p>Dafür gibst du ${z(K.KASTEN)} Chips ab. Der Kasten kostet dich sonst nichts.</p><button class="g-los" data-ja>Her damit</button><button class="g-still" data-a="zublatt">Noch nicht</button>`, 'kurz');
    b.querySelector('[data-ja]').onclick = async e => { e.target.disabled = true; b.dataset.fest = 1; const x = await frag(() => O.netz.shop('kasten', {})); if (!R) return; if (!x) { zublatt(); return; } nehmen(x); shop(); ton('gbjackpot'); regen(80); ruf('Kasten Bier', 'Gehört dir, kostenlos', 'sieg riesig'); await schlaf(2900); $('.g-ruf')?.remove(); gutschein(); };
  };
  const gutschein = () => { const s = blatt(`<div class="g-schein"><img src="${B('kasten')}" alt=""><small>Gutschein</small><h2>Ein Kasten Bier</h2><p>kostenlos für</p><div class="fuer">${kopf(O.ich)}<b>${name(O.ich)}</b></div><time>${new Date(L.kaesten[0]?.at || Date.now()).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</time></div><p class="mitte">Zeig ihn der Runde und lass dir deinen Kasten bringen.</p><button class="g-los" data-a="garderobe">Fertig</button>`, 'ware'); s.dataset.fest = 1; };

  // ---------- Garderobe: an und aus, dazu wie es die anderen sehen ----------
  const garderobe = () => {
    const l = Object.keys(W).filter(k => L.hab[k]), t = traegt(O.ich);
    seite(`${oben()}<section class="g-spiegel"><i></i>${kopf(O.ich, 'riese')}<b>${nam(O.ich)}</b>${amt(O.ich) ? `<small>${esc(amt(O.ich))}</small>` : ''}</section>
      ${L.kasten ? `<button class="g-kiste" data-a="gutschein"><img src="${B('kiste')}" alt=""><span><b>Kasten Bier${L.kasten > 1 ? ` ×${L.kasten}` : ''}</b>Gutschein zeigen</span></button>` : ''}
      ${l.length ? `<div class="g-schalter">${l.map(k => `<button data-a="um" data-w="${k}" aria-pressed="${k === 'titel' ? true : an(k)}"><span class="buehne">${schau(k)}</span><b>${W[k][2]}</b><em>${k === 'titel' ? 'Ändern' : an(k) ? 'An' : 'Aus'}</em></button>`).join('')}</div>` : '<p class="g-leer">Hier hängt noch nichts. Hüte, Rahmen und mehr gibt es im Shop.</p>'}
      ${l.length ? `<section class="g-gruppe"><h3>So sehen dich alle</h3>${ZIER}</section><div class="g-reich eine">${zeile(O.ich, 1)}</div><div class="g-wand">${foto(t.foto)}<span class="g-faecher"><img src="${B(t.karten ? 'goldrueck' : 'rueck')}" alt=""><img src="${B(t.karten ? 'goldrueck' : 'rueck')}" alt=""></span></div>${t.konfetti ? '<div class="g-rand"><button class="g-still" data-a="zeigher" data-w="konfetti">Konfetti testen</button></div>' : ''}` : ''}
      <div class="g-rand"><button class="g-los" data-a="shop">Zum Shop</button></div>`, 'garderobe'); zurueckTun = foyer;
  };
  const um = async k => { if (!L.hab[k]) return; if (k === 'titel') return titel(0); const imShop = R.classList.contains('shop'), o = $('.g-seite').scrollTop; const x = await frag(() => O.netz.shop(an(k) ? 'aus' : 'an', { p_ware: k })); if (!x || !R) return; nehmen(x); ton('gbflip'); imShop ? shop() : garderobe(); $('.g-seite').scrollTop = o; };

  // ---------- Bedienung ----------
  const TUN = { tisch: hinsetzen, shop: () => { ton('gbkarte'); shop(); }, garderobe: () => { ton('gbkarte'); garderobe(); }, ware: k => { ton('gbchip'); ware(k); }, kauf, kasten, gutschein, um, zeigher, regeln, zublatt, zurueckfoyer: () => foyer(), zu: () => O.zu(), zurueck: () => zurueck(), };
  const zurueck = () => { if ($('.g-schleier')) { if (!$('.g-schleier').dataset.fest) zublatt(); return true; } if (zurueckTun) { zurueckTun(); return true; } return false; };
  return {
    offen(o) { O = o; L = null; gezeigt = null; nehmen(o.stand); R = el('<div id="gb"><div class="g-seite"></div></div>'); R.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) TUN[b.dataset.a](b.dataset.w); }); foyer(); takt = setInterval(() => { if (document.hidden) return; $('.g-schleier')?.takt?.(); T?.takt(); }, 900); uhrtakt = setInterval(balken, 250); frisch(); return R; },
    // Neuer Stand aus der gemeinsamen Abfrage der App
    stand(x, leute) { if (!R || !O) return; if (leute) O.leute = leute; nehmen(x); nachStand(); },
    // Fenster zu: Wer noch wartet oder am Tisch sitzt, steht auf
    weg() { if (!R) return; zublatt(); const t = T; T = null; if (t) { t.tot = true; O.netz.tue(t.sp, 'weg', {}, null).catch(() => {}).then(() => O.netz.alle()).catch(() => {}); } clearInterval(takt); clearInterval(uhrtakt); runde++; spielt = 0; welt?.ende(); welt = null; waechter?.disconnect(); R = null; }, zurueck,
  };
})();
