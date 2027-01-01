// Spiel „Betrunken nach Hause“: jeder läuft allein am eigenen Handy. app.js öffnet es mit HEIMWEG.offen() und kümmert sich um die Rangliste.
// Hier stehen Oberfläche und Töne. Regeln und 3D stehen in heimweg-3d.js, das erst beim Öffnen lädt.
const HEIMWEG = (() => {
'use strict';
const HTML = `<section id="hw-halle"><div class="hw-blatt"><h2>Betrunken nach Hause</h2><p id="hw-hinfo">Wie weit kommst du? Mit jedem Meter schwankt es mehr.</p>
<button class="hw-gold" id="hw-los">Loslaufen</button>
<h3>Rangliste</h3><ol id="hw-liste"></ol><p id="hw-netz" role="status"></p>
<h3>So geht’s</h3><ul id="hw-regeln"><li><b>Lenken:</b> Links oder rechts auf den Bildschirm drücken und halten. Gegensteuern nicht vergessen, es zieht dich immer irgendwohin.</li><li><b>Drei Leben:</b> Jeder Zusammenstoß kostet eins. Beim dritten ist Schluss.</li><li><b>Hicks:</b> Wer hickst, macht einen Satz zur Seite. Die Blase zeigt kurz vorher, wohin.</li><li><b>Knapp vorbei:</b> Haarscharf ausgewichen gibt 5 Meter extra.</li><li><b>Döner:</b> Senkt die Promille, das Bild wird ruhiger.</li><li><b>Wasser:</b> Gibt ein verlorenes Leben zurück.</li><li><b>Wegbier:</b> 8 Sekunden zählen die Meter doppelt, dafür schwankst du mehr.</li></ul></div></section>
<section id="hw-spiel" hidden><header><div><div class="hw-weit"><b id="hw-meter">0</b><span>m</span></div><div id="hw-ziel"></div></div><div id="hw-leben" role="img" aria-label="3 Leben"></div></header>
<div id="hw-promille"><b id="hw-pwert">0,9 ‰</b><i><u id="hw-pbalken"></u></i><span id="hw-mal" hidden>x2</span></div>
<div id="hw-ruf" aria-live="polite"></div><div id="hw-blase" hidden>Hicks!</div>
<div class="hw-lenk" id="hw-links"><svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8"/></svg></div><div class="hw-lenk" id="hw-rechts"><svg viewBox="0 0 24 24"><path d="M9 4l8 8-8 8"/></svg></div>
<div id="hw-tipp">Links oder rechts halten zum Lenken</div>
<div id="hw-pause" hidden><h2>Pause</h2><button class="hw-gold" id="hw-weiter">Weiterlaufen</button><button class="hw-alt" id="hw-schluss">Lauf beenden</button></div>
<div id="hw-ende" hidden><p id="hw-ewo"></p><div class="hw-weit"><b id="hw-emeter">0</b><span>m</span></div><p id="hw-etext"></p><button class="hw-gold" id="hw-nochmal">Nochmal</button><button class="hw-alt" id="hw-zurliste">Zur Rangliste</button></div></section>
<button class="shut" id="hw-zu" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>`;
const SPRUCH = { laterne: ['Die Laterne stand gestern noch nicht da.', 'Du hast die Laterne umarmt. Sie dich nicht.'], tonne: ['Die Tonne hatte Vorfahrt.', 'Heute war Müllabfuhr. Mit dir.'], roller: ['Wer parkt hier bitte seinen Scooter?', 'Der Scooter war schneller. Im Stehen.'], huetchen: ['Gefällt von einem Hütchen.', 'Das Hütchen war stärker.'], bake: ['Baustelle gefunden. Mit dem Schienbein.', 'Die Umleitung galt auch für dich.'], saeule: ['Du wolltest nur kurz die Plakate lesen.', 'Litfaßsäule: eins. Du: null.'], fahrer: ['Essen kommt an. Du nicht.', 'Der Lieferdienst hatte es eilig.'], kumpel: ['Ihr kennt euch jetzt und geht zurück in die Kneipe.', 'Neuer Freund gefunden. Heimweg vergessen.'], taxi: ['So ruft man kein Taxi.', 'Das Taxi war eigentlich eine gute Idee.'] };
const AUTSCH = ['Autsch!', 'Uff!', 'Hoppla!', 'Rums!', 'Aua!'], GUT = { doener: ['Döner!', 'Der Kopf wird klarer'], wasser: ['Wasser!', 'Neues Leben'], bier: ['Wegbier!', 'Meter zählen doppelt'] };
const $ = i => document.getElementById('hw-' + i), ZAHL = new Intl.NumberFormat('de-DE'), zahl = n => ZAHL.format(Math.floor(n)), wahl = a => a[Math.floor(Math.random() * a.length)], komma = p => p.toFixed(1).replace('.', ',');
const krug = leer => `<svg viewBox="0 0 27 30" class="${leer ? 'leer' : ''}"><path d="M19 12h3.500a2.500 2.500 0 012.500 2.500v6a2.500 2.500 0 01-2.500 2.500H19" fill="none" stroke="#ffe9b8" stroke-width="2.600"/><rect x="4" y="9" width="15" height="19" rx="3" fill="${leer ? '#ffffff30' : '#ffb01f'}" stroke="#ffe9b8" stroke-width="1.600"/>${leer ? '' : '<path d="M8.500 14v9M12 14v9M15 14v9" stroke="#ffd978" stroke-width="1.600" stroke-linecap="round"/><path d="M3 10a3.500 3.500 0 013-5.500A4.500 4.500 0 0114 4a4 4 0 016 5c0 3-2.500 2.500-3 1.500-1 2.500-4 2.500-5 0-1.500 2.500-4 2-4.500 0C6.500 12.500 3.500 12 3 10z" fill="#fffaf0"/>'}</svg>`;

// ---------- Musik und Geräusche, auf dem Handy erzeugt. Die Blaskapelle leiert mehr, je betrunkener man ist. ----------
const KLANG = (() => {
  let c = null, aus = null, mus = null, filt = null, offen = false, uhr = 0, buf = null, naechst = 0, takt = 0, spielt = false, stark = 0;
  const an = () => offen && TON.on;      // den Schalter hat die App (toene.js)
  const rausch = () => { if (!buf) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const n = c.createBufferSource(); n.buffer = buf; n.loop = true; return n; };
  const huell = (ziel, t, p) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); for (const [s, v] of p) g.gain.linearRampToValueAtTime(v, t + s); g.connect(ziel); return g; };
  const ton = (t, art, f0, f1, l, p, ziel = aus) => { const o = c.createOscillator(); o.type = art; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + l); o.connect(huell(ziel, t, p)); o.start(t); o.stop(t + l + .05); return o; };
  const zisch = (t, art, f, q, l, p, ziel = aus) => { const n = rausch(), b = c.createBiquadFilter(); b.type = art; b.frequency.value = f; b.Q.value = q; n.connect(b).connect(huell(ziel, t, p)); n.start(t, Math.random()); n.stop(t + l + .05); };
  const wach = () => { if (!an()) return; try { if (!c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {} c = new A(); const k = c.createDynamicsCompressor(); aus = c.createGain(); aus.gain.value = .6; aus.connect(k).connect(c.destination); mus = c.createGain(); mus.gain.value = 0; filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 2600; filt.connect(mus).connect(aus); } if (c.state !== 'running') c.resume().catch(() => {}); } catch { c = null; } };
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(e, wach, { capture: true, passive: true });
  const G = {
    schritt: t => { zisch(t, 'lowpass', 700 + Math.random() * 300, .8, .07, [[.004, .16], [.06, 0]]); },
    hicks: t => { ton(t, 'square', 260, 760, .09, [[.01, .13], [.08, 0]]); ton(t + .07, 'sine', 900, 420, .1, [[.01, .2], [.09, 0]]); },
    rums: t => { ton(t, 'sine', 170, 42, .3, [[.004, .9], [.28, 0]]); zisch(t, 'lowpass', 1600, .7, .2, [[.003, .6], [.18, 0]]); },
    tonne: t => { G.rums(t); for (let i = 0; i < 5; i++) zisch(t + .1 + i * .09, 'bandpass', 500 + Math.random() * 900, 3, .08, [[.004, .35], [.07, 0]]); }, huetchen: t => { ton(t, 'triangle', 320, 90, .16, [[.004, .6], [.15, 0]]); },
    laterne: t => { for (const [f, v] of [[392, .4], [1010, .22], [1750, .14], [2650, .08]]) ton(t, 'sine', f, f * .995, 1.5, [[.002, v], [1.4, 0]]); G.huetchen(t); }, bake: t => { G.rums(t); for (let i = 0; i < 3; i++) ton(t + i * .08, 'triangle', 700 - i * 120, 300, .12, [[.003, .3], [.1, 0]]); },
    roller: t => { G.bake(t); for (const d of [.1, .22]) ton(t + d, 'sine', 2100, 2090, .4, [[.002, .2], [.38, 0]]); }, fahrer: t => { G.roller(t); }, saeule: t => G.rums(t), taxi: t => { G.rums(t); ton(t, 'sawtooth', 320, 300, .5, [[.02, .2], [.45, .15], [.5, 0]]); }, kumpel: t => { G.huetchen(t); G.hicks(t + .18); },
    hupe: t => { for (const d of [0, .22]) for (const f of [392, 494]) ton(t + d, 'sawtooth', f, f, .16, [[.01, .1], [.14, .1], [.16, 0]]); },
    knapp: (t, n = 1) => { const f = 520 * Math.pow(1.122, Math.min(n, 9)); ton(t, 'triangle', f, f * 1.5, .12, [[.005, .3], [.11, 0]]); },
    bier: t => { zisch(t, 'highpass', 4200, .7, .5, [[.01, .3], [.45, 0]]); for (let i = 0; i < 4; i++) ton(t + i * .09, 'triangle', [523, 659, 784, 1047][i], [523, 659, 784, 1047][i], .18, [[.005, .3], [.16, 0]]); }, doener: t => { for (let i = 0; i < 3; i++) zisch(t + i * .11, 'bandpass', 1900, 1.2, .08, [[.006, .4], [.07, 0]]); for (let i = 0; i < 3; i++) ton(t + .1 + i * .1, 'triangle', [392, 494, 587][i], [392, 494, 587][i], .2, [[.005, .3], [.18, 0]]); },
    wasser: t => { for (let i = 0; i < 4; i++) ton(t + i * .1, 'sine', 300 + i * 70, 620 + i * 90, .1, [[.02, .4], [.09, 0]]); }, bordstein: t => ton(t, 'sine', 120, 60, .12, [[.004, .5], [.11, 0]]),
    viertel: t => { [392, 523, 659, 784].forEach((f, i) => { ton(t + i * .11, 'sawtooth', f, f, .22, [[.01, .12], [.18, .08], [.22, 0]]); ton(t + i * .11, 'triangle', f / 2, f / 2, .22, [[.01, .25], [.22, 0]]); }); },
    ende: t => { [[0, 392], [.28, 370], [.56, 349], [.84, 262]].forEach(([d, f], i) => { const l = i === 3 ? .9 : .26, o = ton(t + d, 'sawtooth', f, i === 3 ? f * .9 : f, l, [[.03, .2], [l * .8, .16], [l, 0]]), v = c.createOscillator(), g = c.createGain(); v.frequency.value = 6; g.gain.value = 9; v.connect(g).connect(o.frequency); v.start(t + d); v.stop(t + d + l); }); },
    klick: t => ton(t, 'triangle', 700, 900, .05, [[.003, .2], [.045, 0]]),
  };
  // Eigene kleine Polka: Tuba auf die Eins, Akkord auf die Und, oben eine Klarinette
  const A = [[196, [392, 494, 587]], [147, [392, 494, 587]], [220, [440, 523, 740]], [147, [440, 523, 740]], [220, [440, 523, 740]], [147, [440, 523, 740]], [196, [392, 494, 587]], [147, [392, 494, 587]], [196, [392, 494, 587]], [247, [392, 494, 698]], [131, [392, 523, 659]], [196, [392, 523, 659]], [147, [392, 494, 587]], [147, [370, 523, 587]], [196, [392, 494, 587]], [98, [392, 494, 587]]];
  const MEL = [587, 0, 494, 587, 784, 0, 587, 0, 659, 0, 523, 659, 880, 0, 740, 0, 740, 0, 587, 740, 1047, 0, 880, 0, 784, 740, 784, 880, 988, 0, 0, 0, 988, 0, 784, 988, 1175, 0, 988, 0, 1047, 0, 784, 1047, 1319, 0, 1047, 0, 988, 0, 784, 587, 880, 0, 740, 587, 784, 0, 587, 494, 392, 0, 0, 0];
  const kapelle = () => {
    if (c && !an()) { leise(); return; } if (!spielt || !an() || !c || c.state !== 'running' || document.hidden) { naechst = 0; return; } const lang = .215; if (!naechst || naechst < c.currentTime) naechst = c.currentTime + .05;
    while (naechst < c.currentTime + .28) { const i = takt++ % 64, t = naechst + Math.random() * .03 * stark, sch = f => f * Math.pow(2, (Math.sin(takt * .31) * 65 * stark + (Math.random() - .5) * 26 * stark) / 1200), a = A[i >> 2]; if (i % 4 === 0) ton(t, 'triangle', sch(a[0] / 2), sch(a[0] / 2), lang * 1.5, [[.02, .8], [lang, .5], [lang * 1.5, 0]], filt); if (i % 4 === 2) { for (const f of a[1]) ton(t, 'sawtooth', sch(f), sch(f), lang * .6, [[.012, .085], [lang * .55, 0]], filt); zisch(t, 'highpass', 5000, .7, .05, [[.002, .09], [.045, 0]], filt); } if (MEL[i]) ton(t, 'square', sch(MEL[i]), sch(MEL[i]), lang * .95, [[.02, .075], [lang * .7, .055], [lang * .95, 0]], filt); naechst += lang * (1 + .05 * stark * Math.sin(takt * .5)); }
  };
  const leise = () => { c?.close().catch(() => {}); c = null; buf = null; naechst = 0; };
  return {
    auf() { offen = true; wach(); }, zu() { offen = spielt = false; clearInterval(uhr); uhr = 0; leise(); },
    spiel(n, x) { if (an() && c && G[n] && !document.hidden) try { G[n](c.currentTime + .01, x); } catch {} },
    musik(ja) { spielt = ja; clearInterval(uhr); uhr = ja ? setInterval(kapelle, 90) : 0; if (ja) wach(); if (c) mus.gain.setTargetAtTime(ja ? .34 : 0, c.currentTime, .15); },
    stark(s) { stark = s; if (c) { filt.frequency.value = 3000 - 1900 * s; if (spielt) mus.gain.setTargetAtTime(.34, c.currentTime, .2); } },
  };
})();

