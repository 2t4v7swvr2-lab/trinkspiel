// Spiel „Flipper“: jeder spielt allein am eigenen Handy. app.js öffnet es mit FLIPPER.offen() und kümmert sich um die Rangliste.
// TISCH ist die einzige Quelle für alle Maße: Physik, Zeichnung und die gerenderten Bilder flipper-*.webp gehören zusammen.
const FLIPPER = (() => {
'use strict';
const HTML = `<section id="fp-halle"><img class="kopf" alt="">
<h2 id="fp-htitel">Flipper</h2><div id="fp-ergebnis" hidden><b id="fp-epunkte"></b><p id="fp-etext"></p></div>
<p id="fp-hinfo">Drei Kugeln, elf Ziele, acht Missionen und ein Finale. Links und rechts tippen bewegt die Flipper.</p>
<button class="gold" id="fp-los">Kugel einwerfen</button>
<h3>Rangliste</h3><ol id="fp-liste"></ol><p id="fp-netz" role="status"></p>
<h3>So gibt es viele Punkte</h3><ul id="fp-regeln"><li><b>Zielen:</b> Liegt die Kugel weit vorn an der Spitze des Flippers, fliegt sie quer über den Tisch. Weiter hinten fliegt sie steil nach oben.</li><li><b>Kneipentour:</b> Wirf die drei Krüge um und schieß in die Kneipe. Dann startet eine Mission auf Zeit. Leuchtende Pfeile zeigen, was zählt.</li><li><b>Sperrstunde:</b> Sechs Missionen geschafft? Dann startet in der Kneipe das Finale mit vier Kugeln.</li><li><b>Freibier:</b> Kronkorken füllen das Glas. Ist es voll, schieß ins Fass: drei Kugeln, doppelte Punkte und Jackpots auf Rampen, Rohrpost und Schleife.</li><li><b>Jukebox:</b> Das Loch links. Beim dritten Lied gibt es eine Zugabe mit zwei Kugeln.</li><li><b>Imbiss:</b> Das Loch rechts dreht das Glücksrad.</li><li><b>Hau den Lukas:</b> Je fester du den roten Puffer triffst, desto höher das Licht. Bei der Glocke gibt es 12.000.</li><li><b>Rohrpost:</b> Die Glasröhre bringt die Kugel nach oben zu den Sternen.</li><li><b>WIRT:</b> Alle vier Buchstaben unten geben 20 Sekunden Happy Hour mit mehr Punkten. Tippen verschiebt sie.</li><li><b>PROST:</b> Alle fünf Buchstaben geben 25.000 und beim ersten Mal eine Extrakugel.</li><li><b>Sterne oben:</b> Sie erhöhen den Faktor, bis zu 6x. Triffst du beim Abschuss den blinkenden, ist das ein Meisterschuss.</li><li><b>Extrakugeln:</b> Auch für 15 Rampen und für vier Glocken.</li><li><b>Türsteher:</b> Leuchtet der grüne Pfeil links, kommt die Kugel dort einmal zurück.</li></ul><h3>Die acht Missionen</h3><ol id="fp-tour"></ol></section>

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
  wand([[.23, 19.1], ...bogen, [9.77, 21]], .07, .4, 'rand');
  wand([[8.85, 4.45], [8.85, 21]], .09, .45, 'rand');
  for (const x of [2.8, 3.8, 4.8, 5.8]) wand([[x, 2.1], [x, 2.9]], .1, .5, 'pfosten');         // obere Gassen
  wand([[1.6, 8.7], [1.6, 4.75], [2.6, 5.2], [2.6, 8.6], [2.7, 8.9]], .07, .4, 'rampe');         // Seiten der linken Rampe
  wand([[5.88, 8.9], [5.95, 8.6], [5.95, 5.6], [7, 5.2], [7, 7.8]], .07, .4, 'rampe');          // Seiten der rechten Rampe
  wand([[8.85, 4.55], [7, 5.2]], .07, .4, 'fass'); wand([[7, 6.4], [8.85, 6.4]], .07, .4, 'fassvorn');
  wand([[3.45, 8.3], [3.45, 7.6], [5.95, 6.65]], .07, .4, 'tasche'); wand([[5.05, 8.3], [5.05, 7.1]], .07, .4, 'tasche');   // Kneipe hinter den Krügen, rechts daneben Hau den Lukas
  wand([[.23, 8.35], [.52, 8.8], [.52, 11.22], [.98, 11.72], [.23, 11.72]], .06, .5, 'bank');      // PRO, darunter das Dach der Jukebox
  wand([[8.85, 9.4], [8.4, 9.75], [8.4, 11.27], [7.98, 11.82], [8.85, 11.82]], .06, .5, 'bank');   // ST, darunter das Dach vom Imbiss
  const fuehr = [[1.2, 14.9], [1.2, 17.25], [2.62, 18.16]];
  wand(fuehr, .07, .35, 'draht'); wand(fuehr.map(sp), .07, .35, 'draht');
  wand([[.23, 19.1], [3.3, 20.7]], .05, .2, 'schuerze'); wand([[8.92, 19.1], [5.85, 20.7]], .05, .2, 'schuerze');
  const schleuder = [[2.05, 15.4], [2.05, 16.5], [3.02, 17.12]];
  return {
    H: 20.9, M, R: .24, rohre,
    kappen: [[3.42, 4.35], [5.1, 4.25], [4.22, 5.55]].map(([x, y]) => ({ x, y, r: .62 })),
    schleudern: [schleuder, schleuder.map(sp)],
    flipper: [{ x: 2.825, y: 18.4, s: 1, k: 1 }, { x: 2 * M - 2.825, y: 18.4, s: -1, k: 1 }, { x: 8.58, y: 8.45, s: -1, k: .62, ruhe: .95, hoch: -.25 }], fl: 1.46, fr0: .24, fr1: .14, ruhe: .5, hoch: -.55,
    ziele: [{ x: .52, y: 9.2, s: 1 }, { x: .52, y: 10.05, s: 1 }, { x: .52, y: 10.9, s: 1 }, { x: 8.4, y: 10.12, s: -1 }, { x: 8.4, y: 10.94, s: -1 }],
    fall: [3.72, 4.25, 4.78].map(x => ({ x, y: 8.3, w: .5 })), lukas: { x: 5.5, y: 8.3, w: .74 },
    gassen: [3.3, 4.3, 5.3].map(x => ({ x, y: 2.5 })), wirt: [.71, 1.65, 7.5, 8.44].map(x => ({ x, y: 16.1 })),
    dreher: { x: .92, y: 6.2, w: 1.2 }, loch: { x: 7.87, y: 6.95, r: .38 }, stamm: { x: 4.25, y: 7.66, r: .34 }, juke: { x: .64, y: 12.3, r: .38 }, imbiss: { x: 8.42, y: 12.4, r: .38 },
    rampen: [   // die dritte ist die Rohrpost: eine Glasröhre bis über die oberen Gassen
      { x: 2.1, y: 8.4, w: .95, p: [[2.1, 8.8, 0], [2.1, 7.5, .35], [2.1, 6, .85], [2.05, 4.9, 1.1], [1.7, 4.05, 1.2], [1.15, 3.8, 1.2], [.7, 4.3, 1.2], [.62, 5.5, 1.15], [.6, 9, 1], [.6, 12.8, .85], [.66, 14.3, .7], [1.05, 15.15, .55], [1.63, 15.6, .45]] },
      { x: 6.47, y: 8.4, w: .98, p: [[6.47, 8.8, 0], [6.47, 7.5, .35], [6.47, 6, .9], [6.5, 4.9, 1.3], [6.85, 4.05, 1.5], [7.65, 3.7, 1.55], [8.24, 4.1, 1.5], [8.46, 5.2, 1.45], [8.52, 8, 1.2], [8.54, 12.8, .85], [8.49, 14.3, .7], [2 * M - 1.05, 15.15, .55], [2 * M - 1.63, 15.6, .45]] },
      { x: 3.08, y: 8.1, w: .62, aus: [2.5, 3], p: [[3.08, 8.5, 0], [3.06, 7.4, .4], [2.88, 6.2, .9], [2.6, 5, 1.15], [2.4, 3.7, 1.25], [2.38, 2.6, 1.2], [2.62, 1.8, 1.1], [3.2, 1.4, .9], [3.9, 1.3, .6]] },
    ],
    tuersteher: { x: .72, y: 18.35 },
    einbahn: [[1.95, .98], [2.45, 1.7]], klappe: [[9.77, 3.55], [8.85, 4.4]], feder: { x: 9.31, y: 19 },
    lampen: {
      g0: [3.3, 2.55, .27], g1: [4.3, 2.55, .27], g2: [5.3, 2.55, .27],
      p0: [1.24, 9.2, .32], p1: [1.24, 10.05, .32], p2: [1.24, 10.9, .32], p3: [7.74, 10.12, .32], p4: [7.74, 10.94, .32],
      x2: [2.95, 14.5, .32], x3: [3.76, 14.78, .32], x4: [M, 14.88, .32], x5: [2 * M - 3.76, 14.78, .32], x6: [2 * M - 2.95, 14.5, .32],
      m0: [2.5, 10.1, .29], m1: [2.16, 10.98, .29], m2: [2.16, 11.94, .29], m3: [2.5, 12.82, .29], m4: [6.65, 10.1, .29], m5: [6.99, 10.98, .29], m6: [6.99, 11.94, .29], m7: [6.65, 12.82, .29],
      a0: [.95, 7.75, .36], a1: [2.05, 9.3, .34], a2: [4.25, 8.92, .3], a3: [6.5, 9.3, .34], a4: [7.5, 8.75, .34], a5: [1.4, 13, .3], a6: [7.66, 13.1, .3], a7: [3.07, 9, .3], a8: [5.45, 8.98, .3],
      j0: [1.38, 11.75, .15], j1: [1.62, 12.05, .15], j2: [1.76, 12.42, .15],
      w0: [.71, 16.15, .27], w1: [1.65, 16.15, .27], w2: [7.5, 16.15, .27], w3: [8.44, 16.15, .27],
      kick: [.71, 17.25, .27], nochmal: [M, 17.15, .55],
    },
    pfeile: { a0: 0, a1: -4, a2: 0, a3: 6, a4: 10, a5: -42, a6: 42, a7: -6, a8: 4 },
    glas: { my: 11.6 },
  };
})();
if (typeof module !== 'undefined') module.exports = TISCH;

// Kugel, Flipper, Punkte und Missionen. Kennt keinen Bildschirm: meldet alles über melde(name, daten).
// Ziele: Schleife, zwei Rampen, Rohrpost, Kneipe (stamm), Lukas, Fass, Jukebox, Imbiss, Krüge (fall), PROST (ziel), WIRT, Kronkorken (kappe)
const MISSIONEN = [
  { n: 'Kegelabend', t: 'Wirf die drei Krüge in der Mitte um', ziel: 6, zeit: 50, w: ['a2'], p: 4000 },
  { n: 'Karaoke', t: 'Triff abwechselnd beide Rampen', ziel: 3, zeit: 60, w: ['a1', 'a3'], p: 12000 },
  { n: 'Dart', t: 'Triff den blinkenden Buchstaben', ziel: 3, zeit: 50, w: [], p: 10000 },
  { n: 'Taxi rufen', t: 'Dreh das Tor in der linken Schleife', ziel: 20, zeit: 55, w: ['a0'], p: 800 },
  { n: 'Lokalrunde', t: 'Triff die Kronkorken', ziel: 20, zeit: 45, w: [], p: 1200 },
  { n: 'Fassanstich', t: 'Schieß zweimal ins Fass', ziel: 2, zeit: 60, w: ['a4'], p: 20000 },
  { n: 'Hau den Lukas', t: 'Bring zweimal die Glocke zum Läuten', ziel: 2, zeit: 60, w: ['a8'], p: 15000 },
  { n: 'Nachtschwärmer', t: 'Schieß zweimal in Jukebox oder Imbiss', ziel: 2, zeit: 60, w: ['a5', 'a6'], p: 15000 },
];
const REIHE = [6, 1, 7, 0, 3, 4, 2, 5], GENUG = 6;      // Reihenfolge der Missionen, so viele reichen für das Finale
class Flipper {
  constructor(T, melde) {
    this.T = T; this.melde = melde; this.G = 17; this.zeit = 0;
    this.seg = [];
    for (const r of T.rohre) for (let i = 1; i < r.p.length; i++) this.seg.push(this.linie(r.p[i - 1], r.p[i], r.r, r.e));
    T.schleudern.forEach((d, n) => {
      this.seg.push(this.linie(d[0], d[1], .1, .5), this.linie(d[1], d[2], .1, .5), { ...this.linie(d[0], d[2], .1, .6), schleuder: n });
    });
    T.ziele.forEach((z, n) => this.seg.push({ ...this.linie([z.x + z.s * .1, z.y - .32], [z.x + z.s * .1, z.y + .32], .05, .55), ziel: n }));
    T.fall.forEach((z, n) => this.seg.push({ ...this.linie([z.x - .24, z.y], [z.x + .24, z.y], .07, .35), fall: n }));
    { const l = T.lukas; this.seg.push({ ...this.linie([l.x - l.w / 2, l.y], [l.x + l.w / 2, l.y], .07, .4), lukas: true }); }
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
      fall: [0, 0, 0], stammAuf: false, mission: null, tour: MISSIONEN.map(() => 0), letzte: -1, wirt: [0, 0, 0, 0], happy: 0, juke: 0, konzert: false, glocken: 0, malZahl: 0, hoehe: 0, finale: false, tuer: true, tuerStoss: 0, rampen: 0, jackpots: 0, kombo: 0, komboT: 0, bonus: { rampen: 0, ziele: 0, kappen: 0 }, skill: 1, skillAn: false });
    this.legen();
  }
  legen() { this.schutzBereit = true; this.skill = Math.floor(Math.random() * 3); this.skillAn = true; this.kugeln.push({ x: this.T.feder.x, y: this.T.feder.y - .4, vx: 0, vy: 0, bahn: true, still: 0 }); this.melde('bereit'); }
  plus(n, x, y) { const p = n * this.mal * (1 + (this.mehrere ? 1 : 0) + (this.happy > 0 ? 1 : 0)); this.punkte += p; if (x !== undefined) this.melde('punkte', { p, x, y }); return p; }
  taste(i, an) { let neu = false; this.fl.forEach(f => { if ((f.s > 0) === (i === 0) && f.an !== an && !(an && this.aus)) { f.an = an; neu = true; } }); if (neu && an) { this.melde('flip', i); const d = a => i ? [a[a.length - 1], ...a.slice(0, -1)] : [...a.slice(1), a[0]]; this.gassen = d(this.gassen); this.wirt = d(this.wirt); } }
  get startklar() { return this.kugeln.some(b => b.bahn && b.y > this.T.feder.y - .7 && Math.abs(b.vy) < 1); }
  get mehrere() { return this.freibier || this.finale || this.konzert; }
  get reif() { return this.tour.filter(Boolean).length >= GENUG; }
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
    if (this.schutz > 0) this.schutz -= dt; if (this.komboT > 0 && (this.komboT -= dt) <= 0) this.kombo = 0; if (this.tuerStoss > 0) this.tuerStoss -= dt; if (this.happy > 0 && this.kugeln.some(b => !b.fest && !b.bahn) && (this.happy -= dt) <= 0) this.melde('happyEnde');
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
    if (r.v < 0 && r.s <= .4) { b.r = null; b.z = 0; b.x = this.T.rampen[r.i].x; b.y = this.T.rampen[r.i].y + .15; b.vx = Math.random() - .5; b.vy = 3; return; }
    if (!r.oben && r.s > 5) { r.oben = true; this.rampe(r.i, b); }
    const p = this.auf(r.i, r.s); b.x = p[0]; b.y = p[1]; b.z = p[2];
    if (r.s >= ende - .02) { const w = this.T.rampen[r.i].aus || [0, 4]; b.r = null; b.z = 0; b.vx = w[0]; b.vy = w[1]; this.melde('klack', .6); }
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
      else if (s.lukas && h > 3 && ny > 0) this.lukas(h, b);
      else if (h > 3) this.melde('klack', Math.min(1, h / 20));
    }
    if (b.bahn) { if (b.y < T.klappe[0][1] - .5) { b.bahn = false; this.melde('imspiel'); if (this.schutzBereit) { this.schutz = Math.max(this.schutz, 10); this.schutzBereit = false; } } }
    else { const s = this.klappe; let t = ((b.x - s.x) * s.dx + (b.y - s.y) * s.dy) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const nx = b.x - s.x - t * s.dx, ny = b.y - s.y - t * s.dy, d = Math.hypot(nx, ny); if (d < T.R + s.r && d) this.stoss(b, nx / d, ny / d, T.R + s.r - d, s.e); }
    // Einbahn-Bügel oben links: lässt nur nach rechts durch
    { const s = this.einbahn; let t = ((b.x - s.x) * s.dx + (b.y - s.y) * s.dy) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const nx = b.x - s.x - t * s.dx, ny = b.y - s.y - t * s.dy, d = Math.hypot(nx, ny); if (d < T.R + s.r && d) { if (b.vx > .5 && nx < 0) { if (!b.durch) this.schleife(b); b.durch = true; } if (!b.durch) { const h = this.stoss(b, nx / d, ny / d, T.R + s.r - d, s.e); if (h > 3) this.melde('klack', .6); } } else b.durch = false; }
    T.kappen.forEach((k, i) => { const nx = b.x - k.x, ny = b.y - k.y, d = Math.hypot(nx, ny), u = T.R + k.r - d; if (u > 0) { const h = this.stoss(b, nx / d, ny / d, u, .4); if (h > .3) { const w = b.vx * nx / d + b.vy * ny / d, z = Math.max(0, ((b.serie = this.zeit - (b.kt || 0) < 1.2 ? b.serie + 1 : 0) > 16 ? 3 + Math.random() * 3 : 11.5) - w); b.kt = this.zeit; if (b.serie > 16) b.vx -= 2; b.vx += nx / d * z; b.vy += ny / d * z; this.kappe(i, k); } } });
    for (const f of this.fl) {
      const c = Math.cos(f.a) * f.s, s = Math.sin(f.a), rx = b.x - f.x, ry = b.y - f.y; let t = (rx * c + ry * s) / f.l; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const nx = rx - t * f.l * c, ny = ry - t * f.l * s, d = Math.hypot(nx, ny), u = T.R + (T.fr0 + (T.fr1 - T.fr0) * t) * f.k - d;
      if (u > 0 && d) { const w = f.w * f.s; this.stoss(b, nx / d, ny / d, u, .5, -w * t * f.l * s, w * t * f.l * c); if (f.w && f.k === 1) { if (!b.hilfe) b.wo = t; b.hilfe = .005; b.von = f.s; } }
    }
    if (b.bahn && b.y > T.feder.y - .3 - T.R && b.vy >= 0) { b.y = T.feder.y - .3 - T.R; b.vy = b.vy > 3 ? -b.vy * .25 : 0; b.vx = 0; if (this.spann) b.y += this.spann * .75; }
    T.gassen.forEach((g, i) => { if (Math.abs(b.x - g.x) < .42 && (oy < g.y) !== (b.y < g.y) && !b.bahn) this.gasse(i, g); });
    T.wirt.forEach((g, i) => { if (Math.abs(b.x - g.x) < .45 && oy < g.y && b.y >= g.y) this.wirtin(i, g); });
    T.rampen.forEach((r, i) => { if (b.vy < -3 && oy >= r.y && b.y < r.y && Math.abs(b.x - r.x) < r.w / 2) { b.r = { i, s: .35, v: v * .97, oben: false }; b.vx = b.vy = 0; this.melde('auframpe', i); } });
    if (b.r) return;
    const d = T.dreher; if (Math.abs(b.x - d.x) < d.w / 2 && (oy < d.y) !== (b.y < d.y)) { this.drehW = b.vy * 2.2; this.melde('drehstart'); }
    const drin = l => { const a = Math.hypot(b.x - l.x, b.y - l.y); return a < l.r * .8 && (v < 16 || a < .17); };
    if (!b.frei) { if (drin(T.loch)) this.fass(b); else if (drin(T.stamm)) this.stamm(b); else if (Math.hypot(b.x - T.juke.x, b.y - T.juke.y) < .3) this.jukebox(b); else if (Math.hypot(b.x - T.imbiss.x, b.y - T.imbiss.y) < .3) this.imbiss(b); } else if (Math.hypot(b.x - b.frei.x, b.y - b.frei.y) > .9) b.frei = null;
    // Türsteher: wirft im linken Aus eine Kugel zurück
    if (this.tuer && b.x < 1.12 && b.y > T.tuersteher.y - .3 && b.y < T.tuersteher.y + .65 && b.vy > 0) { this.tuer = false; this.tuerStoss = .3; b.x = .7; b.vx = 0; b.vy = -25; this.plus(1000, 1.2, 17.4); this.melde('tuersteher'); }
    if (b.y > T.H - .15 && !b.bahn) b.weg = true;
    // hängt die Kugel irgendwo fest, rüttelt der Tisch
    if (!b.bahn && Math.abs(b.x - ox) + Math.abs(b.y - oy) < .0006) { b.still += dt; if (b.still > (b.y > 16.4 ? 6 : 1.2) && !this.fl.some(f => f.an)) { b.still = 0; b.vx += (Math.random() - .5) * 10; b.vy -= 4 + Math.random() * 4; this.melde('ruettel'); } } else if (b.still) b.still = Math.max(0, b.still - dt * 3);
    if (!(b.x > -.5 && b.x < 10.5 && b.y > -.5)) { b.x = 7; b.y = 3; b.vx = b.vy = 0; }   // Sicherheitsnetz
  }
  // Auf dem Handy ist jeder Schuss nur ein paar Millimeter breit: knapp daneben wird auf Rampe, Schleife oder Fass gelenkt
  zielhilfe(b, v) {
    const T = this.T; if (v < 13 || b.vy > -6) return; let best = null;
    // Wo die Kugel auf dem Flipper liegt, bestimmt die Richtung: am Gelenk zur eigenen Seite, an der Spitze quer über den Tisch
    { const a = b.von * (-.3 + 1.15 * Math.max(0, Math.min(1, (b.wo - .2) / .74)) + (Math.random() - .5) * .03); b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v; }
    for (const [x, y, s, k] of [[2.1, 8.6, -1, .1], [1.08, 8.5, -1, .085], [3.08, 8.4, -1, .07], [T.juke.x, T.juke.y, -1, .1], [6.47, 8.6, 1, .12], [7.85, 7.1, 1, .1], [5.48, 8.4, 1, .07], [T.imbiss.x, T.imbiss.y, 1, .1]]) {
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
    if (this.gassen.every(Boolean)) { this.gassen = [0, 0, 0]; if (this.mal < 6) { if (++this.malZahl < this.mal) { this.plus(3000); this.melde('malFast', { mal: this.mal + 1, noch: this.mal - this.malZahl }); return; } this.malZahl = 0; this.mal++; this.melde('mal', this.mal); } else { this.plus(20000); this.melde('mal', 6); } }
  }
  schuss(art, b, n) { // Rampen und Schleife dicht hintereinander geben eine Kombo, bei mehreren Kugeln Jackpots
    this.kombo++; this.komboT = 5; let p = n;
    if (this.kombo > 1) { const q = this.plus(3000 * (this.kombo - 1)); this.melde('kombo', { n: this.kombo, p: q }); }
    if (this.mehrere) { this.jackpots++; const q = this.plus(this.finale ? 20000 : 15000, b.x + 1, b.y); this.melde('jackpot', { p: q, super: this.freibier && this.jackpots % 3 === 0 }); if (this.freibier && this.jackpots % 3 === 0) this.superAn = true; p = 0; }
    if (p) this.plus(p, b.x + .8, b.y);
  }
  rampe(i, b) {
    this.rampen++; this.bonus.rampen++; this.melde('rampe', i); this.schuss('rampe', b, i === 2 ? 3500 : 2500);
    if (this.mission?.i === 1 && i < 2 && this.mission.seite !== i) { this.mission.seite = i; this.fuer(1, b); }
    if (this.rampen === 15) this.mehr('15 Rampen');
  }
  schleife(b) { this.melde('schleife'); this.schuss('schleife', b, 1500); }
  ziel(i, b) {
    if (this.zielT > this.zeit) return; this.zielT = this.zeit + .08; const alt = this.prost[i]; this.prost[i] = 1; this.bonus.ziele++; this.plus(alt ? 250 : 1500, b.x, b.y); this.melde('ziel', { i, neu: !alt });
    if (this.mission?.i === 2 && this.mission.dart === i) { this.mission.dart = (i + 1 + Math.floor(Math.random() * 4)) % 5; this.fuer(2, b); }
    if (this.prost.every(Boolean)) { this.prost = [0, 0, 0, 0, 0]; this.prostZahl++; this.tuer = true; const p = this.plus(25000 * this.prostZahl); const ex = this.prostZahl === 1; if (ex) this.extra++; this.melde('prost', { p, extra: ex }); }
  }
  mehr(t) { this.extra++; this.melde('extra', t); }
  // Hau den Lukas: Je fester der Schuss, desto höher steigt das Licht. Ganz oben läutet die Glocke.
  lukas(h, b) {
    if (this.lukasT > this.zeit) return; this.lukasT = this.zeit + .4; const k = this.hoehe = Math.max(.1, Math.min(1, (h - 6) / 21)), voll = k >= .999; this.bonus.ziele++;
    const p = this.plus(voll ? 12000 : Math.round(k * 10) * 500, b.x, b.y - .3); this.melde('lukas', { k, voll, p }); if (!voll) return;
    this.glocken++; this.fuer(6, b); if (this.glocken === 4) this.mehr('4 Glocken');
  }
  wirtin(i, g) {
    this.plus(this.wirt[i] ? 200 : 1000, g.x, g.y - .4); this.melde('wirt', { i, neu: !this.wirt[i] }); this.wirt[i] = 1;
    if (this.wirt.every(Boolean)) { this.wirt = [0, 0, 0, 0]; this.happy = 20; this.melde('happy'); }
  }
  // Jukebox: drei Lieder, dann gibt es eine Zugabe mit zwei Kugeln
  jukebox(b) {
    const l = this.T.juke; this.halten(b, l, 'juke'); this.fuer(7, l);
    if (this.mehrere) { const p = this.plus(8000, l.x + 1, l.y); this.melde('juke', { n: 0, p }); this.dazu(b, l, 0, .8); return; }
    this.juke++; const p = this.plus(5000 * this.juke, l.x + 1, l.y);
    if (this.juke < 3) { this.melde('juke', { n: this.juke, p }); this.dazu(b, l, 0, 1.3); return; }
    this.juke = 0; this.konzert = true; this.jackpots = 0; this.schutz = Math.max(this.schutz, 10); this.melde('konzert', { p }); this.dazu(b, l, 1, 2);
  }
  imbiss(b) {
    const l = this.T.imbiss; this.halten(b, l, 'imbiss'); this.fuer(7, l); this.plus(3000, l.x - 1, l.y);
    if (this.mehrere) { this.melde('fass', {}); this.dazu(b, l, 0, .8); return; }
    this.melde('imbiss'); this.gluecksrad(l); this.dazu(b, l, 0, 2.3);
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
    if (this.mehrere) this.plus(5000, l.x, l.y);
    else if (this.mission) { this.gluecksrad(l); t = 2.2; }
    else if (this.reif) { this.finaleStart(b); return; }
    else { this.missionStart(); t = 2.4; }
    this.spaeter(t, () => { this.fall = [1, 1, 1]; this.auswurf(b, l, (Math.random() - .5) * 3, 8); this.spaeter(.6, () => this.aufstellen(), { still: true }); });
  }
  missionStart() {
    let k = this.letzte; do k = (k + 1) % REIHE.length; while (this.tour[REIHE[k]]); this.letzte = k; const i = REIHE[k]; const m = MISSIONEN[i];
    this.mission = { i, n: m.n, t: m.t, ziel: m.ziel, stand: 0, rest: m.zeit, zeit: m.zeit, w: m.w, seite: -1, dart: Math.floor(Math.random() * 5) }; this.melde('mission', this.mission);
  }
  // zählt einen Treffer für Mission i
  fuer(i, o) {
    const m = this.mission; if (!m || m.i !== i) return; m.stand++; this.plus(MISSIONEN[i].p, o.x, o.y);
    if (m.stand < m.ziel) { this.melde('missionTreffer', m); return; }
    this.mission = null; this.tour[i] = 1; const n = this.tour.filter(Boolean).length, p = this.plus(30000 + 10000 * n); this.melde('missionGeschafft', { ...m, p, kneipen: n }); if (n === GENUG) this.melde('tourFertig');
  }
  gluecksrad(o) {
    const w = [['10.000 Punkte', () => this.plus(10000)], ['30.000 Punkte', () => this.plus(30000)], ['Glas halb voller', () => { if (!this.voll) { this.glas = Math.min(1, this.glas + .5); if (this.glas > .999) { this.voll = true; this.melde('glasvoll'); } } }], ['20 Sekunden Rettung', () => { this.schutz = 22; }], ['Türsteher ist da', () => { this.tuer = true; }], ['Alle Punkte einen Schritt höher', () => { this.mal = Math.min(6, this.mal + 1); }], ['15 Sekunden extra', () => { if (this.mission) this.mission.rest += 15; else this.happy = Math.max(this.happy, 0) + 15; }]];
    const k = Math.floor(Math.random() * w.length); this.melde('rad', { alle: w.map(x => x[0]), k }); this.spaeter(1.7, () => { w[k][1](); this.melde('radfertig', w[k][0]); });
  }
  dazu(b, l, zahl, t) { // Kugel b wieder auswerfen, dann noch zahl weitere aus demselben Loch
    const raus = (k, n) => { const T = this.T, z = Math.random(); this.auswurf(k, l, ...(l === T.loch ? [-3 - z * 3, 7 + z * 2] : l === T.juke ? [5 + z * 2.5, -3 + z * 2] : l === T.imbiss ? [-5 - z * 2.5, -3 + z * 2] : [(z - .5) * 4, 7 + z * 2]), n); };
    this.spaeter(t, () => raus(b, 0)); for (let n = 1; n <= zahl; n++) this.spaeter(t + n * .8, () => { const k = { x: 0, y: 0, vx: 0, vy: 0, bahn: false, still: 0 }; this.kugeln.push(k); raus(k, n); });
  }
  fass(b) {
    const l = this.T.loch; this.halten(b, l, 'fass');
    if (this.superAn && this.freibier) { this.superAn = false; const p = this.plus(75000); this.melde('superjackpot', { p }); this.dazu(b, l, 0, 1.4); return; }
    const war = this.mission?.i === 5; this.fuer(5, l);
    if (this.voll && !this.finale) { this.voll = false; this.freibier = true; this.jackpots = 0; this.superAn = false; const p = this.plus(20000); this.melde('freibier', { p }); this.schutz = Math.max(this.schutz, 12); this.dazu(b, l, 2, 2); return; }
    const p = this.plus(5000, l.x - .4, l.y); if (!war) this.melde('fass', { p }); this.spaeter(.9, () => this.auswurf(b, l, .5 + Math.random(), 3));   // rollt auf den oberen Flipper
  }
  finaleStart(b) { this.finale = true; this.finaleT = 60; this.fall = [1, 1, 1]; this.schutz = 62; const p = this.plus(50000); this.melde('finale', { p }); this.dazu(b, this.T.stamm, 3, 2.6); }
  finaleEnde() { this.finale = false; this.tour = MISSIONEN.map(() => 0); const p = this.plus(100000); this.melde('finaleEnde', { p }); this.aufstellen(); }
  // ---- Kugel verloren ----
  weg() {
    const n = this.kugeln.filter(b => b.weg).length; this.kugeln = this.kugeln.filter(b => !b.weg);
    if (this.schutz > 0) { for (let i = 0; i < n; i++) this.spaeter(.5 + i * .7, () => { const s = this.skillAn; this.legen(); this.skillAn = s; this.schutzBereit = false; const b = this.kugeln[this.kugeln.length - 1]; b.y = this.T.feder.y - .3; b.vy = -30 - Math.random(); this.melde('abschuss', .8); }, { schutz: true }); this.melde('gerettet'); return; }
    const kommt = this.warte.some(w => !w.still); this.melde('verloren', this.kugeln.length);
    if (this.freibier && this.kugeln.length <= 1 && !kommt) { this.freibier = this.superAn = false; this.glas = 0; this.melde('freibierEnde'); }
    if (this.konzert && this.kugeln.length <= 1 && !kommt) { this.konzert = false; this.melde('konzertEnde'); }
    if (this.kugeln.length || kommt) return;
    if (this.finale) this.finaleEnde(); this.freibier = this.superAn = this.konzert = false; this.happy = 0; if (this.mission) { const m = this.mission; this.mission = null; this.melde('missionAus', m); }
    const b = this.bonus, p = (b.rampen * 1000 + b.ziele * 300 + b.kappen * 50) * this.mal; this.punkte += p; this.melde('bonus', { ...b, mal: this.mal, p }); this.bonus = { rampen: 0, ziele: 0, kappen: 0 };
    this.mal = 1; this.malZahl = 0; this.gassen = [0, 0, 0]; this.kombo = 0; if (!this.voll) this.glas = Math.min(this.glas, .96);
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
  const laden = () => Promise.all([hol($('platte'), 'flipper-tisch.webp?v=69'), ...['lampen', 'schaum', 'bier', 'kugel', 'dreher', 'feder', 'oben', 'krug', 'klein', ...[0, 1, 2].flatMap(i => [`kappe${i}0`, `kappe${i}1`]), 'hebel'].map(n => hol(B[n] ||= new Image(), `flipper-${n}.webp?v=69`)),
    ...['20px Siegerschrift', '900 20px Anzeige'].map(f => document.fonts.load(f).catch(() => {}))]);
  const c = $('bild'), g = c.getContext('2d'), KY = Math.cos(Math.PI / 9), KZ = Math.sin(Math.PI / 9), BR = 10.7, HO = 20.5;
  let S = 1; const X = x => (x + .35) * S, Y = (y, z = 0) => (y * KY - z * KZ + .6) * S;
  const masse = () => {
    if ($('spiel').hidden) return; const h = $('spiel').clientHeight - $('spiel').firstElementChild.offsetHeight, w = $('spiel').clientWidth, s = Math.min(w / BR, h / HO);
    $('tisch').style.cssText = `width:${s * BR}px;height:${s * HO}px`; const d = Math.min(devicePixelRatio || 1, 2.5); c.width = Math.round(s * BR * d); c.height = Math.round(s * HO * d); S = c.width / BR;
  };
  addEventListener('resize', masse);
  // Ausschnitt b (in Tischbreiten) mittig auf (x, y, z)
  const mal = (b, x, y, z, w, h, k = 1) => g.drawImage(b, X(x) - w * S * k / 2, Y(y, z) - h * S * k / 2, w * S * k, h * S * k);

  let F = null, laeuft = false, laedt = false, gezeigt = 0, licht, funken, texte, meldung, meldT, ende = 0, wackel = 0, glasZeig = 0, tippZahl = 0, getippt = false, rad = null, lukasZeig = 0, lukasZiel = 0, lukasT = 9, blitz = 0, blitzF = '#fff';
  const hell = (f, t = .5) => { blitz = t; blitzF = f; };
  const ruf = (t, u = '', kurz) => { const r = $('ruf'); r.className = ''; r.innerHTML = t + (u ? `<small>${u}</small>` : ''); void r.offsetWidth; r.className = (kurz ? 'an kurz' : 'an') + (t.length > 11 ? ' lang' : ''); };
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
    else if (n === 'prost') { TON.play('flipprost'); licht.prost = 1.8; wackel = .3; hell('#ff2f4f'); ruf('Prost!', '+' + zahl(d.p) + (d.extra ? '<br>Extrakugel' : '')); funk(T.M, 11.6, 40, '#ffd45e'); }
    else if (n === 'glasvoll') { TON.play('flipmal'); ruf('Glas voll!', 'Schieß ins Fass', 1); }
    else if (n === 'fass') { TON.play('flipfass'); sag(F.voll ? '' : 'Rechts halten: der kleine Flipper fängt die Kugel', 2.4); }
    else if (n === 'freibier') { TON.play('flipfreibier'); wackel = .5; hell('#ffb52e', .8); ruf('Freibier!', 'Rampen und Schleife<br>sind Jackpots'); funk(T.loch.x, T.loch.y, 50, '#fff6e0'); }
    else if (n === 'freibierEnde') sag('Freibier ist vorbei', 2.5);
    else if (n === 'jackpot') { TON.play('flipjackpot'); wackel = .25; hell('#ff8a1e', .3); ruf('Jackpot!', '+' + zahl(d.p) + (d.super ? '<br>Fass gibt Superjackpot' : ''), 1); }
    else if (n === 'superjackpot') { TON.play('flipfreibier'); wackel = .6; ruf('Super-<br>jackpot!', '+' + zahl(d.p)); funk(T.loch.x, T.loch.y, 60, '#ffd45e'); }
    else if (n === 'auframpe') TON.play('fliprampe');
    else if (n === 'rampe') { TON.play('flipgasse'); if (!F.mission && !F.mehrere && F.rampen < 15) sag(d === 2 ? 'Rohrpost! Ab nach oben' : `Noch ${15 - F.rampen} ${F.rampen === 14 ? 'Rampe' : 'Rampen'} bis Extrakugel`); }
    else if (n === 'kombo') { TON.play('flipmal'); if (!F.mehrere) sag(`${d.n}er-Kombo: +${zahl(d.p)}`, 2.2); }
    else if (n === 'extra') { TON.play('flipprost'); ruf('Extrakugel!', d); }
    else if (n === 'krug') { TON.play('flipkrug'); funk(T.fall[d].x, T.fall[d].y, 8, '#ffd45e'); }
    else if (n === 'stammAuf') { TON.play('flipmal'); if (F.reif) ruf('Letzte Runde', 'Schieß ins Tor in der Mitte'); else ruf(F.mission ? 'Glücksrad!' : 'Tor offen!', 'Schieß in die Mitte', 1); }
    else if (n === 'mission') { TON.play('flipmission'); ruf(d.n, d.t); }
    else if (n === 'missionTreffer') { TON.play('flipziel'); sag(`${d.n}: noch ${d.ziel - d.stand}`, 1.6); }
    else if (n === 'missionGeschafft') { TON.play('flipprost'); wackel = .3; hell('#c77dff'); ruf('Geschafft!', `${d.n}: +${zahl(d.p)}<br>${Math.min(6, d.kneipen)} von 6 bis zum Finale`, 1); funk(T.M, 11.6, 40, '#c79bff'); }
    else if (n === 'missionAus') { TON.play('flipweg'); sag(`${d.n}: Zeit vorbei`, 2.4); }
    else if (n === 'tourFertig') sag('Sechs Missionen! Tor in der Mitte öffnen', 5);
    else if (n === 'lukas') { lukasZeig = 1; lukasZiel = d.k; lukasT = 0; TON.play(d.voll ? 'flipjackpot' : 'flipkrug'); if (d.voll) { licht.glocke = .7; hell('#ffd45e', .3); ruf('Kling!', 'Hau den Lukas<br>+' + zahl(d.p), 1); funk(5.5, 6.6, 22, '#ffd45e'); } else sag(`Hau den Lukas: ${Math.round(d.k * 100)} von 100`, 2); }
    else if (n === 'wirt') TON.play('flipgasse');
    else if (n === 'happy') { TON.play('flipprost'); hell('#ffd21a'); ruf('Happy Hour!', '20 Sekunden<br>mehr Punkte'); }
    else if (n === 'happyEnde') sag('Happy Hour ist vorbei', 2);
    else if (n === 'malFast') { TON.play('flipgasse'); sag(`Noch ${d.noch}-mal alle Sterne bis ${d.mal}x`, 2.4); }
    else if (n === 'juke') { TON.play('flipmission'); licht.juke = 1; if (d.n) ruf('Jukebox', `Lied ${d.n} von 3<br>+${zahl(d.p)}`, 1); else sag('Jukebox: +' + zahl(d.p)); }
    else if (n === 'konzert') { TON.play('flipfreibier'); wackel = .5; hell('#ff4fb8', .8); ruf('Zugabe!', 'Zwei Kugeln<br>doppelte Punkte'); }
    else if (n === 'konzertEnde') sag('Zugabe ist vorbei', 2.2);
    else if (n === 'imbiss') { licht.imbiss = 1; }
    else if (n === 'rad') { rad = { ...d, t: 0 }; TON.play('flipmission'); }
    else if (n === 'radfertig') { TON.play('flipmal'); sag('Glücksrad: ' + d, 2.6); }
    else if (n === 'finale') { TON.play('flipfreibier'); wackel = .6; hell('#c77dff', 1); ruf('Sperrstunde!', '4 Kugeln, 60 Sekunden<br>Alles ist Jackpot'); }
    else if (n === 'finaleEnde') { TON.play('flipprost'); ruf('Feierabend!', '+' + zahl(d.p)); }
    else if (n === 'tuersteher') { TON.play('flipschuss'); ruf('Drin bleiben!', 'Der Türsteher wirft zurück', 1); funk(.75, 18, 12, '#8dffc4'); }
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
  const lampe = (k, kraft = 1) => {   // Ausschnitt aus dem Bild mit eingeschalteten Lampen
    const [x, y, r] = T.lampen[k], w = k === 'nochmal' ? 1.2 : k[0] === 'a' ? .42 : r + .06, h = k === 'nochmal' ? .6 : k[0] === 'a' ? .46 : r + .06, q = B.lampen.width / BR;
    g.save(); if (k[0] !== 'a' && k !== 'nochmal') { g.beginPath(); g.arc(X(x), Y(y), w * S, 0, 7); g.clip(); }
    g.globalAlpha = kraft; g.drawImage(B.lampen, (x + .35 - w) * q, (y * KY + .6 - h) * q, 2 * w * q, 2 * h * q, X(x) - w * S, Y(y) - h * S, 2 * w * S, 2 * h * S); g.restore(); schein(LICHT[k] || LICHT[k === 'nochmal' ? 'n' : k[0]], x, y, k === 'nochmal' ? 1.5 : r * 2.6, .5 * kraft);
  };
  // weiches Leuchten in einer Farbe, wird zum Bild addiert
  const SCHEIN = {}, schein = (f, x, y, r, a, z = 0) => {
    const b = SCHEIN[f] ||= (() => { const b = document.createElement('canvas'); b.width = b.height = 64; const q = b.getContext('2d'), v = q.createRadialGradient(32, 32, 0, 32, 32, 32); v.addColorStop(0, f + '70'); v.addColorStop(.4, f + '60'); v.addColorStop(1, f + '00'); q.fillStyle = v; q.fillRect(0, 0, 64, 64); return b; })();
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.max(0, Math.min(1, a)); g.drawImage(b, X(x) - r * S, Y(y, z) - r * S, 2 * r * S, 2 * r * S); g.restore();
  };
  const LICHT = { g: '#2fd4ff', p: '#ff2f4f', x: '#ffc21a', n: '#2dffa0', m: '#c77dff', k: '#2dffa0', j: '#ff4fb8', w: '#ffd21a', a0: '#ff8a1e', a1: '#3b8dff', a2: '#ffd21a', a3: '#ff6a1e', a4: '#ffb01e', a5: '#ff4fb8', a6: '#38f08a', a7: '#28e0ff', a8: '#ff3b4e' };
  const FAECHER = ['a5', 'a0', 'a1', 'a7', 'a2', 'a8', 'a3', 'a4', 'a6'];   // alle Ziele von links nach rechts
  // Glühbirnen auf dem Rahmen
  const BIRNEN = [...Array(13)].map((_, i) => { const w = Math.PI * (1.08 + i * .07); return [5 + 5.12 * Math.cos(w), 4.7 + 5.12 * Math.sin(w)]; }); for (let i = 0; i < 12; i++) { BIRNEN.unshift([-.2, 5.6 + i * 1.35]); BIRNEN.push([10.2, 5.6 + i * 1.35]); }
  // Welche Pfeile gerade zählen
  const pfeile = () => {
    const jp = ['a0', 'a1', 'a7', 'a3']; if (F.finale || F.konzert && !F.freibier) return jp; if (F.freibier) return F.superAn ? ['a4', ...jp] : jp;
    const o = []; if (F.mission) o.push(...F.mission.w.filter(a => F.mission.i !== 1 || F.mission.seite < 0 || (a === 'a1' ? 0 : 1) !== F.mission.seite)); if (F.voll) o.push('a4'); if (F.stammAuf) o.push('a2'); return o;
  };
  const teil = b => {   // alles, was höher ist als die Kugel; b = Kugel, dann nur, was sie verdeckt
    T.kappen.forEach((k, i) => { if (!b || (b.y < k.y && Math.hypot(b.x - k.x, b.y - k.y) < 1.8)) mal(B[`kappe${i}${licht['k' + i] > 0 || (F.freibier && Math.floor(F.zeit * 6) % 3 === i) ? 1 : 0}`], k.x, k.y, .35, 2, 2, licht['k' + i] > 0 ? 1.07 : 1); });
    T.fall.forEach((k, i) => { if (!F.fall[i] && (!b || (b.y < k.y && b.y > 7 && Math.abs(b.x - k.x) < .6))) mal(B.krug, k.x, k.y, .25, .8, .8); });
  };
  const malen = dt => {
    g.clearRect(0, 0, c.width, c.height); const t = F.zeit, bl = Math.floor(t * 5) % 2, q = B.lampen.width / BR;
    // Bierglas füllt sich, der Schaum schwimmt oben
    glasZeig += (F.glas - glasZeig) * Math.min(1, dt * (F.freibier ? 1 : 5)); if (F.freibier) F.glas = Math.max(0, F.glas - dt / 12);
    if (glasZeig > .015) {
      const f = glasZeig, x = X(T.M - 1.044), y = Y(T.glas.my - 1.55), w = 2.236 * S, h = 2.982 * KY * S, o = .86 - .6 * f; g.drawImage(B.bier, 0, o * B.bier.height, B.bier.width, (1 - o) * B.bier.height, x, y + o * h, w, (1 - o) * h);
      g.save(); g.beginPath(); g.rect(x, y - h * .1, w, h * .97); g.clip(); g.globalAlpha = Math.min(1, f * 7); g.drawImage(B.schaum, x, y + .6 * (1 - f) * h, w, h); g.restore();
      if (F.voll || F.freibier) schein('#ffb52e', T.M, T.glas.my, 3.4, .22 + .12 * Math.sin(t * 6));
    }
    const lauf = n => F.mehrere && Math.floor(t * 8) % n, m = F.mission;
    F.gassen.forEach((a, i) => { if (F.skillAn && F.kugeln.some(b => b.bahn || b.y < 3) ? i === F.skill && bl : a || (licht.mal > 0 && bl)) lampe('g' + i); });
    F.prost.forEach((a, i) => { if (m?.i === 2 ? m.dart === i ? bl : a : a || (licht.prost > 0 && bl) || lauf(5) === i) lampe('p' + i); });
    for (let i = 2; i <= 6; i++) if (F.mal >= i || lauf(5) === i - 2) lampe('x' + i);
    for (let i = 0; i < 8; i++) if (F.tour[i] || (m?.i === i && bl) || lauf(8) === i) lampe('m' + i);
    F.wirt.forEach((a, i) => { if (a || (F.happy > 0 && Math.floor(t * 9) % 4 === i)) lampe('w' + i); }); for (let i = 0; i < 3; i++) if (F.juke > i || (F.konzert && Math.floor(t * 8) % 3 === i)) lampe('j' + i);
    const zaehlt = pfeile(); if (bl) zaehlt.forEach(k => lampe(k)); { const i = Math.floor(t * 7) % 24, k = FAECHER[i < 9 ? i : -1]; if (k && !zaehlt.includes(k)) lampe(k, .7); }
    BIRNEN.forEach(([x, y], i) => { if ((i + Math.floor(t * (F.mehrere || F.happy > 0 ? 12 : 5))) % 4 === 0) schein('#ffb04a', x, y, .5, .8, .6); }); if (F.tuer) lampe('kick');
    if (F.schutz > 0 && (F.schutz > 3 || Math.floor(t * 8) % 2) || F.schutzBereit) lampe('nochmal');
    T.schleudern.forEach((d, i) => { if (licht['s' + i] > 0) { g.fillStyle = '#fff2c4c0'; g.beginPath(); d.forEach(([x, y], j) => g[j ? 'lineTo' : 'moveTo'](X(x), Y(y, .5))); g.fill(); } });
    // Abschussfeder
    g.save(); g.beginPath(); g.rect(0, 0, c.width, Y(20.68, .3)); g.clip(); mal(B.feder, T.feder.x, T.feder.y - .3 + F.spann * .75 + .8, .27, .7, 2); g.restore();
    for (const b of F.kugeln) { if (b.fest || b.r) continue; g.fillStyle = '#05010a70'; g.beginPath(); g.ellipse(X(b.x + .1), Y(b.y + .12), .29 * S, .25 * S, 0, 0, 7); g.fill(); }
    g.save(); g.beginPath(); g.rect(0, 0, c.width, Y(19.12)); g.clip(); mal(B.feder, T.tuersteher.x, T.tuersteher.y + .95 - Math.max(0, F.tuerStoss) * 3, .27, .7, 2); g.restore();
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
    // Rampen, Rohrpost, Dächer und Turm liegen über dem Tisch, Kugeln auf der Rampe darüber
    { const e = B.oben.width / BR; g.drawImage(B.oben, 0, .8 * e, 9.5 * e, 14.6 * e, 0, .8 * S, 9.5 * S, 14.6 * S); }
    for (const b of F.kugeln) if (b.r) kugel(b);
    // Hau den Lukas: das Licht steigt den Turm hoch
    lukasZeig = Math.max(0, lukasZeig - dt * .55); { const n = Math.min(lukasZeig * 2, lukasZiel * Math.min(1, lukasT * 3.5)); lukasT += dt; for (let i = 0; i < 10; i++) if (n > i / 10 + .001) schein(i < 5 ? '#ffd21a' : i < 8 ? '#ff8a1e' : '#ff3b4e', 5.5, 7.9, .24, 1, .72 + i * .235); if (licht.glocke > 0) schein('#ffd45e', 5.5, 7.8, 1.1, licht.glocke * 1.5, 3.3); }
    for (const k of ['juke', 'imbiss']) if (licht[k] > 0 || F.kugeln.some(b => b.fest === k)) schein(k === 'juke' ? '#ff4fb8' : '#38f08a', T[k].x, T[k].y, 1.5, .55 + .35 * Math.sin(t * 14));
    if (blitz > 0) { blitz -= dt; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = ruhig ? 0 : Math.max(0, blitz) * .55 * (Math.floor(blitz * 14) % 2 ? .4 : 1); g.fillStyle = blitzF; g.fillRect(0, 0, c.width, c.height); g.restore(); }
    funken = funken.filter(f => (f.t -= dt) > 0); for (const f of funken) { f.vy += 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; g.globalAlpha = Math.min(1, f.t * 4); g.fillStyle = f.farbe; g.beginPath(); g.arc(X(f.x), Y(f.y, .6), f.r * S, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.lineJoin = 'round'; texte = texte.filter(x => (x.t -= dt) > 0).slice(-9);
    for (const x of texte) { g.globalAlpha = Math.min(1, x.t * 3); g.font = `${(x.p >= 5000 ? .7 : x.p >= 1000 ? .52 : .4) * S}px Siegerschrift`; g.lineWidth = .13 * S; g.strokeStyle = '#3a0618'; g.fillStyle = x.p >= 1000 ? '#ffd45e' : '#fff3d9'; const px = Math.max(1.2 * S, Math.min(c.width - 1.4 * S, X(x.x))), py = Y(x.y, .8) - (.8 - x.t) * S; g.strokeText(zahl(x.p), px, py); g.fillText(zahl(x.p), px, py); }
    g.globalAlpha = 1;
    if (F.zieht) { const h = 3.4 * S, x = X(8.55), y = Y(18); g.fillStyle = '#0b0418d9'; g.beginPath(); g.roundRect(x - .2 * S, y - h, .4 * S, h, .2 * S); g.fill(); const v = g.createLinearGradient(0, y, 0, y - h); v.addColorStop(0, '#ffd45e'); v.addColorStop(1, '#ff2d3f'); g.fillStyle = v; g.beginPath(); g.roundRect(x - .13 * S, y - (h - .1 * S) * Math.max(.09, F.spann), .26 * S, (h - .1 * S) * Math.max(.09, F.spann) - .07 * S, .13 * S); g.fill(); }
  };
  // Glücksrad: dreht sich 1,6 Sekunden und hält beim Gewinn oben an
  const RADTEXT = ['10.000', '30.000', 'Glas', 'Rettung', 'Türsteher', 'Faktor', '+15 Sek.'], RADFARBE = ['#c81524', '#1259b3', '#e39a12', '#157a45', '#7a2fb5', '#d9541e', '#0f8a9c'];
  const radMalen = dt => {
    if (!rad) return; rad.t += dt; if (rad.t > 2.3) { rad = null; return; } const n = 7, w = 2 * Math.PI / n, u = Math.min(1, rad.t / 1.6), e = 1 - (1 - u) ** 3, a0 = -Math.PI / 2 - (rad.k + .5) * w + (e - 1) * 6 * Math.PI, R = 3 * S, k = Math.min(1, rad.t * 6, (2.3 - rad.t) * 6);
    g.save(); g.translate(X(T.M), Y(10.6)); g.scale(k, k); g.fillStyle = '#0b0418'; g.beginPath(); g.arc(0, 0, R * 1.1, 0, 7); g.fill(); g.strokeStyle = '#ffc53a'; g.lineWidth = .16 * S; g.stroke();
    for (let i = 0; i < n; i++) { g.save(); g.rotate(a0 + i * w); g.fillStyle = RADFARBE[i]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, 0, w); g.fill(); g.rotate(w / 2); g.fillStyle = '#fff3d9'; g.font = `${.46 * S}px Siegerschrift`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(RADTEXT[i], R * .93, 0); g.restore(); }
    g.fillStyle = '#ffc53a'; g.beginPath(); g.arc(0, 0, .5 * S, 0, 7); g.fill(); g.fillStyle = '#fff3d9'; g.strokeStyle = '#6d0a1c'; g.lineWidth = .1 * S; g.beginPath(); g.moveTo(-.36 * S, -R * 1.2); g.lineTo(.36 * S, -R * 1.2); g.lineTo(0, -R * .93); g.closePath(); g.fill(); g.stroke(); g.restore();
  };
  // Kleine Punktbilder für die Anzeige
  const PUNKT = ['............|.#######....|.#.....###..|.#.#.#.#.#..|.#.#.#.#.#..|.#.#.#.#.#..|.#.#.#.#.#..|.#.#.#.###..|.#.....#....|.#######....|............', '............|......###...|.....#####..|.....#####..|.....#####..|....#.###...|...###......|..###.......|.###........|.##.........|............', '....####....|..##....##..|.#........#.|.#...##...#.|#...####...#|#...####...#|.#...##...#.|.#........#.|..##....##..|....####....|............', '............|....####....|...#....#...|..#......#..|.##########.|############|#.########.#|############|..##....##..|..##....##..|............', '.#.#.##.#.#.|############|.##########.|############|.###.##.###.|####....####|.###.##.###.|############|.##########.|############|.#.#.##.#.#.', '...######...|..#.#..#.#..|.##########.|.#..#..#..#.|.#..#..#..#.|.#..#..#..#.|.#..#..#..#.|.##########.|..#.#..#.#..|...######...|............', '............|.#########..|.#########..|.#########..|.#########..|.....##.....|.....##.....|.....##.....|.....##.....|.....##.....|............', '....####....|..####......|.####.......|.###....#...|###....###..|###.....#...|###.........|.###......#.|.#####..###.|..########..|....####....'];
  const pk = $('punktbild'), pg = pk.getContext('2d'); let pAlt = '';
  const punktbild = () => {
    const i = F.mission ? F.mission.i : F.finale ? 4 : F.voll || F.freibier ? 5 : 0, voll = !F.mission && !F.mehrere && !F.voll, h = voll ? Math.round(F.glas * 8) : 0, an = F.mission || F.mehrere ? Math.floor(F.zeit * 3) % 2 : 0, neu = i + '/' + voll + h + an; if (neu === pAlt) return; pAlt = neu;
    pg.clearRect(0, 0, 60, 55); PUNKT[i].split('|').forEach((z, y) => [...z].forEach((p, x) => { const bier = voll && x > 1 && x < 7 && y > 1 && y < 9 && 9 - y <= h; pg.fillStyle = p === '#' ? an ? '#ffd45e' : '#ff9d1e' : bier ? '#c96a00' : '#2a120a'; pg.fillRect(x * 5 + .5, y * 5 + .5, 4, 4); }));
  };
  let gegner = [];                          // die anderen, der schwächste zuerst
  const zeile = () => {
    if (meldT > 0 && meldung) return meldung; const k = `Kugel ${F.kugel}/3` + (F.extra ? ' +1' : '');
    if (F.finale) return `Sperrstunde: noch ${Math.max(0, Math.ceil(F.finaleT))} Sek.`; if (F.freibier) return F.superAn ? 'Superjackpot im Fass!' : `Freibier: Jackpot ${F.jackpots % 3 + 1} von 3`; if (F.mission) return `${F.mission.n} ${F.mission.stand}/${F.mission.ziel} · ${Math.ceil(F.mission.rest)} Sek.`; if (F.konzert) return 'Zugabe: Rampen sind Jackpots'; if (F.voll) return 'Glas voll! Schieß ins Fass'; if (F.stammAuf) return 'Kneipe offen! Schieß in die Mitte'; if (F.happy > 0) return `Happy Hour: noch ${Math.ceil(F.happy)} Sek.`;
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
    licht = {}; funken = []; texte = []; meldung = ''; meldT = ende = wackel = gezeigt = glasZeig = tippZahl = 0; getippt = false; rad = null; pAlt = ''; blitz = lukasZeig = 0; lukasT = 9; finger.clear(); F = new Flipper(T, ereignis);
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
  return { offen: a => { app = a; W.querySelector('.kopf').src = 'plakat-flipper.webp'; vorn(); return W; }, liste, zurueck, weg: () => fahr(false), get spiel() { return F; } };
})();
