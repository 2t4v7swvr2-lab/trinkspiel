// Spiel „Barkeeper“: jeder spielt allein am eigenen Handy. app.js öffnet es mit BARKEEPER.offen() und kümmert sich um die Rangliste.
// Bühne: 390 Punkte breit, y = 0 ist die Kante, an der die Gäste stehen, nach unten positiv. Die Maße passen zu raum.py (3D-Bild).
const BARKEEPER = (() => {
'use strict';
const HTML = `<section id="bk-halle"><img class="kopf" src="plakat-barkeeper.webp" alt="">
<h2 id="bk-titel">Barkeeper</h2><div id="bk-ergebnis" hidden><b id="bk-epunkte"></b><p id="bk-etext"></p></div>
<p id="bk-info">Sechs Getränke, zehn Gäste und keine Geduld. Schieb jedem das Richtige über die Theke und sammle Trinkgeld.</p>
<button class="gold" id="bk-los">Schicht beginnen</button>
<h3>Rangliste</h3><p class="unter">Meistes Trinkgeld in einer Schicht</p><ol id="bk-liste"></ol><p id="bk-netz" role="status"></p>
<h3>So läuft der Laden</h3><ul id="bk-regeln"><li><b>Servieren:</b> Zieh ein Glas in Richtung Gast und lass los. Oder tipp erst das Glas an, dann den Gast.</li><li><b>Trinkgeld:</b> Je schneller, desto mehr. Jeder fünfte Treffer in Folge erhöht den Faktor, bis zu 5x.</li><li><b>Sterne:</b> Geht ein Gast wütend, verlierst du einen. Nach dem dritten ist Feierabend.</li><li><b>Falsches Glas:</b> Kostet den Faktor und einen Teil der Geduld.</li><li><b>Glocke:</b> Zehn richtige Gläser laden sie auf. Ein Tipp gibt eine Lokalrunde: Alle an der Theke bekommen sofort, was sie wollen.</li><li><b>Stammgast mit Goldkette:</b> Hat es eilig, zahlt aber dreifach.</li><li><b>Später:</b> Doppelte Bestellungen, Gäste, die es sich anders überlegen, und ein umgeräumtes Regal.</li></ul></section>
<section id="bk-spiel" hidden><div id="bk-buehne"><img id="bk-raum" src="barkeeper-raum.webp" alt=""><canvas id="bk-bild"></canvas></div>
<header><div id="bk-kasse"><b id="bk-punkte">0 €</b><span id="bk-faktor"></span></div><div id="bk-sterne" role="img" aria-label="3 Sterne"></div></header>
<div id="bk-ruf" aria-live="polite"></div><div id="bk-tipp"></div>
<div id="bk-pause" hidden><h2>Pause</h2><button class="gold" id="bk-weiter">Weiter ausschenken</button><button class="alt" id="bk-schluss">Schicht beenden</button></div></section>
<button class="shut" id="bk-zu" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>`;

// ---- Maße ----
const B = 390, UNTEN = 368, OBEN = 262;                       // Breite, Platz unter und über der Gästekante
const PLAETZE = [-142, -47.5, 47.5, 142], E = 34;             // Plätze an der Theke, E = Punkte je 3D-Einheit an der Gästekante
const FAECHER = [[-130, 341, 73.9], [-36, 341, 73.9], [58, 341, 73.9], [-130, 249, 61.8], [-36, 249, 61.8], [58, 249, 61.8]];   // x, y, Punkte je Einheit
const GLOCKE = [146, 318, 62];
const SORTEN = ['wein', 'bier', 'mische', 'weizen', 'spritz', 'sekt'], NAME = { bier: 'Bier', wein: 'Wein', mische: 'Mische', weizen: 'Weizen', spritz: 'Spritz', sekt: 'Sekt' };
const FARBE = { bier: '#ff9d1e', wein: '#b3122d', mische: '#7a3b1c', weizen: '#ffb04a', spritz: '#ff6a2a', sekt: '#ffd27a' };
const LAUNEN = ['warte', 'eilig', 'wut', 'froh', 'hand'], GAESTE = 10, GOLD = 9;

const klemm = (x, a, b) => Math.max(a, Math.min(b, x)), misch = (a, b, t) => a + (b - a) * t, zufall = a => a[Math.floor(Math.random() * a.length)];
const weich = t => 1 - (1 - t) ** 3, feder = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, euro = n => Math.round(n).toLocaleString('de-DE') + ' €';
const BILD = {}; let bereit = null;
const lade = () => bereit ||= Promise.all([...SORTEN, 'glocke', 'muenze', ...Array.from({ length: GAESTE }, (_, g) => LAUNEN.map(l => `g${g}-${l}`)).flat()].map(async n => { const i = new Image(); i.src = `barkeeper-${n}.webp`; await i.decode(); BILD[n] = i; })).catch(e => { bereit = null; throw e; });

// ---- Ablauf, unabhängig von der Anzeige ----
class Schicht {
  constructor(melde, lernen) { this.melde = melde; this.punkte = 0; this.sterne = 3; this.serie = 0; this.beste = 0; this.glocke = 0; this.runde = 1; this.bedient = 0; this.inRunde = 0; this.zeit = 0; this.naechster = .2; this.gaeste = [null, null, null, null]; this.fliegt = []; this.weg = []; this.regal = ['wein', 'bier', 'mische', null, null, null]; this.neu = [0, 0, 0, 0, 0, 0]; this.lernen = lernen; this.ende = false; this.letzte = []; }
  get faktor() { return Math.min(5, 1 + Math.floor(this.serie / 5)); }
  get sorten() { return this.regal.filter(Boolean); }
  get geduld() { return Math.max(1.8, 11.5 * .925 ** (this.runde - 1)); }
  get hoechstens() { return Math.min(4, 1 + this.runde); }
  get pause() { return Math.max(.3, 2.3 * .9 ** (this.runde - 1)); }
  komm() {
    const frei = [0, 1, 2, 3].filter(i => !this.gaeste[i]), i = this.lernen ? 2 : zufall(frei), da = new Set([...this.gaeste, ...this.weg].filter(Boolean).map(g => g.wer));
    const stamm = this.runde > 1 && !da.has(GOLD) && Math.random() < .09;
    const wer = stamm ? GOLD : this.lernen ? 1 : zufall([...Array(GAESTE - 1).keys()].filter(k => !da.has(k) && !this.letzte.includes(k)));
    this.letzte = [...this.letzte, wer].slice(-3);
    const S = this.sorten, will = [this.lernen ? 'bier' : this.runde > 1 && this.runde < 5 && Math.random() < .4 ? this.frisch || zufall(S) : zufall(S)];
    if (!stamm && this.runde >= 3 && Math.random() < Math.min(.4, .12 + .05 * (this.runde - 3))) will.push(zufall(S));
    const voll = this.geduld * (stamm ? .72 : will.length > 1 ? 1.45 : 1) * misch(.92, 1.12, Math.random());
    this.gaeste[i] = { wer, platz: i, will: will.map(s => ({ s, da: false })), voll, rest: voll, alter: 0, laune: 'warte', stamm, dreh: this.runde >= 4 && will.length < 2 && Math.random() < .18 ? voll * .45 : 0, seite: i < 2 ? -1 : 1, ruck: 0, stand: Math.random() * 6 };
    this.melde('kommt', this.gaeste[i]);
  }
  wirf(fach, platz, von) { const s = this.regal[fach]; if (!s || this.neu[fach] > 0) return false; this.neu[fach] = .32; this.fliegt.push({ s, platz, t: 0, dauer: .36, von }); this.melde('wurf'); return true; }
  kommtAn(f) {
    const g = this.gaeste[f.platz];
    if (!g || g.alter < .15) { this.serie = 0; this.melde('scherben', f); return; }
    const w = g.will.find(w => !w.da && w.s === f.s);
    if (!w) { this.serie = 0; g.rest -= g.voll * .3; g.ruck = .5; this.melde('falsch', { g, f }); if (g.rest <= 0) this.geht(g); return; }
    w.da = true; this.serie++; this.beste = Math.max(this.beste, this.serie); if (this.glocke < 10 && ++this.glocke === 10) this.melde('glocke');
    if (this.serie % 5 === 0 && this.serie <= 20) this.melde('faktor', this.faktor);
    if (g.will.every(w => w.da)) this.zahlt(g); else { g.rest = Math.min(g.voll, g.rest + g.voll * .12); this.melde('teil', { g, f }); }
  }
  zahlt(g) {
    const q = g.rest / g.voll, geld = (q > .7 ? 5 : q > .4 ? 3 : 2) * g.will.length * (g.stamm ? 3 : 1) * this.faktor;
    this.punkte += geld; this.bedient++; this.inRunde++; g.laune = 'froh'; g.raus = 0; this.gaeste[g.platz] = null; this.weg.push(g); this.melde('bezahlt', { g, geld, schnell: q > .7 }); this.lernen = false;
    if (this.inRunde >= 5 + this.runde) { this.inRunde = 0; this.runde++; const dazu = { 2: 'weizen', 3: 'spritz', 4: 'sekt' }[this.runde]; this.frisch = dazu; if (dazu) { const i = SORTEN.indexOf(dazu); this.regal[i] = dazu; this.neu[i] = .5; } let um = false; if (this.runde >= 6 && this.runde % 2 === 0) { um = true; for (let i = 5; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.regal[i], this.regal[j]] = [this.regal[j], this.regal[i]]; } this.neu.fill(.5); } this.melde('runde', { dazu, um }); }
  }
  geht(g) { g.laune = 'wut'; g.raus = 0; g.rest = 0; this.gaeste[g.platz] = null; this.weg.push(g); this.serie = 0; this.sterne--; this.melde('sauer', g); if (this.sterne <= 0) { this.ende = true; this.melde('ende'); } }
  laeute() { const da = this.gaeste.filter(g => g && g.alter > .15); if (this.glocke < 10 || !da.length) return false; this.glocke = 0; this.melde('lokalrunde', da); for (const g of da) { for (const w of g.will) w.da = true; this.zahlt(g); } return true; }
  schritt(dt) {
    this.zeit += dt; for (let i = 0; i < 6; i++) this.neu[i] = Math.max(0, this.neu[i] - dt);
    for (const f of [...this.fliegt]) if ((f.t += dt / f.dauer) >= 1) { this.fliegt.splice(this.fliegt.indexOf(f), 1); if (!this.ende) this.kommtAn(f); }
    for (const g of this.weg) g.raus += dt; this.weg = this.weg.filter(g => g.raus < (g.laune === 'froh' ? 1.35 : 1.15));
    if (this.ende) return;
    for (const g of this.gaeste) if (g) {
      g.alter += dt; g.ruck = Math.max(0, g.ruck - dt); if (!this.lernen && g.alter > .4) g.rest -= dt;
      if (g.dreh && g.rest < g.dreh && !this.fliegt.some(f => f.platz === g.platz)) { g.dreh = 0; g.will[0].s = zufall(this.sorten.filter(s => s !== g.will[0].s)); g.neuwunsch = .7; g.rest += g.voll * .15; this.melde('anders', g); }
      if (g.neuwunsch) g.neuwunsch = Math.max(0, g.neuwunsch - dt);
      const l = g.rest < g.voll * .2 ? 'wut' : g.rest < g.voll * .5 ? 'eilig' : 'warte'; if (l !== g.laune) { g.laune = l; if (l === 'wut') this.melde('murrt', g); }
      if (g.rest <= 0) this.geht(g);
    }
    if (this.ende) return;
    const da = this.gaeste.filter(Boolean).length; this.naechster -= dt * (da ? 1 : 2.5);
    if (this.naechster <= 0 && da < (this.lernen ? 1 : this.hoechstens)) { this.komm(); this.naechster = this.pause * misch(.7, 1.3, Math.random()); }
  }
}

// ---- Anzeige ----
let app, W, c, x, S = null, lauft = false, zuletzt = 0, k = 1, ox = 0, oy = 0, dpr = 1, teile = [], zahlen = [], wackel = 0, griffe = new Map(), gewaehlt = -1, uhr = 0, anzeige = 0, schonGespielt = false, bestVor = 0, platzVor = 0;
const $ = i => W.querySelector('#bk-' + i), ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
const STERN = '<svg viewBox="0 0 24 24"><path d="M12 1.800l3.100 6.600 7.100.9-5.200 5 1.300 7.200L12 18l-6.300 3.500L7 14.300l-5.200-5 7.100-.9z"/></svg>';
const ton = n => TON.play(n);
const ruf = (t, unter = '', art = '') => { const r = $('ruf'); r.className = ''; r.textContent = t; if (unter) { const s = document.createElement('small'); s.textContent = unter; r.append(s); } void r.offsetWidth; r.className = 'an ' + art; };
const gx = g => PLAETZE[g.platz];
const streu = (px, py, n, farben, v = 150) => { if (ruhig) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, q = v * (.35 + Math.random() * .8); teile.push({ x: px, y: py, vx: Math.cos(a) * q, vy: Math.sin(a) * q * .7 - v * .6, t: 0, d: .45 + Math.random() * .4, f: zufall(farben), r: 1.5 + Math.random() * 3.2, g: 620 }); } };
const splitter = (px, py, s) => { streu(px, py, 14, [FARBE[s], FARBE[s], '#fff3d9'], 170); for (let i = 0; i < 9; i++) { const a = -Math.random() * 3.14; teile.push({ x: px, y: py, vx: Math.cos(a) * (60 + Math.random() * 130), vy: Math.sin(a) * (90 + Math.random() * 150), t: 0, d: .8, glas: 4 + Math.random() * 6, w: Math.random() * 6, vw: (Math.random() - .5) * 16, g: 700 }); } };
const muenzen = (px, py, n) => { for (let i = 0; i < n; i++) teile.push({ muenze: 1, x0: px + (Math.random() - .5) * 40, y0: py + (Math.random() - .5) * 20, bx: (Math.random() - .5) * 90, by: -50 - Math.random() * 50, t: -i * .045, d: .62 }); };