// ---------- Laden ----------
let app = null, W = null, M = null, kannvas = null, lade3d = null, grob = 0;
// Nimmt das Handy die Grafik weg (lange im Hintergrund), wird beim nächsten Lauf alles neu aufgebaut
const weggenommen = e => { e.preventDefault(); kannvas?.remove(); kannvas = null; lade3d = null; if (!W) return; steh(); if (L && !L.ende && da === 'spiel') { L.ende = 'bank'; schluss(); } else if (da === 'halle') L = null; };
const laden = () => lade3d ||= (async () => {
  M ||= await import('./heimweg-3d.js?v=116'); await document.fonts.load('400 40px Siegerschrift'); const c = document.createElement('canvas'); c.id = 'hw-bild'; M.BILD.start(c); c.addEventListener('webglcontextlost', weggenommen); kannvas = c; M.BILD.dpr = Math.min(devicePixelRatio || 1, 2) - grob;
})().catch(e => { lade3d = null; throw e; });
const masse = () => { const r = W?.getBoundingClientRect(); if (r?.width && kannvas) M.BILD.groesse(Math.round(r.width), Math.round(r.height)); };
const dran = () => { if (kannvas.parentNode !== W) { W.prepend(kannvas); masse(); } };

// ---------- Ablauf ----------
let da = 'halle', L = null, bild = 0, letzt = 0, paus = false, fertig = 0, meterAlt = -1, lebenAlt = -1, schritt = 0, blaseBis = 0, tippBis = 0, rekordDa = false, zeiten = [], rest = 0, bestVor = 0, platzVor = 0, leute = []; const druck = new Map(), taste = { l: 0, r: 0 };
const ruf = (t, k, kurz) => { const r = $('ruf'); r.className = kurz ? 'kurz' : ''; r.textContent = t; if (k) { const s = document.createElement('small'); s.textContent = k; r.append(s); } void r.offsetWidth; r.classList.add('an'); };
const zeig = s => { da = s; for (const q of ['halle', 'spiel']) $(q).hidden = q !== s; $(s).scrollTop = 0; if (s === 'halle') liste(); };
const steh = () => { cancelAnimationFrame(bild); bild = 0; }, fahr = () => { if (!bild) { letzt = 0; bild = requestAnimationFrame(takt); } };
const lenk = an => { for (const q of ['links', 'rechts', 'promille']) $(q).hidden = !an; };
const halle = async () => { KLANG.musik(false); zeig('halle'); try { await laden(); } catch { return; } if (!W || da !== 'halle') return; dran(); L = new M.Lauf(); L.z = L.strecke = 190; M.BILD.modus = 'ruhe'; M.BILD.ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches; M.BILD.neu(L); fahr(); };
const los = async b => {
  const alt = b.textContent; b.disabled = true; b.textContent = 'Die Stadt wird aufgebaut …'; $('netz').textContent = '';
  try { await laden(); } catch { if (W) { b.disabled = false; b.textContent = alt; $('netz').textContent = navigator.onLine === false ? 'Keine Verbindung. Versuch es gleich noch mal.' : 'Das Spiel lässt sich auf diesem Handy gerade nicht starten.'; if (da !== 'halle') zeig('halle'); } return; }
  if (!W) return; b.disabled = false; b.textContent = alt; dran(); leute = app.leute(); platzVor = leute.findIndex(p => p.me); bestVor = Math.max(leute[platzVor]?.points || 0, app.best());
  L = new M.Lauf(); M.BILD.modus = 'lauf'; M.BILD.neu(L); paus = false; fertig = blaseBis = rest = 0; meterAlt = lebenAlt = -1; rekordDa = false; druck.clear(); for (const q of ['pause', 'ende', 'blase']) $(q).hidden = true; $('leben').hidden = $('zu').hidden = false; lenk(true); $('tipp').classList.remove('weg'); tippBis = 4.5; zeig('spiel'); KLANG.musik(true); ruf('Ab nach Hause!'); fahr();
};
const melde = e => {
  M.BILD.ereignis(e);
  if (e.art === 'treffer') { KLANG.spiel(e.ding.art); if (L.leben > 0) ruf(wahl(AUTSCH), L.leben === 1 ? 'Letztes Leben' : '', true); try { navigator.vibrate?.(60); } catch {} }
  if (e.art === 'gut') { KLANG.spiel(e.ding.art); ruf(...GUT[e.ding.art], true); }
  if (e.art === 'knapp') { KLANG.spiel('knapp', e.n); ruf(e.n > 2 ? `Knapp x${e.n}` : 'Knapp!', '+5 m', true); } if (e.art === 'hupe' || e.art === 'bordstein') KLANG.spiel(e.art);
  if (e.art === 'hicks') { KLANG.spiel('hicks'); $('blase').className = e.seite > 0 ? 'r' : ''; $('blase').hidden = false; blaseBis = .95; }
  if (e.art === 'viertel') { KLANG.spiel('viertel'); if (e.runde) ruf('Endlich daheim!', 'Moment … falsche Straße. +100 m'); else ruf(e.name, `${komma(L.promille)} Promille`); }
  if (e.art === 'ende') aus(1.7);
};
const aus = s => { KLANG.musik(false); KLANG.spiel('ende'); fertig = s; $('blase').hidden = true; lenk(false); $('tipp').classList.add('weg'); if (L.m >= 1 && Math.floor(L.m) > bestVor) app.merken(Math.floor(L.m)); };
const schluss = () => {
  const m = Math.floor(L.m); fertig = 0; $('ewo').textContent = wahl(SPRUCH[L.ende] || ['Du hast dich auf eine Bank gesetzt.']); $('emeter').textContent = zahl(m); let t = '';
  if (m > bestVor) { app.melden(m); const platz = app.leute().findIndex(l => l.me) + 1; t = platz === 1 ? 'Neuer Rekord! Du bist auf Platz 1.' : `${bestVor ? 'Dein neuer Bestwert' : 'Dein erster Lauf'}, Platz ${platz}.` + (bestVor && platz - 1 < platzVor ? ' Aufgestiegen!' : ''); } else if (bestVor) t = `Dein Bestwert bleibt ${zahl(bestVor)} m.`;
  $('etext').textContent = t; $('pause').hidden = true; $('ende').hidden = false; $('leben').hidden = true; $('zu').hidden = false; $('ruf').className = $('ruf').textContent = ''; lenk(false);
};
const anzeige = () => {
  const m = Math.floor(L.m);
  if (m !== meterAlt) { meterAlt = m; $('meter').textContent = zahl(m); const vor = leute.filter(q => !q.me && q.points > m).pop(), z = vor ? `Noch ${zahl(vor.points - m)} m bis ${vor.name}` : leute.length > 1 ? 'Du führst!' : ''; if ($('ziel').textContent !== z) $('ziel').textContent = z; if (bestVor && m > bestVor && !rekordDa) { rekordDa = true; ruf('Bestwert!', 'Ab hier zählt jeder Meter'); } }
  if (L.leben !== lebenAlt) { lebenAlt = L.leben; $('leben').innerHTML = [0, 1, 2].map(i => krug(i >= L.leben)).join(''); $('leben').setAttribute('aria-label', `${L.leben} Leben`); }
  const p = L.promille; $('pwert').textContent = komma(p) + ' ‰'; $('pbalken').style.clipPath = `inset(0 ${(100 - Math.min(1, p / 4) * 100).toFixed(1)}% 0 0 round 4px)`; $('mal').hidden = !(L.doppelt > 0);
};
const ein = () => { let l = taste.l, r = taste.r; for (const s of druck.values()) s < 0 ? l = 1 : r = 1; return r - l; };
function takt(t) {
  bild = 0; if (!W || !L || document.hidden) return; bild = requestAnimationFrame(takt); const roh = letzt ? (t - letzt) / 1000 : 1 / 60, dt = Math.min(.05, roh); letzt = t; if (paus) return;
  if (da === 'halle') { if ($('halle').scrollTop < 420) M.BILD.bild(dt); return; }
  const e = ein(); if (!L.ende) { rest += dt; while (rest >= 1 / 120) { rest -= 1 / 120; L.schritt(1 / 120, e); if (L.ende) break; } schritt += dt * (5.2 + L.v * .62); if (schritt > Math.PI) { schritt -= Math.PI; KLANG.spiel('schritt'); } KLANG.stark(L.stark); }
  const er = L.ereignis; L.ereignis = []; for (const q of er) melde(q); M.BILD.bild(dt, e); anzeige(); $('links').classList.toggle('an', e < 0); $('rechts').classList.toggle('an', e > 0);
  if (blaseBis > 0) { blaseBis -= dt; if (blaseBis <= 0) $('blase').hidden = true; else { const [x, y] = M.BILD.kopf(); $('blase').style.transform = `translate(${Math.round(Math.max(6, Math.min(W.clientWidth - 120, x - 50)))}px,${Math.round(y - 62)}px)`; } }
  if (tippBis > 0 && (tippBis -= dt) <= 0) $('tipp').classList.add('weg'); if (fertig > 0 && (fertig -= dt) <= 0) schluss();
  // Ruckelt es, rechnet das Handy etwas gröber
  zeiten.push(roh); if (zeiten.length >= 70) { const m = zeiten.sort((a, b) => a - b)[40]; zeiten = []; if (m > .0235 && M.BILD.dpr > 1) { grob += .3; M.BILD.dpr = Math.max(1, M.BILD.dpr - .3); masse(); } }
}
const halt = () => { if (da !== 'spiel' || !L || L.ende || paus) return; paus = true; druck.clear(); taste.l = taste.r = 0; $('pause').hidden = false; $('zu').hidden = true; KLANG.musik(false); steh(); if (L.m >= 1 && Math.floor(L.m) > bestVor) app.merken(Math.floor(L.m)); };
const weiter = () => { paus = false; $('pause').hidden = true; $('zu').hidden = false; KLANG.musik(true); fahr(); };
const liste = () => { if (!W) return; $('netz').textContent = app.netz(); $('liste').innerHTML = app.leute().map((l, i) => `<li${l.me ? ' class="ich"' : ''}><i>${l.points ? i + 1 : ''}</i><span class="kpl">${l.disc}</span><b>${l.html}</b>${l.points ? `<span>${zahl(l.points)} m</span>` : '<span class="leer">Noch kein Lauf</span>'}</li>`).join(''); };
// Schließen heißt im Spiel erst einmal Pause, true: das Blatt darf zu
const zurueck = () => { if (!W || da !== 'spiel') return true; if (!L.ende) halt(); else if (!fertig) halle(); return false; };
const bau = () => {
  W = document.createElement('div'); W.id = 'hw'; W.innerHTML = HTML; da = 'halle'; L = null; const q = i => W.querySelector('#hw-' + i), feld = q('spiel'), seite = e => { const r = feld.getBoundingClientRect(); return e.clientX - r.left < r.width / 2 ? -1 : 1; };
  q('los').onclick = e => los(e.currentTarget); q('nochmal').onclick = e => los(e.currentTarget); q('zurliste').onclick = halle; q('weiter').onclick = weiter; q('zu').onclick = () => { if (zurueck()) app.zu(); };
  q('schluss').onclick = () => { paus = false; $('pause').hidden = true; L.ende = 'bank'; M.BILD.ereignis({ art: 'ende', seite: 1 }); aus(1.2); fahr(); };
  feld.addEventListener('pointerdown', e => { if (e.target.closest('button,#hw-pause,#hw-ende')) return; e.preventDefault(); druck.set(e.pointerId, seite(e)); tippBis = Math.min(tippBis, 1.2); }); feld.addEventListener('pointermove', e => { if (druck.has(e.pointerId)) druck.set(e.pointerId, seite(e)); });
  feld.addEventListener('contextmenu', e => e.preventDefault()); feld.addEventListener('touchstart', e => { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
};
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => druck.delete(e.pointerId)); addEventListener('resize', () => { if (W && kannvas) masse(); });
const tasten = (e, v) => { if (!W || da !== 'spiel') return; if (e.key === 'ArrowLeft') taste.l = v; else if (e.key === 'ArrowRight') taste.r = v; else return; e.preventDefault(); }; addEventListener('keydown', e => tasten(e, 1)); addEventListener('keyup', e => tasten(e, 0));
document.addEventListener('visibilitychange', () => { if (!W) return; if (document.hidden) { halt(); steh(); } else if (L && !paus) fahr(); });
return {
  offen: a => { app = a; bau(); KLANG.auf(); queueMicrotask(halle); return W; }, liste, zurueck, get lauf() { return L; },
  weg: () => { steh(); KLANG.zu(); if (L && da === 'spiel' && !L.ende && Math.floor(L.m) > bestVor) app.merken(Math.floor(L.m)); W = null; L = null; paus = false; druck.clear(); if (kannvas) { kannvas.remove(); M.BILD.frei(); } },
};
})();
