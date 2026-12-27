// Spiel „Flipper“: jeder spielt allein am eigenen Handy. app.js öffnet es mit FLIPPER.offen() und kümmert sich um die Rangliste.
// TISCH ist die einzige Quelle für alle Maße: Physik, Zeichnung und die gerenderten Bilder flipper-*.webp gehören zusammen.
const FLIPPER = (() => {
'use strict';
const HTML = `<section id="fp-halle"><img class="kopf" src="plakat-flipper.webp" alt="">
<h2 id="fp-htitel">Flipper</h2><div id="fp-ergebnis" hidden><b id="fp-epunkte"></b><p id="fp-etext"></p></div>
<p id="fp-hinfo">Drei Kugeln, sechs Missionen und ein Finale. Links und rechts tippen bewegt die Flipper.</p>
<button class="gold" id="fp-los">Kugel einwerfen</button>
<h3>Rangliste</h3><ol id="fp-liste"></ol><p id="fp-netz" role="status"></p>
<h3>So gibt es viele Punkte</h3><ul id="fp-regeln"><li><b>Kneipentour:</b> Wirf die drei Krüge in der Mitte um und schieß ins offene Tor. Dann startet eine Mission auf Zeit. Leuchtende Pfeile zeigen, was zählt.</li><li><b>Sperrstunde:</b> Alle sechs Missionen geschafft? Dann öffnet das Tor das Finale mit vier Kugeln.</li><li><b>Freibier:</b> Kronkorken füllen das Glas. Ist es voll, schieß ins Fass: drei Kugeln, doppelte Punkte und Jackpots auf Rampen und Schleife.</li><li><b>Kombo:</b> Rampen und linke Schleife schnell hintereinander. Zwölf Rampen geben eine Extrakugel.</li><li><b>Glücksrad:</b> Schieß während einer Mission nochmal ins Tor.</li><li><b>PROST:</b> Alle fünf Buchstaben geben 25.000 und beim ersten Mal eine Extrakugel.</li><li><b>Sterne oben:</b> Alle drei erhöhen den Faktor, bis zu 6x. Triffst du beim Abschuss den blinkenden, ist das ein Meisterschuss.</li><li><b>Türsteher:</b> Leuchtet der grüne Pfeil links, kommt die Kugel dort einmal zurück.</li></ul><h3>Die sechs Missionen</h3><ol id="fp-tour"></ol></section>

<section id="fp-spiel" hidden><header><div id="fp-dmd"><div><b id="fp-punkte">0</b><span id="fp-zeile"></span></div><canvas id="fp-punktbild" width="60" height="55"></canvas><i id="fp-uhr"></i></div></header>
<div id="fp-tisch"><img id="fp-platte" alt=""><canvas id="fp-bild"></canvas><div id="fp-ruf" aria-live="polite"></div><div id="fp-tipp"></div></div>
<div id="fp-pause" hidden><h2>Pause</h2><button class="gold" id="fp-weiter">Weiterspielen</button><button class="alt" id="fp-schluss">Partie beenden</button></div></section><button class="shut" id="fp-zu" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>`;

// Maße des Flippertischs. Eine Einheit = ein Zehntel der Tischbreite, y zeigt nach unten, z nach oben.
// Diese Datei ist die einzige Quelle: Physik (physik.js) und 3D-Bild (szene.py über tisch.json) lesen beide hier.
const TISCH = (() => {
  const M = 4.575;                                   // Mitte zwischen den Flippern
  const sp = p => [2 * M - p[0], p[1]];              // spiegeln
  const rohre = [];                                  // Wände: Linienzug, Radius, Rückprall, Aussehen
  const wand = (p, r = .07, e = .45, art = 'metall') => rohre.push({ p, r, e, art });
  const bogen = []; for (let i = 0; i <= 60; i++) { const a = Math.PI * (1 + i / 60); bogen.push([5 + 4.77 * Math.cos(a), 4.7 + 4.77 * Math.sin(a)]); }
  wand([[.23, 17.7], ...bogen, [9.77, 19.6]], .07, .4, 'rand');
  wand([[8.85, 4.45], [8.85, 19.6]], .09, .45, 'rand');
  for (const x of [2.8, 3.8, 4.8, 5.8]) wand([[x, 2.1], [x, 2.9]], .1, .5, 'pfosten');         // obere Gassen
  wand([[1.6, 8.7], [1.6, 4.75], [2.6, 5.2], [2.6, 8.6], [2.75, 9]], .07, .4, 'rampe');            // Seiten der linken Rampe
  wand([[5.6, 9], [5.75, 8.6], [5.75, 5.6], [6.85, 5.2], [6.85, 7.8]], .07, .4, 'rampe');                 // Seiten der rechten Rampe
  wand([[8.85, 4.55], [6.85, 5.2]], .07, .4, 'fass'); wand([[6.85, 6.4], [8.85, 6.4]], .07, .4, 'fassvorn');
  wand([[3.45, 8.1], [3.45, 7.4], [4.25, 6.85], [5.05, 7.4], [5.05, 8.1]], .07, .4, 'tasche');      // Stammtisch hinter den Fallzielen
  wand([[.23, 8.35], [.52, 8.8], [.52, 11.35], [.23, 11.8]], .06, .5, 'bank');
  wand([[8.85, 9.75], [8.4, 10.1], [8.4, 11.6], [8.85, 12.1]], .06, .5, 'bank');
  const fuehr = [[1.2, 13.5], [1.2, 15.85], [2.62, 16.76]];
  wand(fuehr, .07, .35, 'draht'); wand(fuehr.map(sp), .07, .35, 'draht');
  wand([[.23, 17.7], [3.3, 19.3]], .05, .2, 'schuerze'); wand([[8.92, 17.7], [5.85, 19.3]], .05, .2, 'schuerze');
  const schleuder = [[2.1, 13.35], [2.1, 15.05], [3.15, 15.72]];
  return {
    H: 19.5, M, R: .24, rohre,
    kappen: [[3.3, 4.35], [5.02, 4.25], [4.2, 5.8]].map(([x, y]) => ({ x, y, r: .62 })),
    schleudern: [schleuder, schleuder.map(sp)],
    flipper: [{ x: 2.825, y: 17, s: 1, k: 1 }, { x: 2 * M - 2.825, y: 17, s: -1, k: 1 }, { x: 8.52, y: 8.45, s: -1, k: .66, ruhe: .95, hoch: -.25 }], fl: 1.46, fr0: .24, fr1: .14, ruhe: .5, hoch: -.55,
    ziele: [{ x: .52, y: 9.2, s: 1 }, { x: .52, y: 10.05, s: 1 }, { x: .52, y: 10.9, s: 1 }, { x: 8.4, y: 10.45, s: -1 }, { x: 8.4, y: 11.25, s: -1 }],
    fall: [3.72, 4.25, 4.78].map(x => ({ x, y: 8.12, w: .5 })),
    gassen: [3.3, 4.3, 5.3].map(x => ({ x, y: 2.5 })),
    dreher: { x: .92, y: 6.2, w: 1.2 }, loch: { x: 7.75, y: 6.95, r: .38 }, stamm: { x: 4.25, y: 7.5, r: .34 },
    rampen: [
      { x: 2.1, y: 8.4, w: .95, p: [[2.1, 8.8, 0], [2.1, 7.5, .35], [2.1, 6, .85], [2.05, 4.9, 1.1], [1.7, 4.05, 1.2], [1.15, 3.8, 1.2], [.7, 4.3, 1.2], [.62, 5.5, 1.15], [.62, 9, 1], [.66, 12, .75], [1, 13.2, .62], [1.62, 14.05, .45]] },
      { x: 6.3, y: 8.4, w: 1, p: [[6.3, 8.8, 0], [6.3, 7.5, .35], [6.3, 6, .9], [6.35, 4.9, 1.3], [6.75, 4.05, 1.5], [7.6, 3.7, 1.55], [8.22, 4.1, 1.5], [8.45, 5.2, 1.45], [8.5, 8, 1.2], [8.5, 11.5, .8], [8.15, 13.2, .62], [2 * M - 1.62, 14.05, .45]] },
    ],
    tuersteher: { x: .72, y: 16.95 },
    einbahn: [[1.95, .98], [2.45, 1.7]], klappe: [[9.77, 3.55], [8.85, 4.4]], feder: { x: 9.31, y: 17.6 },
    lampen: {
      g0: [3.3, 2.55, .27], g1: [4.3, 2.55, .27], g2: [5.3, 2.55, .27],
      p0: [1.24, 9.2, .32], p1: [1.24, 10.05, .32], p2: [1.24, 10.9, .32], p3: [7.74, 10.45, .32], p4: [7.74, 11.25, .32],
      x2: [2.9, 13.02, .33], x3: [3.74, 13.27, .33], x4: [M, 13.36, .33], x5: [2 * M - 3.74, 13.27, .33], x6: [2 * M - 2.9, 13.02, .33],
      m0: [2.5, 10.1, .3], m1: [2.32, 10.85, .3], m2: [2.5, 11.6, .3], m3: [6.84, 10.1, .3], m4: [7.02, 10.85, .3], m5: [6.84, 11.6, .3],
      a0: [.95, 7.75, .36], a1: [2.08, 9.3, .36], a2: [4.25, 8.72, .3], a3: [6.3, 9.35, .36], a4: [7.25, 8.8, .36],
      kick: [.72, 14.6, .3], nochmal: [M, 15.6, .55],
    },
    pfeile: { a0: 0, a1: -4, a2: 0, a3: 4, a4: 8 },
    glas: { x: M, y0: 9.75, y1: 12.05, w: 1.1 },
  };
})();
if (typeof module !== 'undefined') module.exports = TISCH;

// Kugel, Flipper, Punkte und Missionen. Kennt keinen Bildschirm: meldet alles über melde(name, daten).
// Schüsse heißen: schleife, rampe0, rampe1, stamm, fass, fall, ziel, kappe
const MISSIONEN = [
  { n: 'Kegelabend', t: 'Wirf die drei Krüge in der Mitte um', ziel: 6, zeit: 50, w: ['a2'], p: 4000 },
  { n: 'Karaoke', t: 'Triff abwechselnd beide Rampen', ziel: 3, zeit: 60, w: ['a1', 'a3'], p: 12000 },
  { n: 'Dart', t: 'Triff den blinkenden Buchstaben', ziel: 3, zeit: 50, w: [], p: 10000 },
  { n: 'Taxi rufen', t: 'Dreh das Tor in der linken Schleife', ziel: 20, zeit: 55, w: ['a0'], p: 800 },
  { n: 'Lokalrunde', t: 'Triff die Kronkorken', ziel: 20, zeit: 45, w: [], p: 1200 },
  { n: 'Fassanstich', t: 'Schieß zweimal ins Fass', ziel: 2, zeit: 60, w: ['a4'], p: 20000 },
];
class Flipper {
  constructor(T, melde) {
    this.T = T; this.melde = melde; this.G = 15.5; this.zeit = 0;
    this.seg = [];
    for (const r of T.rohre) for (let i = 1; i < r.p.length; i++) this.seg.push(this.linie(r.p[i - 1], r.p[i], r.r, r.e));
    T.schleudern.forEach((d, n) => {
      this.seg.push(this.linie(d[0], d[1], .1, .5), this.linie(d[1], d[2], .1, .5), { ...this.linie(d[0], d[2], .1, .6), schleuder: n });
    });
    T.ziele.forEach((z, n) => this.seg.push({ ...this.linie([z.x + z.s * .1, z.y - .32], [z.x + z.s * .1, z.y + .32], .05, .55), ziel: n }));
    T.fall.forEach((z, n) => this.seg.push({ ...this.linie([z.x - .24, z.y], [z.x + .24, z.y], .07, .35), fall: n }));
    this.klappe = this.linie(T.klappe[0], T.klappe[1], .05, .3);
    this.einbahn = this.linie(T.einbahn[0], T.einbahn[1], .05, .3);
    this.fl = T.flipper.map(f => ({ ruhe: T.ruhe, hoch: T.hoch, ...f, l: T.fl * f.k, a: f.ruhe ?? T.ruhe, w: 0, an: false }));
    this.bahnen = T.rampen.map(r => this.bahn(r.p));
    this.neu();
  }
  // Rampe als glatte Kurve: Punkte im Abstand von .1 mit Richtung
  bahn(p) {
    const o = [], q = [p[0], ...p, p[p.length - 1]];
    for (let i = 1; i < q.length - 2; i++) for (let k = 0; k < 40; k++) { const t = k / 40; o.push([0, 1, 2].map(j => .5 * (2 * q[i][j] + (q[i + 1][j] - q[i - 1][j]) * t + (2 * q[i - 1][j] - 5 * q[i][j] + 4 * q[i + 1][j] - q[i + 2][j]) * t * t + (3 * q[i][j] - q[i - 1][j] - 3 * q[i + 1][j] + q[i + 2][j]) * t ** 3))); }
    o.push(p[p.length - 1]); const r = [o[0]]; let rest = .1;
    for (let i = 1; i < o.length; i++) { let a = o[i - 1]; const b = o[i]; let l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (l >= rest) { const t = rest / l; a = a.map((x, j) => x + (b[j] - x) * t); r.push(a); l -= rest; rest = .1; } rest -= l; }
    return r;
  }
  auf(i, s) { const b = this.bahnen[i], k = Math.max(0, Math.min(b.length - 1.001, s / .1)), n = Math.floor(k), t = k - n; return [0, 1, 2].map(j => b[n][j] + (b[n + 1][j] - b[n][j]) * t); }
  linie(a, b, r, e) { const dx = b[0] - a[0], dy = b[1] - a[1]; return { x: a[0], y: a[1], dx, dy, l2: dx * dx + dy * dy, r, e, x0: Math.min(a[0], b[0]) - r - .3, x1: Math.max(a[0], b[0]) + r + .3, y0: Math.min(a[1], b[1]) - r - .3, y1: Math.max(a[1], b[1]) + r + .3 }; }
  neu() {
    Object.assign(this, { punkte: 0, kugel: 1, kugeln: [], mal: 1, gassen: [0, 0, 0], prost: [0, 0, 0, 0, 0], prostZahl: 0, glas: 0, voll: false, freibier: false, schutz: 0, spann: 0, zieht: false, aus: false, extra: 0, warte: [], dreh: 0, drehW: 0,
      fall: [0, 0, 0], stammAuf: false, mission: null, tour: [0, 0, 0, 0, 0, 0], letzte: -1, finale: false, tuer: true, tuerStoss: 0, rampen: 0, jackpots: 0, kombo: 0, komboT: 0, bonus: { rampen: 0, ziele: 0, kappen: 0 }, skill: 1, skillAn: false });
    this.legen();
  }
  legen() { this.schutzBereit = true; this.skill = Math.floor(Math.random() * 3); this.skillAn = true; this.kugeln.push({ x: this.T.feder.x, y: this.T.feder.y - .4, vx: 0, vy: 0, bahn: true, still: 0 }); this.melde('bereit'); }
  plus(n, x, y) { const p = n * this.mal * (this.freibier || this.finale ? 2 : 1); this.punkte += p; if (x !== undefined) this.melde('punkte', { p, x, y }); return p; }
  taste(i, an) { let neu = false; this.fl.forEach(f => { if ((f.s > 0) === (i === 0) && f.an !== an && !(an && this.aus)) { f.an = an; neu = true; } }); if (neu && an) { this.melde('flip', i); this.gassen = i ? [this.gassen[2], this.gassen[0], this.gassen[1]] : [this.gassen[1], this.gassen[2], this.gassen[0]]; } }
  get startklar() { return this.kugeln.some(b => b.bahn && b.y > this.T.feder.y - .7 && Math.abs(b.vy) < 1); }
  get mehrere() { return this.freibier || this.finale; }
  ziehen(an) {
    if (an) { if (this.startklar) this.zieht = true; return; }
    if (!this.zieht) return; this.zieht = false;
    const b = this.kugeln.find(b => b.bahn && b.y > this.T.feder.y - 1.6);
    if (b) { b.y = this.T.feder.y - .3; b.vy = -(21.4 + 11.6 * this.spann) * (.985 + Math.random() * .03); this.melde('abschuss', this.spann); }
    this.spann = 0;
  }
  // t Sekunden weiterrechnen, in Schritten von einer Millisekunde
  lauf(t) { this.rest = Math.min(.05, (this.rest || 0) + t); while (this.rest >= .001) { this.rest -= .001; this.schritt(.001); } }
  spaeter(t, f, mehr) { this.warte.push({ t, f, ...mehr }); }
  schritt(dt) {
    const T = this.T; this.zeit += dt;
    if (this.schutz > 0) this.schutz -= dt; if (this.komboT > 0 && (this.komboT -= dt) <= 0) this.kombo = 0; if (this.tuerStoss > 0) this.tuerStoss -= dt;
    if (this.zieht) this.spann = Math.min(1, this.spann + dt / .9);
    // Die Uhr der Mission steht, solange die Kugel vor der Feder oder in einem Loch liegt
    if (this.mission && this.kugeln.some(b => !b.fest && !b.bahn) && (this.mission.rest -= dt) <= 0) { const m = this.mission; this.mission = null; this.melde('missionAus', m); }
    if (this.finale && this.kugeln.some(b => !b.fest && !b.bahn) && (this.finaleT -= dt) <= 0) this.finaleEnde();
    for (const f of this.fl) { const ziel = f.an ? f.hoch : f.ruhe, v = f.an ? -25 : 13, n = f.a + v * dt; if (f.an ? n <= ziel : n >= ziel) { f.a = ziel; f.w = 0; } else { f.a = n; f.w = v; } }
    if (Math.abs(this.drehW) > .01) { const v = Math.floor(this.dreh / Math.PI); this.dreh += this.drehW * dt; this.drehW *= 1 - 1.1 * dt; if (Math.abs(this.drehW) < 1.2) this.drehW = 0; if (Math.floor(this.dreh / Math.PI) !== v) { this.plus(100); this.melde('dreher'); this.fuer(3, T.dreher); } }
    for (const w of this.warte) if ((w.t -= dt) <= 0) { w.fertig = true; w.f(); }
    if (this.warte.length) this.warte = this.warte.filter(w => !w.fertig);
    for (const b of this.kugeln) this.bewegen(b, dt);
    for (let i = 0; i < this.kugeln.length; i++) for (let j = i + 1; j < this.kugeln.length; j++) {
      const a = this.kugeln[i], b = this.kugeln[j]; if (a.fest || b.fest || a.r || b.r) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .001, u = 2 * T.R - d;
      if (u > 0) { const nx = dx / d, ny = dy / d; a.x -= nx * u / 2; a.y -= ny * u / 2; b.x += nx * u / 2; b.y += ny * u / 2; const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (v < 0) { a.vx += nx * v * .95; a.vy += ny * v * .95; b.vx -= nx * v * .95; b.vy -= ny * v * .95; if (v < -3) this.melde('klack', 1); } }
    }
    if (this.kugeln.some(b => b.weg)) this.weg();
  }
  stoss(b, nx, ny, tief, e, wx = 0, wy = 0) {
    b.x += nx * tief; b.y += ny * tief; const v = (b.vx - wx) * nx + (b.vy - wy) * ny; if (v >= 0) return 0;
    const k = -(1 + (v > -1.2 ? 0 : e)) * v; b.vx += nx * k; b.vy += ny * k; return -v;
  }
  // auf der Rampe: rollt auf ihrer Kurve, bergauf langsamer; ohne Schwung kommt sie unten wieder heraus
  rollen(b, dt) {
    const r = b.r, n = this.bahnen[r.i], ende = (n.length - 1) * .1, a = this.auf(r.i, r.s), c = this.auf(r.i, r.s + .1);
    r.v += ((c[1] - a[1]) * 10 * this.G * .8 - (c[2] - a[2]) * 10 * 5) * dt; r.v *= 1 - .22 * dt; if (r.s > 5.2 && r.v < 3.5) r.v = 3.5; if (r.v > 17 && r.s > 4) r.v += (17 - r.v) * 6 * dt;
    r.s += r.v * dt;
    if (r.v < 0 && r.s <= .4) { b.r = null; b.z = 0; b.x = this.T.rampen[r.i].x; b.y = this.T.rampen[r.i].y + .15; b.vx = 0; b.vy = 3; return; }
    if (!r.oben && r.s > 5) { r.oben = true; this.rampe(r.i, b); }
    const p = this.auf(r.i, r.s); b.x = p[0]; b.y = p[1]; b.z = p[2];
    if (r.s >= ende - .02) { b.r = null; b.z = 0; b.vx = 0; b.vy = 4; this.melde('klack', .6); }
  }
  bewegen(b, dt) {
    const T = this.T; if (b.fest) return; if (b.r) { this.rollen(b, dt); return; }
    b.vy += this.G * dt; const z = 1 - .07 * dt; b.vx *= z; b.vy *= z;
    const v = Math.hypot(b.vx, b.vy); if (v > 38) { b.vx *= 38 / v; b.vy *= 38 / v; }
    if (b.hilfe && (b.hilfe -= dt) <= 0) { b.hilfe = 0; this.zielhilfe(b, v); }
    const oy = b.y, ox = b.x; b.x += b.vx * dt; b.y += b.vy * dt;
    for (const s of this.seg) {
      if (b.x < s.x0 || b.x > s.x1 || b.y < s.y0 || b.y > s.y1) continue; if (s.fall !== undefined && this.fall[s.fall]) continue;
      let t = ((b.x - s.x) * s.dx + (b.y - s.y) * s.dy) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const nx = b.x - s.x - t * s.dx, ny = b.y - s.y - t * s.dy, d = Math.hypot(nx, ny), u = T.R + s.r - d; if (u <= 0 || !d) continue;
      const h = this.stoss(b, nx / d, ny / d, u, s.e);
      if (s.schleuder !== undefined && h > 2.2 && t > .05 && t < .95) { b.vx += nx / d * 9; b.vy += ny / d * 9; this.plus(50, b.x, b.y); this.melde('schleuder', s.schleuder); }
      else if (s.ziel !== undefined && h > 1) this.ziel(s.ziel, b);
      else if (s.fall !== undefined && h > 1.5 && ny > 0) { this.krug(s.fall); if (h > 12) this.krug(s.fall === 1 ? (b.x < T.fall[1].x ? 0 : 2) : 1); }
      else if (h > 3) this.melde('klack', Math.min(1, h / 20));
    }
    if (b.bahn) { if (b.y < T.klappe[0][1] - .5) { b.bahn = false; this.melde('imspiel'); if (this.schutzBereit) { this.schutz = Math.max(this.schutz, 14); this.schutzBereit = false; } } }
    else { const s = this.klappe; let t = ((b.x - s.x) * s.dx + (b.y - s.y) * s.dy) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const nx = b.x - s.x - t * s.dx, ny = b.y - s.y - t * s.dy, d = Math.hypot(nx, ny); if (d < T.R + s.r && d) this.stoss(b, nx / d, ny / d, T.R + s.r - d, s.e); }
    // Einbahn-Bügel oben links: lässt nur nach rechts durch
    { const s = this.einbahn; let t = ((b.x - s.x) * s.dx + (b.y - s.y) * s.dy) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const nx = b.x - s.x - t * s.dx, ny = b.y - s.y - t * s.dy, d = Math.hypot(nx, ny); if (d < T.R + s.r && d) { if (b.vx > .5 && nx < 0) { if (!b.durch) this.schleife(b); b.durch = true; } if (!b.durch) { const h = this.stoss(b, nx / d, ny / d, T.R + s.r - d, s.e); if (h > 3) this.melde('klack', .6); } } else b.durch = false; }
    T.kappen.forEach((k, i) => { const nx = b.x - k.x, ny = b.y - k.y, d = Math.hypot(nx, ny), u = T.R + k.r - d; if (u > 0) { const h = this.stoss(b, nx / d, ny / d, u, .4); if (h > .3) { const w = b.vx * nx / d + b.vy * ny / d, z = Math.max(0, 11.5 - w); b.vx += nx / d * z; b.vy += ny / d * z; this.kappe(i, k); } } });
    for (const f of this.fl) {
      const c = Math.cos(f.a) * f.s, s = Math.sin(f.a), rx = b.x - f.x, ry = b.y - f.y; let t = (rx * c + ry * s) / f.l; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const nx = rx - t * f.l * c, ny = ry - t * f.l * s, d = Math.hypot(nx, ny), u = T.R + (T.fr0 + (T.fr1 - T.fr0) * t) * f.k - d;
      if (u > 0 && d) { const w = f.w * f.s; this.stoss(b, nx / d, ny / d, u, .5, -w * t * f.l * s, w * t * f.l * c); if (f.w && f.k === 1) { b.hilfe = .005; b.von = f.s; } }
    }
    if (b.bahn && b.y > T.feder.y - .3 - T.R && b.vy >= 0) { b.y = T.feder.y - .3 - T.R; b.vy = b.vy > 3 ? -b.vy * .25 : 0; b.vx = 0; if (this.spann) b.y += this.spann * .75; }
    T.gassen.forEach((g, i) => { if (Math.abs(b.x - g.x) < .42 && (oy < g.y) !== (b.y < g.y) && !b.bahn) this.gasse(i, g); });
    T.rampen.forEach((r, i) => { if (b.vy < -3 && oy >= r.y && b.y < r.y && Math.abs(b.x - r.x) < r.w / 2) { b.r = { i, s: .35, v: v * .97, oben: false }; b.vx = b.vy = 0; this.melde('auframpe', i); } });
    if (b.r) return;
    const d = T.dreher; if (Math.abs(b.x - d.x) < d.w / 2 && (oy < d.y) !== (b.y < d.y)) { this.drehW = b.vy * 2.2; this.melde('drehstart'); }
    const drin = l => { const a = Math.hypot(b.x - l.x, b.y - l.y); return a < l.r * .8 && (v < 16 || a < .17); };
    if (!b.frei) { if (drin(T.loch)) this.fass(b); else if (drin(T.stamm)) this.stamm(b); } else if (Math.hypot(b.x - b.frei.x, b.y - b.frei.y) > .9) b.frei = null;
    // Türsteher: wirft im linken Aus eine Kugel zurück
    if (this.tuer && b.x < 1.12 && b.y > T.tuersteher.y - .3 && b.y < 17.6 && b.vy > 0) { this.tuer = false; this.tuerStoss = .3; b.x = .7; b.vx = 0; b.vy = -25; this.plus(1000, 1.2, 16); this.melde('tuersteher'); }
    if (b.y > T.H - .15 && !b.bahn) b.weg = true;
    // hängt die Kugel irgendwo fest, rüttelt der Tisch
    if (!b.bahn && Math.abs(b.x - ox) + Math.abs(b.y - oy) < .0006) { b.still += dt; if (b.still > (b.y > 15 ? 6 : 1.2) && !this.fl.some(f => f.an)) { b.still = 0; b.vx += (Math.random() - .5) * 10; b.vy -= 4 + Math.random() * 4; this.melde('ruettel'); } } else if (b.still) b.still = Math.max(0, b.still - dt * 3);
    if (!(b.x > -.5 && b.x < 10.5 && b.y > -.5)) { b.x = 7; b.y = 3; b.vx = b.vy = 0; }   // Sicherheitsnetz
  }
  // Auf dem Handy ist jeder Schuss nur ein paar Millimeter breit: knapp daneben wird auf Rampe, Schleife oder Fass gelenkt
  zielhilfe(b, v) {
    if (b.vy > -13) return; let best = null;
    for (const [x, y, s, k] of [[2.1, 8.6, -1, .13], [1.08, 8.5, -1, .1], [6.3, 8.6, 1, .15], [7.75, 7.1, 1, .11]]) {
      if (s !== b.von) continue; const t = Math.hypot(x - b.x, y - b.y) / v, a = Math.atan2(x - b.x, -(y - b.y - .5 * this.G * t * t)), w = a - Math.atan2(b.vx, -b.vy);
      if (Math.abs(w) < k && (!best || Math.abs(w) < Math.abs(best.w))) best = { w, a };
    }
    if (best) { b.vx = Math.sin(best.a) * v; b.vy = -Math.cos(best.a) * v; }
  }
  // ---- Treffer ----
  kappe(i, k) {
    this.plus(200, k.x, k.y - .6); this.bonus.kappen++; this.melde('kappe', i); this.fuer(4, k);
    if (!this.voll && !this.freibier) { this.glas = Math.min(1, this.glas + 1 / 30); if (this.glas > .999) { this.voll = true; this.melde('glasvoll'); } }
  }
  gasse(i, g) {
    if (this.skillAn) { this.skillAn = false; if (i === this.skill) { const p = this.plus(15000, g.x, g.y); this.melde('skill', { p }); } }
    this.plus(500, g.x, g.y); if (this.gassen[i]) { this.melde('gasse', 0); return; } this.gassen[i] = 1; this.melde('gasse', 1);
    if (this.gassen.every(Boolean)) { this.gassen = [0, 0, 0]; if (this.mal < 6) { this.mal++; this.melde('mal', this.mal); } else { this.plus(20000); this.melde('mal', 6); } }
  }
  schuss(art, b, n) { // Rampen und Schleife dicht hintereinander geben eine Kombo, bei mehreren Kugeln Jackpots
    this.kombo++; this.komboT = 5; let p = n;
    if (this.kombo > 1) { const q = this.plus(3000 * (this.kombo - 1)); this.melde('kombo', { n: this.kombo, p: q }); }
    if (this.freibier || this.finale) { this.jackpots++; const q = this.plus(this.finale ? 20000 : 15000, b.x + 1, b.y); this.melde('jackpot', { p: q, super: this.freibier && this.jackpots % 3 === 0 }); if (this.freibier && this.jackpots % 3 === 0) this.superAn = true; p = 0; }
    if (p) this.plus(p, b.x + .8, b.y);
  }
  rampe(i, b) {
    this.rampen++; this.bonus.rampen++; this.melde('rampe', i); this.schuss('rampe', b, 2500);
    if (this.mission?.i === 1 && this.mission.seite !== i) { this.mission.seite = i; this.fuer(1, b); }
    if (this.rampen === 12) { this.extra++; this.melde('extra', '12 Rampen'); }
  }
  schleife(b) { this.melde('schleife'); this.schuss('schleife', b, 1500); }
  ziel(i, b) {
    if (this.zielT > this.zeit) return; this.zielT = this.zeit + .08; const alt = this.prost[i]; this.prost[i] = 1; this.bonus.ziele++; this.plus(alt ? 250 : 1500, b.x, b.y); this.melde('ziel', { i, neu: !alt });
    if (this.mission?.i === 2 && this.mission.dart === i) { this.mission.dart = (i + 1 + Math.floor(Math.random() * 4)) % 5; this.fuer(2, b); }
    if (this.prost.every(Boolean)) { this.prost = [0, 0, 0, 0, 0]; this.prostZahl++; this.tuer = true; const p = this.plus(25000 * this.prostZahl); const ex = this.prostZahl === 1; if (ex) this.extra++; this.melde('prost', { p, extra: ex }); }
  }
  krug(i) {
    if (this.fall[i]) return; this.fall[i] = 1; this.bonus.ziele++; this.plus(1000, this.T.fall[i].x, 8); this.melde('krug', i); this.fuer(0, this.T.fall[i]);
    if (this.fall.every(Boolean)) {
      this.plus(5000);
      if (this.mission?.i === 0 || this.mehrere) { this.spaeter(.7, () => this.aufstellen()); return; }
      this.stammAuf = true; this.melde('stammAuf'); this.spaeter(25, () => { if (this.stammAuf && !this.kugeln.some(b => b.fest === 'stamm')) this.aufstellen(); }, { still: true });
    }
  }
  aufstellen() { // nicht aufrichten, solange eine Kugel dahinter liegt
    const T = this.T; if (this.kugeln.some(b => !b.r && Math.abs(b.x - T.stamm.x) < 1.1 && b.y > 6.9 && b.y < 8.6)) { this.spaeter(.3, () => this.aufstellen(), { still: true }); return; }
    this.fall = [0, 0, 0]; this.stammAuf = false; this.melde('aufgestellt');
  }
  auswurf(b, von, vx, vy, n = 0) { b.fest = false; b.frei = von; b.x = von.x; b.y = von.y; b.vx = vx; b.vy = vy; this.melde('auswurf', { n, x: von.x, y: von.y }); }
  halten(b, l, art) { b.fest = art; b.x = l.x; b.y = l.y; b.vx = b.vy = 0; }
  stamm(b) {
    const l = this.T.stamm; this.halten(b, l, 'stamm'); let t = 1.1;
    if (this.finale || this.freibier) this.plus(5000, l.x, l.y);
    else if (this.mission) { this.gluecksrad(l); t = 2.2; }
    else if (this.tour.every(Boolean)) { this.finaleStart(b); return; }
    else { this.missionStart(); t = 2.4; }
    this.spaeter(t, () => { this.fall = [1, 1, 1]; this.auswurf(b, l, (Math.random() - .5) * 3, 8); this.spaeter(.6, () => this.aufstellen(), { still: true }); });
  }
  missionStart() {
    let i = this.letzte; do i = (i + 1) % 6; while (this.tour[i]); this.letzte = i; const m = MISSIONEN[i];
    this.mission = { i, n: m.n, t: m.t, ziel: m.ziel, stand: 0, rest: m.zeit, zeit: m.zeit, w: m.w, seite: -1, dart: Math.floor(Math.random() * 5) }; this.melde('mission', this.mission);
  }
  // zählt einen Treffer für Mission i
  fuer(i, o) {
    const m = this.mission; if (!m || m.i !== i) return; m.stand++; this.plus(MISSIONEN[i].p, o.x, o.y);
    if (m.stand < m.ziel) { this.melde('missionTreffer', m); return; }
    this.mission = null; this.tour[i] = 1; const n = this.tour.filter(Boolean).length, p = this.plus(30000 + 10000 * n); this.melde('missionGeschafft', { ...m, p, kneipen: n }); if (n === 6) this.melde('tourFertig');
  }
  gluecksrad(o) {
    const w = [['10.000 Punkte', () => this.plus(10000)], ['30.000 Punkte', () => this.plus(30000)], ['Glas halb voller', () => { if (!this.voll) { this.glas = Math.min(1, this.glas + .5); if (this.glas > .999) { this.voll = true; this.melde('glasvoll'); } } }], ['20 Sekunden Rettung', () => { this.schutz = 22; }], ['Türsteher ist da', () => { this.tuer = true; }], ['Alle Punkte einen Schritt höher', () => { this.mal = Math.min(6, this.mal + 1); }], ['15 Sekunden mehr Zeit', () => { if (this.mission) this.mission.rest += 15; }]];
    const k = Math.floor(Math.random() * w.length); this.melde('rad', { alle: w.map(x => x[0]), k }); this.spaeter(1.7, () => { w[k][1](); this.melde('radfertig', w[k][0]); });
  }
  dazu(b, l, zahl, t) { // Kugel b wieder auswerfen, dann noch zahl weitere aus demselben Loch
    const raus = (k, n) => this.auswurf(k, l, l === this.T.loch ? -3 - Math.random() * 3 : (Math.random() - .5) * 4, 7 + Math.random() * 2, n);
    this.spaeter(t, () => raus(b, 0)); for (let n = 1; n <= zahl; n++) this.spaeter(t + n * .8, () => { const k = { x: 0, y: 0, vx: 0, vy: 0, bahn: false, still: 0 }; this.kugeln.push(k); raus(k, n); });
  }
  fass(b) {
    const l = this.T.loch; this.halten(b, l, 'fass');
    if (this.superAn && this.freibier) { this.superAn = false; const p = this.plus(75000); this.melde('superjackpot', { p }); this.dazu(b, l, 0, 1.4); return; }
    const war = this.mission?.i === 5; this.fuer(5, l);
    if (this.voll && !this.finale) { this.voll = false; this.freibier = true; this.jackpots = 0; this.superAn = false; const p = this.plus(20000); this.melde('freibier', { p }); this.schutz = Math.max(this.schutz, 16); this.dazu(b, l, 2, 2); return; }
    const p = this.plus(5000, l.x - .4, l.y); if (!war) this.melde('fass', { p }); this.spaeter(.9, () => this.auswurf(b, l, .5 + Math.random(), 3));   // rollt auf den oberen Flipper
  }
  finaleStart(b) { this.finale = true; this.finaleT = 60; this.fall = [1, 1, 1]; this.schutz = 62; const p = this.plus(50000); this.melde('finale', { p }); this.dazu(b, this.T.stamm, 3, 2.6); }
  finaleEnde() { this.finale = false; this.tour = [0, 0, 0, 0, 0, 0]; const p = this.plus(100000); this.melde('finaleEnde', { p }); this.aufstellen(); }
  // ---- Kugel verloren ----
  weg() {
    const n = this.kugeln.filter(b => b.weg).length; this.kugeln = this.kugeln.filter(b => !b.weg);
    if (this.schutz > 0) { for (let i = 0; i < n; i++) this.spaeter(.5 + i * .7, () => { const s = this.skillAn; this.legen(); this.skillAn = s; this.schutzBereit = false; const b = this.kugeln[this.kugeln.length - 1]; b.y = this.T.feder.y - .3; b.vy = -30 - Math.random(); this.melde('abschuss', .8); }, { schutz: true }); this.melde('gerettet'); return; }
    const kommt = this.warte.some(w => !w.still); this.melde('verloren', this.kugeln.length);
    if (this.freibier && this.kugeln.length <= 1 && !kommt) { this.freibier = this.superAn = false; this.glas = 0; this.melde('freibierEnde'); }
    if (this.kugeln.length || kommt) return;
    if (this.finale) this.finaleEnde(); this.freibier = this.superAn = false; if (this.mission) { const m = this.mission; this.mission = null; this.melde('missionAus', m); }
    const b = this.bonus, p = (b.rampen * 1000 + b.ziele * 300 + b.kappen * 50) * this.mal; this.punkte += p; this.melde('bonus', { ...b, mal: this.mal, p }); this.bonus = { rampen: 0, ziele: 0, kappen: 0 };
    this.mal = 1; this.gassen = [0, 0, 0]; this.kombo = 0; if (!this.voll) this.glas = Math.min(this.glas, .96);
    if (this.extra) { this.extra--; this.spaeter(2.6, () => { this.tuer = true; this.melde('nochmal'); this.legen(); }); }
    else if (this.kugel < 3) this.spaeter(2.6, () => { this.kugel++; this.tuer = true; this.melde('naechste', this.kugel); this.legen(); });
    else { this.aus = true; this.fl.forEach(f => f.an = false); this.melde('ende', this.punkte); }
  }
}
if (typeof module !== 'undefined') module.exports = Flipper;

// ---- Anzeige und Bedienung ----
  const W = document.createElement('div'); W.id = 'fp'; W.innerHTML = HTML;
  const $ = i => W.querySelector('#fp-' + i), T = TISCH, zahl = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  // ---- Rangliste: der höchste Score jeder Person. Die Daten kommen aus app.js: leute() sortiert mit { me, name, html, points, disc }, best(), melden(p), merken(p), netz(). ----
  let app = null, bestVor = 0, platzVor = -1;
  const liste = () => {
    if (!app || !W.isConnected) return;
    $('liste').innerHTML = app.leute().map((l, i) => `<li${l.me ? ' class="ich"' : ''}><i>${l.points ? i + 1 : ''}</i><span class="kap">${l.disc}</span><b>${l.html}</b>${l.points ? `<span>${zahl(l.points)}</span>` : '<span class="leer">noch nicht gespielt</span>'}</li>`).join('');
    $('netz').textContent = app.netz(); $('netz').hidden = !app.netz();
  };

  $('tour').innerHTML = MISSIONEN.map(m => `<li><b>${m.n}</b><span>${m.t}</span></li>`).join('');

  // ---- Bilder ----
  // Erst laden, wenn jemand spielt. Ohne Netz schlägt es fehl und der nächste Tipp versucht es noch mal.
  const B = {}, hol = (i, src) => new Promise((ja, nein) => { if (i.naturalWidth) return ja(); i.onload = ja; i.onerror = () => { i.removeAttribute('src'); nein(new Error('netz')); }; i.src = src; });
  const laden = () => Promise.all([hol($('platte'), 'flipper-tisch.webp'), ...['lampen', 'schaum', 'kugel', 'dreher', 'feder', 'fass', 'oben', 'krug', 'klein', ...[0, 1, 2].flatMap(i => [`kappe${i}0`, `kappe${i}1`]), 'hebel'].map(n => hol(B[n] ||= new Image(), `flipper-${n}.webp`)),
    ...['20px Siegerschrift', '900 20px Anzeige'].map(f => document.fonts.load(f).catch(() => {}))]);
  const c = $('bild'), g = c.getContext('2d'), KY = Math.cos(Math.PI / 9), KZ = Math.sin(Math.PI / 9), BR = 10.7, HO = 19.1;
  let S = 1; const X = x => (x + .35) * S, Y = (y, z = 0) => (y * KY - z * KZ + .6) * S;
  const masse = () => {
    if ($('spiel').hidden) return; const h = $('spiel').clientHeight - $('spiel').firstElementChild.offsetHeight, w = $('spiel').clientWidth, s = Math.min(w / BR, h / HO);
    $('tisch').style.cssText = `width:${s * BR}px;height:${s * HO}px`; const d = Math.min(devicePixelRatio || 1, 2.5); c.width = Math.round(s * BR * d); c.height = Math.round(s * HO * d); S = c.width / BR;
  };
  addEventListener('resize', masse);
  // Ausschnitt b (in Tischbreiten) mittig auf (x, y, z)
  const mal = (b, x, y, z, w, h, k = 1) => g.drawImage(b, X(x) - w * S * k / 2, Y(y, z) - h * S * k / 2, w * S * k, h * S * k);

  let F = null, laeuft = false, laedt = false, gezeigt = 0, licht, funken, texte, meldung, meldT, ende = 0, wackel = 0, glasZeig = 0, tippZahl = 0, getippt = false, rad = null;
  const ruf = (t, u = '', kurz) => { const r = $('ruf'); r.className = ''; r.innerHTML = t + (u ? `<small>${u}</small>` : ''); void r.offsetWidth; r.className = kurz ? 'an kurz' : 'an'; };
  const sag = (t, s = 2) => { meldung = t; meldT = s; };
  const funk = (x, y, n, farbe) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 2 + Math.random() * 6; funken.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, t: .35 + Math.random() * .35, r: .04 + Math.random() * .08, farbe }); } if (funken.length > 140) funken.splice(0, funken.length - 140); };
  const ereignis = (n, d) => {
    if (n === 'flip') TON.play('flip');
    else if (n === 'kappe') { licht['k' + d] = .16; TON.play('flipkappe'); funk(T.kappen[d].x, T.kappen[d].y, 7, '#fff1cf'); }
    else if (n === 'schleuder') { licht['s' + d] = .12; TON.play('flipschleuder'); }
    else if (n === 'klack') { if (d > .25) TON.play('flipklack'); }
    else if (n === 'dreher') TON.play('flipdreh');
    else if (n === 'punkte') texte.push({ ...d, t: .8 });
    else if (n === 'ziel') { TON.play('flipziel'); if (d.neu && !F.mission) { const f = F.prost.filter(x => !x).length; if (f && f < 5) sag(f === 1 ? 'Noch ein Buchstabe bis PROST' : `Noch ${f} Buchstaben bis PROST`); } }
    else if (n === 'gasse') TON.play('flipgasse');
    else if (n === 'skill') { TON.play('flipmal'); ruf('Meisterschuss!', '+' + zahl(d.p), 1); }
    else if (n === 'mal') { TON.play('flipmal'); licht.mal = 1.4; ruf(d + 'x', 'Alle Punkte mal ' + d, 1); }
    else if (n === 'prost') { TON.play('flipprost'); licht.prost = 1.8; wackel = .3; ruf('Prost!', '+' + zahl(d.p) + (d.extra ? '<br>Extrakugel' : '')); funk(T.M, 10.5, 40, '#ffd45e'); }
    else if (n === 'glasvoll') { TON.play('flipmal'); ruf('Glas voll!', 'Schieß ins Fass', 1); }
    else if (n === 'fass') { TON.play('flipfass'); sag(F.voll ? '' : 'Rechts halten: der kleine Flipper fängt die Kugel', 2.4); }
    else if (n === 'freibier') { TON.play('flipfreibier'); wackel = .5; ruf('Freibier!', 'Rampen und Schleife<br>sind Jackpots'); funk(T.loch.x, T.loch.y, 50, '#fff6e0'); }
    else if (n === 'freibierEnde') sag('Freibier ist vorbei', 2.5);
    else if (n === 'jackpot') { TON.play('flipjackpot'); wackel = .25; ruf('Jackpot!', '+' + zahl(d.p) + (d.super ? '<br>Fass gibt Superjackpot' : ''), 1); }
    else if (n === 'superjackpot') { TON.play('flipfreibier'); wackel = .6; ruf('Super-<br>jackpot!', '+' + zahl(d.p)); funk(T.loch.x, T.loch.y, 60, '#ffd45e'); }
    else if (n === 'auframpe') TON.play('fliprampe');
    else if (n === 'rampe') { licht['r' + d] = .5; TON.play('flipgasse'); if (!F.mission && !F.mehrere && F.rampen < 12) sag(`Noch ${12 - F.rampen} ${F.rampen === 11 ? 'Rampe' : 'Rampen'} bis Extrakugel`); }
    else if (n === 'kombo') { TON.play('flipmal'); if (!F.mehrere) sag(`${d.n}er-Kombo: +${zahl(d.p)}`, 2.2); }
    else if (n === 'extra') { TON.play('flipprost'); ruf('Extrakugel!', d); }
    else if (n === 'krug') { TON.play('flipkrug'); funk(T.fall[d].x, T.fall[d].y, 8, '#ffd45e'); }
    else if (n === 'stammAuf') { TON.play('flipmal'); if (F.tour.every(Boolean)) ruf('Letzte Runde', 'Schieß ins Tor in der Mitte'); else ruf(F.mission ? 'Glücksrad!' : 'Tor offen!', 'Schieß in die Mitte', 1); }
    else if (n === 'mission') { TON.play('flipmission'); ruf(d.n, d.t); }
    else if (n === 'missionTreffer') { TON.play('flipziel'); sag(`${d.n}: noch ${d.ziel - d.stand}`, 1.6); }
    else if (n === 'missionGeschafft') { TON.play('flipprost'); wackel = .3; ruf('Geschafft!', `${d.n}: +${zahl(d.p)}<br>${d.kneipen} von 6 Kneipen`, 1); funk(T.M, 10.5, 40, '#c79bff'); }
    else if (n === 'missionAus') { TON.play('flipweg'); sag(`${d.n}: Zeit vorbei`, 2.4); }
    else if (n === 'tourFertig') sag('Tour komplett! Tor in der Mitte öffnen', 5);
    else if (n === 'rad') { rad = { ...d, t: 0 }; TON.play('flipmission'); }
    else if (n === 'radfertig') { TON.play('flipmal'); sag('Glücksrad: ' + d, 2.6); }
    else if (n === 'finale') { TON.play('flipfreibier'); wackel = .6; ruf('Sperrstunde!', '4 Kugeln, 60 Sekunden<br>Alles ist Jackpot'); }
    else if (n === 'finaleEnde') { TON.play('flipprost'); ruf('Feierabend!', '+' + zahl(d.p)); }
    else if (n === 'tuersteher') { TON.play('flipschuss'); ruf('Drin bleiben!', 'Der Türsteher wirft zurück', 1); funk(.75, 16.6, 12, '#8dffc4'); }
    else if (n === 'auswurf') { TON.play('flipschuss'); funk(d.x, d.y, 10, '#fff6e0'); }
    else if (n === 'abschuss') { TON.play('flipschuss'); tippZahl++; }
    else if (n === 'gerettet') { TON.play('flipgasse'); sag('Gerettet! Kugel kommt zurück'); }
    else if (n === 'verloren') { if (!d) TON.play('flipweg'); }
    else if (n === 'bonus') { ruf('Bonus', `+${zahl(d.p)}`); sag(`${d.rampen} Rampen, ${d.ziele} Ziele, ${d.kappen} Korken${d.mal > 1 ? ' x' + d.mal : ''}`, 2.6); }
    else if (n === 'nochmal') ruf('Extrakugel');
    else if (n === 'naechste') ruf('Kugel ' + d, d === 3 ? 'Die letzte' : '');
    else if (n === 'ende') ende = 2.6;
  };

  // ---- Zeichnen ----
  const lampe = k => {   // Ausschnitt aus dem Bild mit eingeschalteten Lampen
    const [x, y, r] = T.lampen[k], w = k === 'nochmal' ? 1.25 : k[0] === 'a' ? .4 : r + .09, h = k === 'nochmal' ? .75 : k[0] === 'a' ? (k === 'a2' ? .3 : .5) : r + .09, q = B.lampen.width / BR;
    g.save(); if (k[0] !== 'a' && k !== 'nochmal') { g.beginPath(); g.arc(X(x), Y(y), w * S, 0, 7); g.clip(); }
    g.drawImage(B.lampen, (x + .35 - w) * q, (y * KY + .6 - h) * q, 2 * w * q, 2 * h * q, X(x) - w * S, Y(y) - h * S, 2 * w * S, 2 * h * S); g.restore();
  };
  // Welche Pfeile gerade zählen
  const pfeile = () => {
    if (F.finale) return ['a0', 'a1', 'a3']; if (F.freibier) return F.superAn ? ['a4', 'a0', 'a1', 'a3'] : ['a0', 'a1', 'a3'];
    const o = []; if (F.mission) o.push(...F.mission.w.filter(a => F.mission.i !== 1 || F.mission.seite < 0 || (a === 'a1' ? 0 : 1) !== F.mission.seite)); if (F.voll) o.push('a4'); if (F.stammAuf) o.push('a2'); return o;
  };
  const teil = b => {   // alles, was höher ist als die Kugel; b = Kugel, dann nur, was sie verdeckt
    T.kappen.forEach((k, i) => { if (!b || (b.y < k.y && Math.hypot(b.x - k.x, b.y - k.y) < 1.8)) mal(B[`kappe${i}${licht['k' + i] > 0 || (F.freibier && Math.floor(F.zeit * 6) % 3 === i) ? 1 : 0}`], k.x, k.y, .35, 2, 2, licht['k' + i] > 0 ? 1.07 : 1); });
    T.fall.forEach((k, i) => { if (!F.fall[i] && (!b || (b.y < k.y && b.y > 6.8 && Math.abs(b.x - k.x) < .6))) mal(B.krug, k.x, k.y, .25, .8, .8); });
    if (!b || (b.x > 6.6 && b.y < 5.6)) mal(B.fass, 8.02, 5.9, .7, 2.2, 2.4);
  };
  const malen = dt => {
    g.clearRect(0, 0, c.width, c.height); const t = F.zeit, bl = Math.floor(t * 5) % 2, q = B.lampen.width / BR;
    // Bierglas füllt sich, der Schaum schwimmt oben
    glasZeig += (F.glas - glasZeig) * Math.min(1, dt * (F.freibier ? 1 : 5)); if (F.freibier) F.glas = Math.max(0, F.glas - dt / 12);
    { const G = T.glas, f = glasZeig, y0 = G.y0 + .15, y = G.y1 - (G.y1 - y0) * f; if (f > .015) {
      const oben = (y * KY + .6), unten = G.y1 * KY + .75, l = G.x + .35 - 1.5, b = 3; g.drawImage(B.lampen, l * q, oben * q, b * q, (unten - oben) * q, l * S, oben * S, b * S, (unten - oben) * S);
      const sy = (y - y0) * KY, sh = 1.75; g.globalAlpha = Math.min(1, f * 8); g.save(); g.beginPath(); g.rect(l * S, 0, b * S, (G.y1 * KY + .6) * S); g.clip(); g.drawImage(B.schaum, 0, 0, B.schaum.width, B.schaum.height, l * S, ((G.y0 - .7) * KY + .6 + sy) * S, b * S, sh * S); g.restore(); g.globalAlpha = 1; } }
    const lauf = n => F.mehrere && Math.floor(t * 8) % n, m = F.mission;
    F.gassen.forEach((a, i) => { if (F.skillAn && F.kugeln.some(b => b.bahn || b.y < 3) ? i === F.skill && bl : a || (licht.mal > 0 && bl)) lampe('g' + i); });
    F.prost.forEach((a, i) => { if (m?.i === 2 ? m.dart === i ? bl : a : a || (licht.prost > 0 && bl) || lauf(5) === i) lampe('p' + i); });
    for (let i = 2; i <= 6; i++) if (F.mal >= i || lauf(5) === i - 2) lampe('x' + i);
    for (let i = 0; i < 6; i++) if (F.tour[i] || (m?.i === i && bl) || lauf(6) === i) lampe('m' + i);
    if (bl) pfeile().forEach(lampe); if (F.tuer) lampe('kick');
    if (F.schutz > 0 && (F.schutz > 3 || Math.floor(t * 8) % 2) || F.schutzBereit) lampe('nochmal');
    T.schleudern.forEach((d, i) => { if (licht['s' + i] > 0) { g.fillStyle = '#fff2c4c0'; g.beginPath(); d.forEach(([x, y], j) => g[j ? 'lineTo' : 'moveTo'](X(x), Y(y, .5))); g.fill(); } });
    // Abschussfeder
    g.save(); g.beginPath(); g.rect(0, 0, c.width, Y(19.28, .3)); g.clip(); mal(B.feder, T.feder.x, T.feder.y - .3 + F.spann * .75 + .8, .27, .7, 2); g.restore();
    for (const b of F.kugeln) { if (b.fest || b.r) continue; g.fillStyle = '#05010a70'; g.beginPath(); g.ellipse(X(b.x + .1), Y(b.y + .12), .29 * S, .25 * S, 0, 0, 7); g.fill(); }
    g.save(); g.beginPath(); g.rect(0, 0, c.width, Y(17.72)); g.clip(); mal(B.feder, T.tuersteher.x, T.tuersteher.y + .95 - Math.max(0, F.tuerStoss) * 3, .27, .7, 2); g.restore();
    // Drehtor
    { const d = T.dreher, k = Math.cos(F.dreh), h = Math.max(.12, Math.abs(k)); g.save(); g.translate(X(d.x), Y(d.y, .36)); g.scale(1, h); g.drawImage(B.dreher, -.5 * S, -.4 * S, S, .8 * S); g.restore(); }
    teil();
    F.fl.forEach(f => { const n = Math.max(0, Math.min(7, Math.round((f.a - f.ruhe) / (f.hoch - f.ruhe) * 7))), im = f.k === 1 ? B.hebel : B.klein, w = im.width / 8;
      g.save(); g.fillStyle = '#05010a60'; g.translate(X(f.x + .12), Y(f.y + .16)); g.scale(f.s, KY); g.rotate(f.a); g.beginPath(); g.moveTo(0, -.22 * S); g.lineTo(f.l * S, -.13 * S); g.arc(f.l * S, 0, .13 * S, -1.57, 1.57); g.lineTo(0, .22 * S); g.arc(0, 0, .22 * S, 1.57, -1.57); g.fill(); g.restore();
      g.save(); g.translate(X(f.x), 0); g.scale(f.s, 1); g.drawImage(im, n * w, 0, w, im.height, (.65 - 1.1) * S, Y(f.y, .3) - 1.1 * S, 2.2 * S, 2.2 * S); g.restore(); });
    const kugel = b => {
      const v = b.r ? 0 : Math.hypot(b.vx, b.vy);
      if (v > 12) { const n = Math.min(1, (v - 12) / 20); g.strokeStyle = `rgba(255,225,190,${.3 * n})`; g.lineWidth = .36 * S; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(b.x), Y(b.y, .24)); g.lineTo(X(b.x - b.vx * .028), Y(b.y - b.vy * .028, .24)); g.stroke(); }
      mal(B.kugel, b.x, b.y, (b.z || 0) + .24, .6, .6, T.R / .27);
    };
    for (const b of F.kugeln) if (!b.fest && !b.r) { kugel(b); teil(b); }
    // Rampen liegen über dem Tisch, Kugeln auf der Rampe über den Rampen
    { const e = B.oben.width / BR; for (const [x, w] of [[0, 3.2], [5.7, 3.7]]) g.drawImage(B.oben, x * e, 2.6 * e, w * e, 11.8 * e, x * S, 2.6 * S, w * S, 11.8 * S); }
    for (const b of F.kugeln) if (b.r) kugel(b);
    funken = funken.filter(f => (f.t -= dt) > 0); for (const f of funken) { f.vy += 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; g.globalAlpha = Math.min(1, f.t * 4); g.fillStyle = f.farbe; g.beginPath(); g.arc(X(f.x), Y(f.y, .6), f.r * S, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.lineJoin = 'round'; texte = texte.filter(x => (x.t -= dt) > 0).slice(-9);
    for (const x of texte) { g.globalAlpha = Math.min(1, x.t * 3); g.font = `${(x.p >= 5000 ? .7 : x.p >= 1000 ? .52 : .4) * S}px Siegerschrift`; g.lineWidth = .13 * S; g.strokeStyle = '#3a0618'; g.fillStyle = x.p >= 1000 ? '#ffd45e' : '#fff3d9'; const px = Math.max(1.2 * S, Math.min(c.width - 1.4 * S, X(x.x))), py = Y(x.y, .8) - (.8 - x.t) * S; g.strokeText(zahl(x.p), px, py); g.fillText(zahl(x.p), px, py); }
    g.globalAlpha = 1;
    if (F.zieht) { const h = 3.4 * S, x = X(8.55), y = Y(16.6); g.fillStyle = '#0b0418d9'; g.beginPath(); g.roundRect(x - .2 * S, y - h, .4 * S, h, .2 * S); g.fill(); const v = g.createLinearGradient(0, y, 0, y - h); v.addColorStop(0, '#ffd45e'); v.addColorStop(1, '#ff2d3f'); g.fillStyle = v; g.beginPath(); g.roundRect(x - .13 * S, y - (h - .1 * S) * Math.max(.09, F.spann), .26 * S, (h - .1 * S) * Math.max(.09, F.spann) - .07 * S, .13 * S); g.fill(); }
  };
  // Glücksrad: dreht sich 1,6 Sekunden und hält beim Gewinn oben an
  const RADTEXT = ['10.000', '30.000', 'Glas', 'Rettung', 'Türsteher', 'Faktor', '+15 Sek.'], RADFARBE = ['#c81524', '#1259b3', '#e39a12', '#157a45', '#7a2fb5', '#d9541e', '#0f8a9c'];
  const radMalen = dt => {
    if (!rad) return; rad.t += dt; if (rad.t > 2.3) { rad = null; return; } const n = 7, w = 2 * Math.PI / n, u = Math.min(1, rad.t / 1.6), e = 1 - (1 - u) ** 3, a0 = -Math.PI / 2 - (rad.k + .5) * w + (e - 1) * 6 * Math.PI, R = 3 * S, k = Math.min(1, rad.t * 6, (2.3 - rad.t) * 6);
    g.save(); g.translate(X(T.M), Y(9.3)); g.scale(k, k); g.fillStyle = '#0b0418'; g.beginPath(); g.arc(0, 0, R * 1.1, 0, 7); g.fill(); g.strokeStyle = '#ffc53a'; g.lineWidth = .16 * S; g.stroke();
    for (let i = 0; i < n; i++) { g.save(); g.rotate(a0 + i * w); g.fillStyle = RADFARBE[i]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, 0, w); g.fill(); g.rotate(w / 2); g.fillStyle = '#fff3d9'; g.font = `${.46 * S}px Siegerschrift`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(RADTEXT[i], R * .93, 0); g.restore(); }
    g.fillStyle = '#ffc53a'; g.beginPath(); g.arc(0, 0, .5 * S, 0, 7); g.fill(); g.fillStyle = '#fff3d9'; g.strokeStyle = '#6d0a1c'; g.lineWidth = .1 * S; g.beginPath(); g.moveTo(-.36 * S, -R * 1.2); g.lineTo(.36 * S, -R * 1.2); g.lineTo(0, -R * .93); g.closePath(); g.fill(); g.stroke(); g.restore();
  };
  // Kleine Punktbilder für die Anzeige
  const PUNKT = ['............|.#######....|.#.....###..|.#.#.#.#.#..|.#.#.#.#.#..|.#.#.#.#.#..|.#.#.#.#.#..|.#.#.#.###..|.#.....#....|.#######....|............', '............|......###...|.....#####..|.....#####..|.....#####..|....#.###...|...###......|..###.......|.###........|.##.........|............', '....####....|..##....##..|.#........#.|.#...##...#.|#...####...#|#...####...#|.#...##...#.|.#........#.|..##....##..|....####....|............', '............|....####....|...#....#...|..#......#..|.##########.|############|#.########.#|############|..##....##..|..##....##..|............', '.#.#.##.#.#.|############|.##########.|############|.###.##.###.|####....####|.###.##.###.|############|.##########.|############|.#.#.##.#.#.', '...######...|..#.#..#.#..|.##########.|.#..#..#..#.|.#..#..#..#.|.#..#..#..#.|.#..#..#..#.|.##########.|..#.#..#.#..|...######...|............'];
  const pk = $('punktbild'), pg = pk.getContext('2d'); let pAlt = '';
  const punktbild = () => {
    const i = F.mission ? F.mission.i : F.finale ? 4 : F.voll || F.freibier ? 5 : 0, voll = !F.mission && !F.mehrere && !F.voll, h = voll ? Math.round(F.glas * 8) : 0, an = F.mission || F.mehrere ? Math.floor(F.zeit * 3) % 2 : 0, neu = i + '/' + voll + h + an; if (neu === pAlt) return; pAlt = neu;
    pg.clearRect(0, 0, 60, 55); PUNKT[i].split('|').forEach((z, y) => [...z].forEach((p, x) => { const bier = voll && x > 1 && x < 7 && y > 1 && y < 9 && 9 - y <= h; pg.fillStyle = p === '#' ? an ? '#ffd45e' : '#ff9d1e' : bier ? '#c96a00' : '#2a120a'; pg.fillRect(x * 5 + .5, y * 5 + .5, 4, 4); }));
  };
  let gegner = [];                          // die anderen, der schwächste zuerst
  const zeile = () => {
    if (meldT > 0 && meldung) return meldung; const k = `Kugel ${F.kugel}/3` + (F.extra ? ' +1' : '');
    if (F.finale) return `Sperrstunde: noch ${Math.max(0, Math.ceil(F.finaleT))} Sek.`; if (F.freibier) return F.superAn ? 'Superjackpot im Fass!' : `Freibier: Jackpot ${F.jackpots % 3 + 1} von 3`; if (F.mission) return `${F.mission.n} ${F.mission.stand}/${F.mission.ziel} · ${Math.ceil(F.mission.rest)} Sek.`; if (F.voll) return 'Glas voll! Schieß ins Fass'; if (F.stammAuf) return 'Tor offen! Schieß in die Mitte';
    const vor = gegner.find(l => l.points > F.punkte); return `${k} · ${vor ? `${zahl(vor.points - F.punkte)} bis ${vor.name}` : 'Platz 1!'}`;
  };
  const setz = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  let alt = 0; const bild = jetzt => {
    if (!laeuft) return; if (!W.isConnected) return fahr(false); requestAnimationFrame(bild); const dt = Math.min(.05, (jetzt - alt) / 1000 || 0); alt = jetzt;
    F.lauf(dt); for (const k in licht) licht[k] -= dt; if (meldT > 0) meldT -= dt;
    malen(dt); radMalen(dt); punktbild(); $('uhr').style.transform = `scaleX(${F.mission ? Math.min(1, F.mission.rest / F.mission.zeit) : F.finale ? F.finaleT / 60 : 0})`; gezeigt = F.punkte - gezeigt < 5 ? F.punkte : gezeigt + (F.punkte - gezeigt) * Math.min(1, dt * 14); setz($('punkte'), zahl(gezeigt)); setz($('zeile'), zeile());
    setz($('tipp'), F.startklar && !F.zieht && F.zeit > 1 ? (tippZahl ? 'Halten und loslassen' : 'Halten, dann loslassen: Kugel fliegt') : tippZahl === 1 && !getippt && !F.startklar && F.kugel === 1 && F.kugeln.some(b => !b.bahn) ? 'Links und rechts tippen' : '');
    if (wackel > 0 && !ruhig) { wackel -= dt; $('tisch').style.transform = wackel > 0 ? `translate(${Math.sin(jetzt / 17) * 7 * wackel}px,${Math.cos(jetzt / 13) * 6 * wackel}px)` : ''; }
    if (ende > 0 && (ende -= dt) <= 0) fertig();
  };
  const fahr = an => { if (an === laeuft) return; laeuft = an; if (an) { alt = performance.now(); requestAnimationFrame(bild); } };

  // ---- Bedienung: linke Hälfte, rechte Hälfte, mehrere Finger; liegt die Kugel vor der Feder, spannt jeder Finger sie ---
  const finger = new Map(), tasten = () => { const s = [...finger.values()]; F.taste(0, s.includes(0)); F.taste(1, s.includes(1)); };
  const sp = $('spiel');
  sp.addEventListener('pointerdown', e => { if (!laeuft || e.target.closest('button')) return; e.preventDefault(); const r = sp.getBoundingClientRect(); finger.set(e.pointerId, e.clientX - r.left < r.width / 2 ? 0 : 1); if (F.startklar) F.ziehen(true); else if (tippZahl) getippt = true; tasten(); });
  const hoch = e => { if (!finger.delete(e.pointerId) || !F) return; tasten(); if (!finger.size) F.ziehen(false); };
  addEventListener('pointerup', hoch); addEventListener('pointercancel', hoch);
  for (const n of ['touchstart', 'touchmove']) sp.addEventListener(n, e => { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
  sp.addEventListener('contextmenu', e => e.preventDefault());
  const T_ = { ArrowLeft: 0, ArrowRight: 1 };
  addEventListener('keydown', e => { if (!laeuft || e.repeat) return; if (e.key in T_) { finger.set(e.key, T_[e.key]); tasten(); } else if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); F.ziehen(true); } });
  addEventListener('keyup', e => { if (!F) return; if (e.key in T_) { finger.delete(e.key); tasten(); } else if (e.key === ' ' || e.key === 'ArrowDown') F.ziehen(false); });

  // ---- Seiten ----
  const zeig = s => { for (const x of ['halle', 'spiel']) $(x).hidden = x !== s; $('zu').hidden = false; $(s).scrollTop = 0; if (s === 'halle') liste(); };
  const start = async () => {
    if (laedt) return; const los = $('los'), text = los.textContent; laedt = true; los.textContent = 'Wird geladen …'; $('netz').hidden = true;
    try { await laden(); } catch { $('netz').textContent = 'Keine Verbindung. Versuch es gleich noch mal.'; $('netz').hidden = false; $('netz').scrollIntoView({ block: 'center' }); return; } finally { laedt = false; los.textContent = text; }
    if (!W.isConnected) return;
    const l = app.leute(); gegner = l.filter(x => !x.me && x.points).reverse(); platzVor = l.findIndex(x => x.me); bestVor = l[platzVor]?.points || 0;
    licht = {}; funken = []; texte = []; meldung = ''; meldT = ende = wackel = gezeigt = glasZeig = tippZahl = 0; getippt = false; rad = null; pAlt = ''; finger.clear(); F = new Flipper(T, ereignis);
    $('ruf').className = ''; $('ruf').innerHTML = ''; $('tisch').style.transform = ''; $('pause').hidden = true; zeig('spiel'); masse(); fahr(true);
  };
  const fertig = () => {
    fahr(false); const p = F.punkte, vorher = Math.max(bestVor, app.best()), neu = p > vorher; let t, platz = -1;
    if (neu) { app.melden(p); platz = app.leute().findIndex(x => x.me); t = platz === 0 ? 'Neuer Rekord! Du bist auf Platz 1.' : `${vorher ? 'Dein neuer Bestwert' : 'Dein erster Score'}, Platz ${platz + 1}.` + (vorher && platz < platzVor ? ' Aufgestiegen!' : ''); }
    else t = vorher ? `Dein Bestwert bleibt ${zahl(vorher)}.` : 'Diesmal gab es keine Punkte.';
    $('htitel').textContent = !neu ? 'Kugeln weg' : platz === 0 ? 'Rekord!' : 'Bestwert!'; $('ergebnis').hidden = false; $('epunkte').textContent = zahl(p); $('etext').textContent = t; $('hinfo').hidden = true; $('los').textContent = 'Nochmal spielen';
    TON.play('flipende'); zeig('halle');
  };
  const vorn = () => { $('htitel').textContent = 'Flipper'; $('ergebnis').hidden = true; $('hinfo').hidden = false; $('los').textContent = 'Kugel einwerfen'; zeig('halle'); };
  // Pause. Der Score bis hierher wird gemerkt, falls das Handy die App im Hintergrund beendet.
  const halt = () => { if (!laeuft) return; finger.clear(); F.taste(0, false); F.taste(1, false); if (F.zieht) { F.zieht = false; F.spann = 0; } fahr(false); $('pause').hidden = false; $('zu').hidden = true; if (F.punkte > Math.max(bestVor, app.best())) app.merken(F.punkte); };
  const imSpiel = () => W.isConnected && !$('spiel').hidden;
  $('los').onclick = start; $('weiter').onclick = () => { $('pause').hidden = true; $('zu').hidden = false; fahr(true); }; $('schluss').onclick = () => { $('pause').hidden = true; fertig(); };
  // Schließen heißt im Spiel erst einmal Pause, true: das Blatt darf zu
  const zurueck = () => { if (!imSpiel()) return true; if (ende <= 0) halt(); return false; };
  $('zu').onclick = () => zurueck() && app.zu();
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
  return { offen: a => { app = a; vorn(); return W; }, liste, zurueck, weg: () => fahr(false), get spiel() { return F; } };
})();