const melde = (was, d) => {
  if (was === 'kommt') ton('barkommt');
  if (was === 'wurf') ton('barwurf');
  if (was === 'teil') { ton('barstell'); zahlen.push({ t: 0, x: gx(d.g), y: -150, s: 'Und noch eins!', k: 15 }); }
  if (was === 'bezahlt') { const g = d.g; ton(g.stamm ? 'bargold' : 'barkasse'); muenzen(gx(g), -46, Math.min(10, 2 + Math.round(d.geld / 4))); zahlen.push({ t: 0, x: gx(g), y: -138, s: '+' + d.geld + ' €', k: g.stamm || d.geld > 19 ? 30 : 24 }); $('tipp').textContent = ''; }
  if (was === 'faktor') { ton('barfaktor'); ruf(d + 'x Trinkgeld', '', 'kurz'); }
  if (was === 'glocke') { ton('barbereit'); $('tipp').textContent = 'Glocke läuten: Lokalrunde!'; setTimeout(() => { if (W && $('tipp').textContent.startsWith('Glocke')) $('tipp').textContent = ''; }, 3200); }
  if (was === 'lokalrunde') { ton('barglocke'); ruf('Lokalrunde!', 'Alle bekommen sofort ihr Getränk'); for (const g of d) streu(gx(g), -60, 12, ['#ffd45e', '#fff3d9', '#ff9d1e'], 190); }
  if (was === 'falsch') { ton('barfalsch'); splitter(gx(d.g), 14, d.f.s); zahlen.push({ t: 0, x: gx(d.g), y: -138, s: 'Falsch!', k: 20, rot: 1 }); }
  if (was === 'scherben') { ton('barscherben'); splitter(PLAETZE[d.platz], 4, d.s); zahlen.push({ t: 0, x: PLAETZE[d.platz], y: -40, s: 'Da ist keiner', k: 16, rot: 1 }); }
  if (was === 'sauer') { ton('barsauer'); wackel = ruhig ? 0 : .45; zahlen.push({ t: 0, x: gx(d), y: -140, s: 'Mir reicht’s!', k: 18, rot: 1 }); sterne(true); }
  if (was === 'murrt') ton('barmurrt');
  if (was === 'anders') { ton('baranders'); zahlen.push({ t: 0, x: gx(d), y: -205, s: 'Doch lieber …', k: 15 }); }
  if (was === 'runde') { ton('barrunde'); ruf('Runde ' + S.runde, d.dazu ? 'Neu im Regal: ' + NAME[d.dazu] : d.um ? 'Das Regal ist umgeräumt' : 'Es wird voller'); }
  if (was === 'ende') { ton('barende'); ruf('Feierabend', '', 'lang'); griffe.clear(); const s = S; setTimeout(() => { if (S === s) schluss(); }, 1700); }
};
const sterne = knall => { const e = $('sterne'); e.innerHTML = [0, 1, 2].map(i => `<i class="${i < S.sterne ? 'an' : knall && i === S.sterne ? 'weg' : ''}">${STERN}</i>`).join(''); e.ariaLabel = S.sterne + (S.sterne === 1 ? ' Stern' : ' Sterne'); };

const masse = () => {
  const r = $('spiel').getBoundingClientRect(); if (!r.width) return; const oben = $('spiel').querySelector('header').offsetHeight, H = Math.max(200, r.height);
  k = Math.min(r.width / B, H / (UNTEN + OBEN + Math.max(0, oben - 64))); ox = r.width / 2; oy = H - UNTEN * k; dpr = Math.min(3, devicePixelRatio || 1);
  c.width = Math.round(r.width * dpr); c.height = Math.round(H * dpr);
  const R = $('raum'), m = Math.max(1, r.width / (480 * k)); Object.assign(R.style, { width: 480 * k * m + 'px', left: ox - 240 * k * m + 'px', top: oy - 590 * k * m + 'px' });
  $('tipp').style.top = oy + 168 * k + 'px'; $('ruf').style.top = oy - 30 * k + 'px';
};
const bild = (n, px, py, b, h, ax = .5, ay = .5) => x.drawImage(BILD[n], px - b * ax, py - h * ay, b, h);
const glas = (s, px, py, e, dreh = 0) => { const g = e * 2.6; if (dreh) { x.save(); x.translate(px, py); x.rotate(dreh); bild(s, 0, 0, g, g, .5, .83); x.restore(); } else bild(s, px, py, g, g, .5, .83); };
const schatten = (px, py, e, a = .5, f) => { x.save(); x.translate(px, py); x.scale(1, .36); const r = e * .72, v = x.createRadialGradient(0, 0, r * .2, 0, 0, r); v.addColorStop(0, `rgba(8,2,0,${a})`); v.addColorStop(1, 'rgba(8,2,0,0)'); x.fillStyle = v; x.fillRect(-r, -r, 2 * r, 2 * r); if (f) { const l = x.createRadialGradient(r * .5, r * .9, 0, r * .5, r * .9, r * .9); l.addColorStop(0, f + '66'); l.addColorStop(1, f + '00'); x.globalCompositeOperation = 'lighter'; x.fillStyle = l; x.fillRect(-r, -r, 3 * r, 3 * r); } x.restore(); };
const schrift = (t, px, py, g, fuell, rand = '#2a0d06') => { x.font = `400 ${g}px Siegerschrift,serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = g * .26; x.strokeStyle = rand; x.strokeText(t, px, py); x.fillStyle = fuell; x.fillText(t, px, py); };

// Ein Gast: Auftritt aus dem Raum, Wippen, Jubeln mit Glas in der Hand oder wütender Abgang
const gast = (g, teil) => {
  let px = gx(g), py = 0, a = 1, sk = 1, dreh = 0; const t = S.zeit + g.stand;
  if (g.raus === undefined) { const q = weich(klemm(g.alter / .42, 0, 1)); a = klemm(g.alter / .22, 0, 1); sk = misch(.86, 1, q); px += g.seite * (1 - q) * 46; py = -Math.abs(Math.sin(q * 9)) * 5 * (1 - q); if (!ruhig) { py += Math.sin(t * 2.1) * 1.1; dreh = Math.sin(t * 1.3) * .012; if (g.laune === 'wut') px += Math.sin(t * 34) * 1.3; } if (g.ruck) px += Math.sin(g.ruck * 40) * 9 * g.ruck; }
  else if (g.laune === 'froh') { const q = klemm((g.raus - .85) / .5, 0, 1); a = 1 - q * q; px += g.seite * q * 60; sk = 1 - q * .12; py = ruhig ? 0 : -Math.abs(Math.sin(g.raus * 9)) * 13 * (1 - q); dreh = Math.sin(g.raus * 9) * .04; }
  else { const q = klemm((g.raus - .55) / .6, 0, 1); a = 1 - q * q; px += g.seite * q * 70 + (g.raus < .55 ? Math.sin(g.raus * 50) * 3 : 0); sk = 1 - q * .12; }
  x.globalAlpha = a;
  if (teil === 'leib') {
    x.save(); x.translate(px, py); x.rotate(dreh); x.scale(sk, sk); const b = E * 560 / 120, h = E * 5; bild(`g${g.wer}-${g.laune}`, 0, -1.45 * E, b, h);
    if (g.laune === 'froh') { const q = weich(klemm(g.raus / .25, 0, 1)); g.will.slice(0, 2).forEach((w, i) => glas(w.s, misch(0, (i ? -1 : 1) * 1.45 * E, q), misch(8, -1.42 * E, q), E * .98, (i ? -1 : 1) * .12 * q)); }
    x.restore();
  } else if (teil === 'hand' && g.laune !== 'froh' && !(g.raus > .5)) { const q = g.raus === undefined ? klemm((g.alter - .28) / .18, 0, 1) : 1; if (q > 0) { x.globalAlpha = a * q; const u = g.laune === 'eilig' && !ruhig && t % 1.1 < .3 ? Math.abs(Math.sin(t * 21)) * 2 : 0; for (const s of [-1, 1]) schatten(px + s * .95 * E, 6, 17, .5); bild(`g${g.wer}-hand`, px, 3 + (1 - q) * 9 - u, 3 * E, E); } }
  x.globalAlpha = 1;
};
// Sprechblase mit Bestellung und Geduld
const blase = (g, ziel) => {
  const q = klemm((g.alter - .25) / .25, 0, 1); if (q <= 0) return; const n = g.will.length, b = n > 1 ? 86 : 62, h = 64, r = 20; let px = klemm(gx(g), -B / 2 + b / 2 + 5, B / 2 - b / 2 - 5), py = -161;
  const p = g.rest / g.voll; let s = feder(q) * (ziel ? 1.13 : 1) * (g.neuwunsch ? 1 + Math.sin(g.neuwunsch * 22) * .09 : 1); if (p < .2 && !ruhig) px += Math.sin(S.zeit * 40) * 1.2;
  x.save(); x.translate(px, py + 32); x.scale(s, s); x.translate(0, -32);
  const f = p > .5 ? '#3ecf6a' : p > .2 ? '#ffb020' : '#ff3b30', zx = klemm(gx(g) - px, -b / 2 + 24, b / 2 - 24);
  x.shadowColor = '#0009'; x.shadowBlur = 12 * k * dpr; x.shadowOffsetY = 4 * k * dpr; x.fillStyle = ziel ? '#ffe9a8' : g.stamm ? '#ffd970' : '#fff8ea'; x.beginPath(); x.roundRect(-b / 2, -h / 2, b, h, r); x.moveTo(zx - 9, h / 2 - 2); x.lineTo(zx, h / 2 + 11); x.lineTo(zx + 9, h / 2 - 2); x.fill(); x.shadowColor = 'transparent';
  g.will.forEach((w, i) => { const wx = n > 1 ? (i ? 20 : -20) : 0; x.globalAlpha = w.da ? .25 : 1; glas(w.s, wx, 21.5, 25.5); x.globalAlpha = 1; if (w.da) { x.strokeStyle = '#23a24d'; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(wx - 10, 0); x.lineTo(wx - 2, 8); x.lineTo(wx + 12, -10); x.stroke(); } });
  // Geduld läuft als Rahmen rückwärts um die Blase
  const um = 2 * (b - 8 + h - 8) - 8 * (r - 4) + 2 * Math.PI * (r - 4); x.lineWidth = 4; x.lineCap = 'butt'; x.strokeStyle = '#2a0d0622'; x.beginPath(); x.roundRect(-b / 2 + 4, -h / 2 + 4, b - 8, h - 8, r - 4); x.stroke(); x.strokeStyle = f; x.setLineDash([um * Math.max(0, p), um]); x.stroke(); x.setLineDash([]);
  if (g.stamm) schrift('3x', b / 2 - 6, -h / 2 + 5, 16, '#ffd45e');
  x.restore();
};
const zielen = (ax, ay, zx, zy) => { const auf = zy < 120 ? zx : ax + (zx - ax) / Math.max(12, ay - zy) * (ay - 20); let b = 0, d = 1e9; PLAETZE.forEach((p, i) => { const q = Math.abs(p - auf) - (S.gaeste[i] ? 30 : 0); if (q < d) { d = q; b = i; } }); return b; };

const male = dt => {
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); const w = wackel > 0 ? wackel * 9 : 0; x.setTransform(k * dpr, 0, 0, k * dpr, (ox + (Math.random() - .5) * w) * dpr, (oy + (Math.random() - .5) * w) * dpr);
  const alle = [...S.weg, ...S.gaeste.filter(Boolean)], ziele = new Set([...griffe.values()].filter(g => g.ziel >= 0).map(g => g.ziel));
  x.save(); x.beginPath(); x.rect(-400, -900, 800, 901); x.clip(); for (const g of alle) gast(g, 'leib'); x.restore();
  // Spiegelung auf der polierten Platte
  x.save(); x.beginPath(); x.rect(-400, 1, 800, 110); x.clip(); x.globalCompositeOperation = 'source-over'; for (const g of alle) { if (g.raus > .8 || g.alter < .2) continue; const v = x; v.save(); v.globalAlpha = .13; v.translate(gx(g), 0); v.scale(1, -.8); bild(`g${g.wer}-${g.laune}`, 0, -1.45 * E, E * 560 / 120, E * 5); v.restore(); } x.restore();
  for (const g of alle) gast(g, 'hand');
  // Zielspur
  for (const g of griffe.values()) if (g.ziel >= 0) { const zx = PLAETZE[g.ziel], v = x.createLinearGradient(0, 200, 0, 0); v.addColorStop(0, '#ffd45e00'); v.addColorStop(.4, '#ffd45e66'); v.addColorStop(1, '#ffe9a8cc'); x.fillStyle = v; x.beginPath(); x.moveTo(g.x - 15, Math.min(200, g.y)); x.lineTo(zx - 9, 8); x.lineTo(zx + 9, 8); x.lineTo(g.x + 15, Math.min(200, g.y)); x.fill(); }
  // Teil einer doppelten Bestellung steht schon da
  for (const g of S.gaeste) if (g) g.will.filter(w => w.da).forEach(w => { schatten(gx(g), 14, E, .5); glas(w.s, gx(g), 16, E * 1.02); });
  for (const f of S.fliegt) { const q = f.t < .15 ? f.t : f.t, e = 1 - (1 - q) ** 1.7, zx = PLAETZE[f.platz], px = misch(f.von[0], zx, e), py = misch(f.von[1], 12, e), m = misch(f.von[2], E * 1.03, e); schatten(px, py, m, .5, FARBE[f.s]); const v = x.createLinearGradient(px, py + 60 * (1 - e) + 8, px, py); v.addColorStop(0, '#fff0'); v.addColorStop(1, '#ffffff40'); x.fillStyle = v; x.fillRect(px - m * .3, py, m * .6, 60 * (1 - e) + 8); glas(f.s, px, py, m, klemm((zx - f.von[0]) / 900, -.2, .2) * Math.sin(q * 3.14)); }
  for (const g of S.gaeste) if (g) blase(g, ziele.has(g.platz) || gewaehlt >= 0 && g.will.some(w => !w.da && w.s === S.regal[gewaehlt]));
  // Regal: hintere Reihe zuerst
  for (const i of [3, 4, 5, 0, 1, 2]) { const s = S.regal[i]; if (!s || [...griffe.values()].some(g => g.fach === i && g.weit)) continue; const [fx, fy, e] = FAECHER[i], t = S.neu[i]; if (t > .22) continue; const q = t > 0 ? feder(1 - t / .22) : 1, an = gewaehlt === i; schatten(fx, fy, e, .55, FARBE[s]); if (an) { x.save(); x.globalCompositeOperation = 'lighter'; x.translate(fx, fy - e * .7); const v = x.createRadialGradient(0, 0, 0, 0, 0, e * 1.1); v.addColorStop(0, '#ffc84d90'); v.addColorStop(1, '#ffc84d00'); x.fillStyle = v; x.fillRect(-e * 1.2, -e * 1.2, e * 2.4, e * 2.4); x.restore(); } glas(s, fx, fy - (an ? 9 : 0), e * (.6 + .4 * q)); }
  // Glocke mit Ladering
  { const [bx, by, e] = GLOCKE, v = S.glocke / 10, voll = S.glocke >= 10, p = voll && !ruhig ? .5 + .5 * Math.sin(uhr * 7) : 0; if (voll) { x.save(); x.globalCompositeOperation = 'lighter'; x.translate(bx, by - 28); const l = x.createRadialGradient(0, 0, 8, 0, 0, 64); l.addColorStop(0, `rgba(255,180,50,${.55 + .3 * p})`); l.addColorStop(1, 'rgba(255,150,30,0)'); x.fillStyle = l; x.fillRect(-70, -70, 140, 140); x.restore(); } schatten(bx, by, e, .55); x.save(); x.translate(bx, by); if (voll) x.rotate(Math.sin(uhr * 26) * .05 * p); bild('glocke', 0, 0, e * 2.6 * .78, e * 2.6 * .78, .5, .86); x.restore();
    for (let i = 0; i < 10; i++) { const a = Math.PI * (1 - (i + .5) / 10), rx = bx + Math.cos(a) * 40, ry = by + 16 + Math.sin(a) * 11; x.beginPath(); x.arc(rx, ry, 3.1, 0, 6.3); x.fillStyle = i < S.glocke ? '#ffc23d' : '#00000080'; x.fill(); x.lineWidth = .8; x.strokeStyle = '#ffffff30'; x.stroke(); } }
  for (const g of griffe.values()) if (g.weit) { const e = klemm(misch(E * 1.1, FAECHER[g.fach][2], (g.y - 20) / 300), E, 80); schatten(g.x, g.y + 12, e, .35); glas(S.regal[g.fach], g.x, g.y, e * 1.06, klemm(g.vx * .0005, -.22, .22)); }
  for (const p of teile) { p.t += dt; if (p.t < 0) continue; const q = p.t / p.d;
    if (p.muenze) { const kx = ($('kasse').offsetLeft + 30 - ox) / k, ky = ($('kasse').offsetTop + 24 - oy) / k, e = q * q, mx = p.x0 + p.bx * Math.sin(Math.min(1, q * 1.4) * 1.57), my = p.y0 + p.by * Math.sin(Math.min(1, q * 1.4) * 1.57), px = misch(mx, kx, e), py = misch(my, ky, e); x.save(); x.translate(px, py); x.scale(Math.max(.15, Math.abs(Math.cos(q * 11 + p.x0))), 1); bild('muenze', 0, 0, 34, 34, .5, .5); x.restore(); if (q >= 1) { $('kasse').classList.remove('stups'); void $('kasse').offsetWidth; $('kasse').classList.add('stups'); } continue; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; x.globalAlpha = klemm((1 - q) * 2, 0, 1); if (p.glas) { p.w += p.vw * dt; x.save(); x.translate(p.x, p.y); x.rotate(p.w); x.fillStyle = '#e6f4ff99'; x.strokeStyle = '#fff'; x.lineWidth = .8; x.beginPath(); x.moveTo(-p.glas, p.glas * .5); x.lineTo(p.glas * .8, p.glas * .7); x.lineTo(0, -p.glas); x.closePath(); x.fill(); x.stroke(); x.restore(); } else { x.fillStyle = p.f; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 6.3); x.fill(); } x.globalAlpha = 1; }
  teile = teile.filter(p => p.t < p.d);
  for (const z of zahlen) { z.t += dt; const q = z.t / 1.1; x.save(); x.globalAlpha = klemm((1 - q) * 3, 0, 1); x.translate(klemm(z.x, -140, 140), z.y - 26 * weich(q)); const s = feder(klemm(q * 5, 0, 1)); x.scale(s, s); schrift(z.s, 0, 0, z.k, z.rot ? '#ff8a75' : '#ffd45e'); x.restore(); } zahlen = zahlen.filter(z => z.t < 1.1);
  // Zeigefinger erklärt den ersten Wurf
  if (S.lernen && S.gaeste[2]?.alter > .6 && !griffe.size) { const q = uhr % 1.7 / 1.3; if (q < 1) { const e = weich(klemm(q * 1.15, 0, 1)), [fx, fy] = FAECHER[1], px = misch(fx, PLAETZE[2], e), py = misch(fy - 40, 20, e); x.globalAlpha = Math.min(1, q * 6, (1 - q) * 5); x.strokeStyle = '#ffe9a8'; x.lineWidth = 5; x.lineCap = 'round'; x.setLineDash([2, 11]); x.beginPath(); x.moveTo(fx, fy - 40); x.lineTo(px, py); x.stroke(); x.setLineDash([]); x.fillStyle = '#fff8eaee'; x.shadowColor = '#000a'; x.shadowBlur = 12; x.beginPath(); x.arc(px, py, 17, 0, 6.3); x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = '#e08a12'; x.lineWidth = 4; x.stroke(); x.globalAlpha = 1; } }
};
const takt = jetzt => {
  if (!lauft || !S) return; const dt = Math.min(.05, (jetzt - zuletzt) / 1000 || 0); zuletzt = jetzt; uhr += dt; wackel = Math.max(0, wackel - dt);
  S.schritt(dt); if (!S) return; male(dt); anzeige += (S.punkte - anzeige) * Math.min(1, dt * 7); if (S.punkte - anzeige < .5) anzeige = S.punkte; const t = euro(anzeige); if ($('punkte').textContent !== t) $('punkte').textContent = t;
  const f = S.faktor > 1 ? S.faktor + 'x' : ''; if ($('faktor').textContent !== f) $('faktor').textContent = f; requestAnimationFrame(takt);
};

// ---- Bedienung ----
const ort = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k]; };
const fachBei = (px, py) => { let b = -1, d = 1e9; FAECHER.forEach(([fx, fy, e], i) => { if (!S.regal[i]) return; const dx = Math.abs(px - fx), dy = py - (fy - e * .62); if (dx < 50 && dy > -e * .95 && dy < e * .95) { const q = dx + Math.abs(dy); if (q < d) { d = q; b = i; } } }); return b; };
const runter = e => {
  e.preventDefault(); if (!lauft || S.ende) return; const [px, py] = ort(e); try { c.setPointerCapture(e.pointerId); } catch {}
  if (px > 104 && py > 225) { if (S.laeute()) $('tipp').textContent = ''; return; }
  const i = fachBei(px, py); if (i >= 0 && S.neu[i] <= 0 && ![...griffe.values()].some(g => g.fach === i)) { griffe.set(e.pointerId, { fach: i, sx: px, sy: py, x: px, y: py, vx: 0, ziel: -1, weit: false }); ton('barnimm'); return; }
  if (gewaehlt >= 0 && py < 150) { let p = -1, d = 62; PLAETZE.forEach((q, j) => { if (S.gaeste[j] && Math.abs(q - px) < d) { d = Math.abs(q - px); p = j; } }); if (p < 0) return; S.wirf(gewaehlt, p, [...FAECHER[gewaehlt]]); gewaehlt = -1; }
};
const zieh = e => { const g = griffe.get(e.pointerId); if (!g || !lauft) return; const [px, py] = ort(e), [fx, fy] = FAECHER[g.fach]; g.vx = misch(g.vx, (px - g.x) * 60, .4); g.zx = px; g.zy = py; if (Math.hypot(px - g.sx, py - g.sy) > 9) { g.weit = true; gewaehlt = -1; } g.x = fx + px - g.sx; g.y = fy + py - g.sy; g.x = klemm(g.x, -180, 180); g.y = Math.max(20, g.y); g.ziel = g.sy - py > 16 ? zielen(g.sx, g.sy, px, py) : -1; };
const hoch = e => { const g = griffe.get(e.pointerId); if (!g) return; griffe.delete(e.pointerId); if (!lauft || S.ende || e.type === 'pointercancel') return; if (g.ziel >= 0) S.wirf(g.fach, g.ziel, [g.x, g.y, klemm(misch(E * 1.1, FAECHER[g.fach][2], (g.y - 20) / 300), E, 80)]); else if (!g.weit) gewaehlt = gewaehlt === g.fach ? -1 : g.fach; };

const zeig = s => { for (const q of ['halle', 'spiel']) $(q).hidden = q !== s; $(s).scrollTop = 0; if (s === 'halle') liste(); };
const fahr = an => { if (an === lauft) return; lauft = an; if (an) { zuletzt = performance.now(); requestAnimationFrame(takt); } };
const halt = () => { if (!S || S.ende || $('spiel').hidden) return; if (!lauft) return; fahr(false); griffe.clear(); $('pause').hidden = false; $('zu').hidden = true; if (S.punkte > bestVor) app.merken(S.punkte); };
const start = async () => {
  const b = $('los'); b.disabled = true; b.textContent = 'Gläser werden poliert …'; try { await lade(); await document.fonts.load('400 20px Siegerschrift'); } catch { b.disabled = false; b.textContent = 'Nochmal versuchen'; $('netz').textContent = 'Keine Verbindung. Versuch es gleich noch mal.'; return; } if (!W?.isConnected) return; b.disabled = false;
  { const l = app.leute(); platzVor = l.findIndex(p => p.me); bestVor = Math.max(l[platzVor]?.points || 0, app.best()); } $('zu').hidden = false;
  S = new Schicht(melde, !schonGespielt && !bestVor); schonGespielt = true; teile = []; zahlen = []; griffe.clear(); gewaehlt = -1; anzeige = 0; $('pause').hidden = true; $('ruf').className = ''; $('tipp').textContent = S.lernen ? 'Zieh das Bier hoch zum Gast' : ''; zeig('spiel'); sterne(); masse(); fahr(true); ton('barrunde');
};
const schluss = () => {
  if (!S || !W?.isConnected) return; fahr(false); const p = S.punkte, n = S.bedient, vorher = bestVor; S = null; $('zu').hidden = false; $('pause').hidden = true;
  $('titel').textContent = 'Feierabend'; $('info').hidden = true; $('ergebnis').hidden = false; $('epunkte').textContent = euro(p); let t = `Trinkgeld von ${n} ${n === 1 ? 'Gast' : 'Gästen'}.`;
  if (p > vorher) { app.melden(p); const platz = app.leute().findIndex(l => l.me) + 1; t += platz === 1 ? ' Neuer Rekord, du bist auf Platz 1!' : ` Dein ${vorher ? 'neuer Bestwert' : 'erster Eintrag'}, Platz ${platz}.`; if (vorher && platz - 1 < platzVor) t += ' Aufgestiegen!'; } else if (vorher) t += ` Dein Bestwert bleibt ${euro(vorher)}.`;
  $('etext').textContent = t; $('los').textContent = 'Noch eine Schicht'; zeig('halle');
};
const liste = () => { if (!W) return; $('netz').textContent = app.netz(); $('liste').innerHTML = app.leute().map((l, i) => `<li${l.me ? ' class="ich"' : ''}><i>${l.points ? i + 1 : ''}</i><span class="kpl">${l.disc}</span><b>${l.html}</b>${l.points ? `<span>${euro(l.points)}</span>` : '<span class="leer">noch nicht gespielt</span>'}</li>`).join(''); };
// Schließen heißt im Spiel erst einmal Pause, true: das Blatt darf zu
const zurueck = () => { if (!W || $('spiel').hidden) return true; halt(); return false; };
const bau = () => {
  W = document.createElement('div'); W.id = 'bk'; W.innerHTML = HTML; c = $('bild'); x = c.getContext('2d'); $('los').onclick = start; $('zu').onclick = () => { if (zurueck()) app.zu(); };
  $('weiter').onclick = () => { $('pause').hidden = true; $('zu').hidden = false; fahr(true); }; $('schluss').onclick = schluss;
  c.addEventListener('pointerdown', runter); c.addEventListener('pointermove', zieh); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, hoch); c.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
};
document.addEventListener('visibilitychange', () => { if (document.hidden && W) halt(); }); addEventListener('resize', () => { if (W && S) { masse(); if (!lauft) male(0); } });
return { offen: a => { app = a; bau(); liste(); lade().catch(() => {}); return W; }, liste, zurueck, weg: () => { fahr(false); S = null; W = null; }, get spiel() { return S; }, Schicht };
})();
