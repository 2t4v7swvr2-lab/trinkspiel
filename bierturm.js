'use strict';
// Spiel „Bierturm“: jeder stapelt allein am eigenen Handy. app.js öffnet es mit BIERTURM.offen() und kümmert sich um die Rangliste.
const BIERTURM = (() => {
// Regeln und Physik des Bierturms, ohne Anzeige. Längen in Kastenbreiten, x = 0 ist die Mitte der Palette, y wächst nach oben.
const HOCH = .5875, HALB = .5;                                   // Höhe eines Kastens, halbe Breite
class Turm {
  constructor(melde, hang) { this.melde = melde; this.hang = hang; this.k = []; this.n = 0; this.frei = []; this.reserve = 3; this.perfekt = 0; this.serie = 0; this.q = 0; this.v = 0; this.t = Math.random() * 6; this.phase = 'kommt'; this.seit = 0; this.nr = 0; this.mitte = 0; this.letzt = ''; this.neu(); }
  // ---- Nächster Kasten am Kran ----
  neu() {
    this.nr++; const a = ['rot', 'gruen', 'blau', 'orange'].filter(f => f !== this.letzt);
    this.art = (this.n + 1) % 10 === 0 ? 'gold' : this.nr === 1 ? 'rot' : a[Math.floor(Math.random() * a.length)]; if (this.art !== 'gold') this.letzt = this.art;
    this.phase = 'kommt'; this.seit = 0;
  }
  tempo() { return 1.45 + 1.35 * (1 - Math.exp(-this.n / 22)); }     // Schwingen pro Sekunde (Bogenmaß), nähert sich 2,8
  kran() {
    // Laufkatze fährt, der Kasten pendelt hinterher. Ab 15 Kästen kommt ein zweiter Rhythmus dazu
    const w = this.weg, m = Math.min(1, Math.max(0, (this.n - 15) / 25)) * .28, s = Math.sin(w) * (1 - m) + Math.sin(w * 1.618) * m, c = Math.cos(w) * (1 - m) + Math.cos(w * 1.618) * m * 1.618;
    const weit = Math.min(.9, .62 + this.n * .02) * (this.eng || 1), winkel = -.15 * s - .05 * c;
    const x = this.mitte + weit * s; return { x, katze: x + winkel * this.hang.seil, winkel };
  }
  // ---- Wanken: je weiter oben, desto stärker ----
  bieg(i) { const a = Math.max(0, i - (this.n - 13)), b = Math.min(13, this.n); return b ? this.q * (Math.min(1, a / b)) ** 1.5 : 0; }
  pos(i) { const k = this.k[i]; return k.x + this.bieg(i + .5); }
  dreh(i) { return (this.bieg(i + 1) - this.bieg(i)) / HOCH; }
  // Wie nah ist der Turm am Kippen? Für jede Fuge: liegt der Schwerpunkt von allem darüber noch über dem Kasten darunter?
  kipp() {
    let s = 0, n = 0, m = { wert: 0, fuge: 0 };
    for (let i = this.k.length - 1; i > 0; i--) { s += this.k[i].x; n++; const d = (s / n - this.k[i - 1].x) / HALB; if (Math.abs(d) > Math.abs(m.wert)) m = { wert: d, fuge: i }; }
    return m;
  }
  los() {
    if (this.phase !== 'hängt') return; const h = this.hang, kr = this.kran();
    this.phase = 'fällt'; this.seit = 0; this.f = { art: this.art, x: kr.x, y: this.n * HOCH + h.hoch, a: kr.winkel, v: 0 }; this.melde('los');
  }
  landet() {
    const f = this.f, n = this.n, oben = n ? this.pos(n - 1) : 0; let d = f.x - oben; const ab = Math.abs(d), gold = f.art === 'gold';
    if (ab > (n ? HALB * .98 : .62)) {
      const trifft = ab < 1.02 && n; this.frei.push({ art: f.art, x: f.x, y: f.y + HOCH / 2, a: 0, vx: trifft ? Math.sign(d) * .7 : 0, vy: trifft ? .5 : -f.v, va: -Math.sign(d) * (trifft ? 3.2 : .6) });
      if (trifft) this.v += Math.sign(d) * .25;
      this.reserve--; this.serie = 0; this.melde('daneben', { trifft, x: f.x, d }); if (this.reserve <= 0) { this.phase = 'ende'; this.seit = 0; this.melde('ende'); } else this.neu(); return;
    }
    const genau = ab < .05 && n > 0; if (genau) d = 0;
    const x = n ? this.k[n - 1].x + d : d; this.k.push({ art: f.art, x }); this.n++; this.hopp = 1;
    if (genau) { this.perfekt++; this.serie++; this.v *= .35; this.q *= .7; } else { this.serie = 0; this.v += d * 1.5; }
    const extra = gold && genau && this.reserve < 3; if (extra) this.reserve++;
    const gerade = genau && this.serie % 3 === 0; if (gerade) { let z = this.k[0].x; const alt = this.k.map(k => k.x); for (let i = 1; i < this.k.length; i++) { z += (alt[i] - alt[i - 1]) * .45; this.k[i].ziel = z; } }
    const k = this.kipp(); this.melde('sitzt', { genau, serie: this.serie, d, gold, extra, gerade, kipp: k.wert, x: this.pos(this.n - 1) });
    if (Math.abs(k.wert) > 1 && !gerade) this.kippt(k); else this.neu();
  }
  kippt(k) { this.phase = 'kippt'; this.seit = 0; this.fuge = k.fuge; this.seite = Math.sign(k.wert); this.w = 0; this.wv = .35; this.melde('kippt'); }
  // Kippender Teil dreht sich um die Kante des Kastens darunter und zerfällt dann
  zerfall() {
    const j = this.fuge, px = this.pos(j - 1) + this.seite * HALB, py = j * HOCH, c = Math.cos(this.w), s = Math.sin(this.w);
    for (let i = j; i < this.k.length; i++) { const dx = this.pos(i) - px, dy = (i + .5) * HOCH - py, x = px + dx * c + dy * s * this.seite, y = py + dy * c - dx * s * this.seite; this.frei.push({ art: this.k[i].art, x, y, a: this.w * this.seite, vx: (y - py) * this.wv * this.seite * .55 + (Math.random() - .5) * .5, vy: -Math.abs(x - px) * this.wv * .5 + Math.random() * .6, va: this.seite * (this.wv * .7 + Math.random() * 2) }); }
    this.k.length = j; this.q *= .3; this.v = -this.seite * .5; this.phase = 'ende'; this.seit = 0; this.melde('ende');
  }
  schritt(dt) {
    this.t += dt; this.seit += dt; this.weg = (this.weg || 0) + dt * this.tempo();
    for (const k of this.k) if (k.ziel !== undefined) { k.x += (k.ziel - k.x) * Math.min(1, dt * 7); if (Math.abs(k.x - k.ziel) < .001) { k.x = k.ziel; delete k.ziel; } }
    // Wandert der Turm zur Seite, wandern Kran und Blick mit (erst wenn die Palette nicht mehr zu sehen ist)
    const mit = this.n && this.phase !== 'ende' && this.phase !== 'kippt' ? this.k[this.k.length - 1].x * Math.max(0, Math.min(1, (this.n - 4) / 5)) : this.mitte; this.mitte += (mit - this.mitte) * (1 - Math.exp(-2.5 * dt));
    // Wanken als gedämpfte Feder, dazu leises Dauerschwanken: stärker, je höher und je schiefer der Turm steht
    const schief = this.k.length ? Math.min(1, Math.abs(this.kipp().wert)) : 0, hoch = Math.min(1, this.k.length / 20), ruhe = (.012 + .05 * hoch + .20 * schief ** 2) * Math.min(1, this.k.length / 5), w = 2.5;
    this.v += (-w * w * (this.q - ruhe * Math.sin(this.t * 1.9)) - 1.5 * this.v) * dt; this.q += this.v * dt; this.q = Math.max(-.5, Math.min(.5, this.q)); this.hopp = Math.max(0, (this.hopp || 0) - dt * 5);
    if (this.phase === 'kommt' && this.seit > .42) { this.phase = 'hängt'; this.seit = 0; }
    if (this.phase === 'fällt') { const f = this.f; f.v += 13 * dt; f.y -= f.v * dt; f.a *= Math.exp(-9 * dt); if (f.y <= this.n * HOCH) { f.y = this.n * HOCH; this.landet(); } }
    if (this.phase === 'kippt') { this.wv += (1.2 + 5 * Math.sin(this.w)) * dt; this.w += this.wv * dt; if (this.w > .62) this.zerfall(); }
    for (const b of this.frei) {
      if (b.ruht) continue; b.vy = Math.max(-17, b.vy - 9 * dt); if (b.x * b.vx > 0 && Math.abs(b.x) > .85) b.vx *= Math.exp(-5 * dt); b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
      const boden = HOCH / 2 * Math.abs(Math.cos(b.a)) + HALB * Math.abs(Math.sin(b.a)) - .22;
      if (b.y < boden && b.vy < 0) { b.y = boden; const hart = -b.vy; if (!b.auf) { b.auf = 1; this.melde('boden', { x: b.x, hart }); } b.vy = hart > 1.2 ? hart * .24 : 0; b.vx *= .6; b.va *= .4; if (!b.vy) { const r = Math.PI / 2; b.za = Math.round(b.a / r) * r; } }
      if (b.za !== undefined) { b.a += (b.za - b.a) * Math.min(1, dt * 12); b.va = 0; b.vx *= Math.exp(-6 * dt); b.y = Math.min(b.y, HOCH / 2 * Math.abs(Math.cos(b.a)) + HALB * Math.abs(Math.sin(b.a)) - .22); b.vy = 0; if (Math.abs(b.za - b.a) < .004) b.ruht = 1; }
    }
  }
}
  const blatt = document.createElement('div'); blatt.id = 'bt'; blatt.innerHTML = `<section id="bt-halle"><img class="kopf" alt="">
<h2 id="bt-htitel">Bierturm</h2><div id="bt-ergebnis" hidden><b id="bt-epunkte"></b><p id="bt-etext"></p><p id="bt-eklein"></p></div>
<p id="bt-hinfo">Tippen lässt den Kasten fallen. Staple so hoch, wie du kannst.</p>
<button class="gold" id="bt-los">Turm bauen</button>
<h3>Rangliste</h3><ol id="bt-liste"></ol><p id="bt-netz" role="status"></p>
<h3>So wird der Turm hoch</h3><ul id="bt-regeln"><li><b>Genau treffen:</b> Sitzt ein Kasten perfekt, beruhigt sich der Turm. Drei perfekte hintereinander rücken ihn sogar wieder gerade.</li><li><b>Wasserwaage:</b> Die Blase zeigt, wohin der nächste Kasten muss. Wandert sie in den roten Bereich, kippt der Turm gleich um.</li><li><b>Daneben:</b> Drei Kästen dürfen runterfallen, dann ist Schluss.</li><li><b>Goldkasten:</b> Jeder zehnte ist aus Gold. Sitzt er perfekt, bekommst du einen Reservekasten zurück.</li></ul></section>
<section id="bt-spiel" hidden><canvas id="bt-bild"></canvas>
<header><div id="bt-hoehe"><b id="bt-zahl">0</b><span id="bt-zeile"></span></div><div id="bt-reserve" role="img" aria-label="Reservekästen"></div><div id="bt-waage" aria-hidden="true"><i id="bt-blase"></i></div></header>
<div id="bt-ruf" aria-live="polite"></div><div id="bt-tipp"></div>
<div id="bt-pause" hidden><h2>Pause</h2><button class="gold" id="bt-weiter">Weiterbauen</button><button class="alt" id="bt-schluss">Runde beenden</button></div></section>
<button class="shut" id="bt-zu" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>`;
  const $ = i => blatt.querySelector('#bt-' + i); let app = null;
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  // ---- Rangliste: der höchste Turm jeder Person, bei Gleichstand zählen die perfekten Kästen. Die Daten kommen aus app.js: leute() sortiert mit { me, name, html, disc, best, genau }, best(), melden(n, p), merken(n, p), netz(). ----
  const liste = () => {
    if (!app || !blatt.isConnected) return;
    $('liste').innerHTML = app.leute().map((l, i) => `<li${l.me ? ' class="ich"' : ''}><i>${l.best ? i + 1 : ''}</i><span class="kap">${l.disc}</span><b>${l.html}</b>${l.best ? `<span class="wert">${l.best}<small>${l.genau} perfekt</small></span>` : '<span class="leer">noch nicht gespielt</span>'}</li>`).join('');
    $('netz').textContent = app.netz(); $('netz').hidden = !app.netz();
  };
  const kurz = n => n.length > 14 ? n.slice(0, 13) + '…' : n, esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const kaesten = n => n === 1 ? '1 Kasten' : n + ' Kästen';

  // ---- Bilder ----
  const B = {}, hol = n => new Promise((ja, nein) => { const i = B[n] ||= new Image(); if (i.naturalWidth) return ja(); i.onload = ja; i.onerror = () => { delete B[n]; nein(new Error('netz')); }; i.src = `turm-${n}.webp?v=115`; });
  const laden = () => Promise.all(['kasten-rot', 'kasten-gruen', 'kasten-blau', 'kasten-orange', 'kasten-gold', 'palette', 'ausleger', 'mast', 'katze', 'greifer', 'hof', 'stadt', 'wolke1', 'wolke2', 'zeppelin', 'ballon', 'mond', 'satellit', 'planet'].map(hol));       // erst wenn jemand spielt
  const c = $('bild'), g = c.getContext('2d'), SIN = Math.sin(11 * Math.PI / 180), COS = Math.cos(11 * Math.PI / 180);
  let W, H, P, K, sicher = 0, kamera = 0, boden, basis, hof, baum, seil, S, gegner = [], linien = [], platzVor = 0, vor = [0, 0], laedt = false, laeuft = false, alt = 0, wackel = 0, teile = [], ende = 0, weiter = 0, tipps = 0, erklaert = false;
  const hang = { seil: 1.6, hoch: 1.2 };
  // Höhe über dem Turm, in der das Kastenunterteil am Kran hängt, folgt aus dem Platz auf dem Bildschirm
  const masse = () => {
    const r = $('spiel').getBoundingClientRect(); W = r.width; H = r.height; const d = Math.min(2.5, devicePixelRatio || 1); c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingQuality = 'high';
    sicher = parseFloat(getComputedStyle(blatt.querySelector('header')).top) - 8 || 0; K = Math.min(W * .34, H * .17); P = K / 4.16;       // K = Kastenbreite, P = eine 3D-Einheit in Pixeln
    hof = W / 1080; boden = H - 236 * hof; basis = boden - .76 * P - .02 * K; baum = sicher + 84 + 1.0 * P; seil = Math.max(.1 * K, H * .045);
    const haken = baum + 1.0 * P + seil, unten = haken + 970 / 150 * P, oben = Math.max(H * .655, unten + .55 * K);
    hang.ab = unten; hang.seil = (unten - baum) / K; hang.oben = oben; S && richte();
  };
  const camZiel = () => Math.max(0, S.n * HOCH * K - (basis - hang.oben));
  const richte = () => { hang.hoch = (basis + camZiel() - hang.ab) / K - S.n * HOCH; };
  const sx = x => W / 2 + (x - S.mitte * (S.phase === 'ende' ? kamera / (ende || 1) : 1)) * K, sy = y => basis + kamera - y * K;

  // ---- Himmel: Farbe je Höhe (in Kästen) ----
  const HIMMEL = [[-4, 255, 190, 96], [1, 250, 138, 66], [5, 224, 92, 84], [10, 152, 66, 122], [17, 84, 50, 128], [25, 38, 32, 96], [34, 14, 14, 50], [46, 5, 5, 20], [70, 2, 2, 10]];
  const farbe = h => { let i = 1; while (i < HIMMEL.length - 1 && HIMMEL[i][0] < h) i++; const a = HIMMEL[i - 1], b = HIMMEL[i], t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return `rgb(${[1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * t))})`; };
  const wuerfel = s => () => (s = (s * 16807) % 2147483647) / 2147483647, z = wuerfel(77), sterne = Array.from({ length: 110 }, () => [z(), z(), .5 + z() * 1.3, z() * 6, z() < .12 ? '#ffd9a0' : '#fff']);
  // Dinge am Himmel: Bild, Höhe in Kästen, Seite (0 bis 1), Breite (Anteil), Tiefe (1 = so nah wie der Turm), Fahrt
  const DINGE = [['mond', 26, .76, .46, .42, 0], ['planet', 41, .22, .6, .45, 0], ['wolke1', 9, .12, .62, .55, .004], ['zeppelin', 8.5, .95, .5, .62, -.018], ['wolke2', 11.5, .9, .5, .6, -.005], ['wolke1', 14, .7, .8, .7, .006], ['ballon', 15, .17, .34, .72, .003], ['wolke2', 16.5, .3, .7, .75, .008], ['wolke1', 19, .95, .9, .8, -.007], ['wolke2', 21, .1, .8, .8, .006], ['satellit', 32, .1, .4, .6, .016], ['satellit', 52, .9, .34, .6, -.02], ['mond', 62, .2, .2, .4, 0], ['planet', 74, .8, .4, .45, 0]];
  const bildAn = (n, x, y, b) => { const i = B[n]; if (i.width) { const h = b * i.height / i.width; g.drawImage(i, x - b / 2, y - h / 2, b, h); } };
  const himmel = t => {
    const a = kamera / (HOCH * K), v = g.createLinearGradient(0, H, 0, 0); for (let i = 0; i <= 5; i++) v.addColorStop(i / 5, farbe(a + i * 1.5 - 1)); g.fillStyle = v; g.fillRect(0, 0, W, H);
    const st = Math.max(0, Math.min(1, (a - 9) / 14)); if (st) for (const [x, y, r, p, f] of sterne) { g.globalAlpha = st * (.55 + .45 * Math.sin(t * 1.6 + p)); g.fillStyle = f; const yy = (y * H * 1.1 + kamera * .1) % (H * 1.1); g.fillRect(x * W - r / 2, yy, r, r); } g.globalAlpha = 1;
    if (kamera < H * 1.1) { const s = B.stadt; g.drawImage(s, 0, boden + 50 - W * s.height / s.width + kamera * .5, W, W * s.height / s.width); const d = g.createLinearGradient(0, boden - H * .5 + kamera * .5, 0, boden + kamera * .5); d.addColorStop(0, '#ff8a4a00'); d.addColorStop(1, '#ff8a4a70'); g.fillStyle = d; g.fillRect(0, 0, W, H); }
    for (const [n, h, x, b, p, f] of DINGE) {
      const y = H * .42 + (kamera - h * HOCH * K) * p, br = b * W; if (y < -br || y > H + br) continue; let xx = x * W; if (f) { const r = W + br * 1.2; xx = ((x * W + t * f * W) % r + r) % r - br * .1; if (ruhig) xx = x * W; }
      if (n === 'mond') { const q = g.createRadialGradient(xx, y, br * .3, xx, y, br); q.addColorStop(0, '#ffc86066'); q.addColorStop(1, '#ffc86000'); g.fillStyle = q; g.fillRect(xx - br, y - br, br * 2, br * 2); }
      if (n.startsWith('wolke')) g.globalAlpha = Math.max(.35, 1 - Math.max(0, h - 12) * .05); bildAn(n, xx, y + (n === 'ballon' && !ruhig ? Math.sin(t) * 5 : 0), br); g.globalAlpha = 1;
    }
  };
  const mast = () => { const b = 2.2 * P * .8, h = 8 * P * .8, x = W - b * .78; let y = (boden - 12 + kamera); const ab = baum; y -= Math.floor((y - H) / h) * h; for (; y > ab; y -= h) { const u = Math.min(y, boden - 12 + kamera), o = Math.max(ab, y - h); if (u > o) { const i = B.mast; g.drawImage(i, 0, i.height * (o - y + h) / h, i.width, i.height * (u - o) / h, x, o, b, u - o); } } };
  // Kasten so zeichnen, dass die vordere Unterkante in der Mitte auf (x, y) liegt
  const kasten = (art, x, y, a, staucht = 0) => { const i = B['kasten-' + art], s = P / 150, w = 720 * s, h = 600 * s; g.save(); g.translate(x, y); g.rotate(a); if (staucht) g.scale(1 + staucht * .05, 1 - staucht * .08); g.drawImage(i, -w / 2, -547 * s, w, h); g.restore(); };
  const freiKasten = b => { const i = B['kasten-' + b.art], s = P / 150; g.save(); g.translate(sx(b.x), sy(b.y)); g.rotate(b.a); g.drawImage(i, -360 * s, -547 * s + HOCH * K / 2, 720 * s, 600 * s); g.restore(); };
  const fahnen = () => {
    for (const l of linien) {
      const y = sy(l.p * HOCH); if (y < baum + 20 || y > H + 20) continue; const neu = S.n >= l.p, f = l.me ? '#ffd45e' : '#fff3d9';
      g.globalAlpha = neu ? .5 : 1; g.strokeStyle = f; g.lineWidth = 2; g.setLineDash([7, 7]); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]);
      const t = l.text; g.font = '600 14px -apple-system,system-ui,Roboto,sans-serif'; const b = g.measureText(t).width + 20; g.fillStyle = l.me ? '#a8352c' : '#3a1846'; g.beginPath(); g.roundRect ? g.roundRect(-10, y - 13, b + 12, 26, 13) : g.rect(0, y - 13, b, 26); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(t, 9, y + 1); g.globalAlpha = 1;
    }
  };
  const turm = () => {
    if (kamera < H) { const i = B.palette, s = P / 120, w = 744 * s; g.drawImage(i, sx(0) - w / 2, sy(0) - 153 * s, w, 300 * s); }
    const k = S.k, kippt = S.phase === 'kippt'; let gedreht = false;
    for (let i = Math.max(0, Math.floor((basis + kamera - H) / (HOCH * K)) - 1); i < k.length; i++) {
      if (kippt && i === S.fuge) { const px = sx(S.pos(i - 1) + S.seite * .5), py = sy(i * HOCH); g.save(); gedreht = true; g.translate(px, py); g.rotate(S.w * S.seite); g.translate(-px, -py); }
      const x = sx(S.pos(i)), y = sy(i * HOCH), a = S.dreh(i); if (y < -K) break;
      kasten(k[i].art, x, y, a, i === k.length - 1 ? S.hopp : 0);
      if (i < k.length - 1) { const x2 = sx(S.pos(i + 1)), l = Math.max(x - K / 2, x2 - K / 2), r = Math.min(x + K / 2, x2 + K / 2), yy = sy((i + 1) * HOCH), d = g.createLinearGradient(0, yy, 0, yy + K * .09); d.addColorStop(0, '#1a0012a0'); d.addColorStop(1, '#1a001200'); g.fillStyle = d; g.fillRect(l, yy, r - l, K * .09); }
    }
    if (gedreht) g.restore();
  };
  const kran = () => {
    const kr = S.kran(), s = P / 120, by = baum, e = S.phase === 'kommt' ? 1 - (1 - Math.min(1, S.seit / .42)) ** 3 : S.phase === 'hängt' ? 1 : 0, leer = !e, hoch = leer ? Math.min(1, (S.seit / .4) ** 1.5) : 1 - e;
    const kx = sx(kr.katze), zug = hoch * (hang.ab - by) * 1.1, a = kr.winkel, lang = (hang.ab - by) - zug, ps = P / 150;
    // Ausleger kachelt alle 8 Einheiten und bleibt stehen
    const b = 960 * s * .9, h = B.ausleger.height * s * .9; g.save(); g.beginPath(); g.rect(0, by + .5 * P, W, H); g.clip();
    g.translate(kx, by + .4 * P); g.rotate(-a); const u = lang - .4 * P, top = u - 970 * ps;
    g.strokeStyle = '#1d1420'; g.lineWidth = Math.max(2, P * .09); for (const d of [-.2, .2]) { g.beginPath(); g.moveTo(d * P, 0); g.lineTo(d * P, top + 60 * ps); g.stroke(); }
    if (!leer) kasten(S.art, 0, u, 0); g.drawImage(B.greifer, -405 * ps, u - 992 * ps, 810 * ps, 700 * ps); g.restore();
    for (let x = -b * .3; x < W; x += b) g.drawImage(B.ausleger, x, by - h / 2, b + .6, h);
    const kw = 3.2 * P; g.drawImage(B.katze, kx - kw / 2, by + .62 * P - kw * .31, kw, kw * .625);
    if (S.phase === 'hängt' && S.n < 4) { const x = sx(kr.x); g.strokeStyle = '#fff3d9aa'; g.lineWidth = 2; g.setLineDash([3, 9]); g.lineCap = 'round'; for (const d of [-.5, .5]) { g.beginPath(); g.moveTo(x + d * K, hang.ab + 10); g.lineTo(x + d * K, sy(S.n * HOCH) - 4); g.stroke(); } g.setLineDash([]); g.lineCap = 'butt'; }
  };
  const FARBE = ['#fff6e0', '#ffd45e', '#e33a2c', '#8a4a12'];
  const streu = (x, y, n, kraft, farben = FARBE) => { if (ruhig) n = Math.ceil(n / 4); for (let i = 0; i < n && teile.length < 260; i++) { const w = Math.random() * 6.28, v = kraft * (.3 + Math.random()); teile.push({ x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v + kraft * .6, t: 0, l: .5 + Math.random() * .6, r: .012 + Math.random() * .03, f: farben[Math.floor(Math.random() * farben.length)] }); } };
  const krumen = dt => { teile = teile.filter(p => (p.t += dt) < p.l); for (const p of teile) { p.vy -= 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = 1 - p.t / p.l; g.fillStyle = p.f; g.beginPath(); g.arc(sx(p.x), sy(p.y), p.r * K, 0, 7); g.fill(); } g.globalAlpha = 1; };
  const zeichne = (t, dt) => {
    g.save(); if (wackel > 0 && !ruhig) g.translate((Math.random() - .5) * 16 * wackel, (Math.random() - .5) * 16 * wackel);
    himmel(t); if (kamera < H * 2) { const i = B.hof, h = i.height * hof; g.drawImage(i, 0, H - h + kamera, W, h); }
    mast(); fahnen(); turm(); for (const b of S.frei) freiKasten(b); if (S.phase === 'fällt') { kasten(S.f.art, sx(S.f.x), sy(S.f.y), S.f.a); }
    krumen(dt); kran(); const k = Math.abs(S.kipp().wert); if (S.phase !== 'ende' && k > .7) { const v = g.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .72); v.addColorStop(0, '#ff2a1000'); v.addColorStop(1, `rgba(255,42,16,${Math.min(.5, (k - .7) * 1.5) * (.7 + .3 * Math.sin(t * 7))})`); g.fillStyle = v; g.fillRect(-20, -20, W + 40, H + 40); } g.restore();
  };

  // ---- Meldungen ----
  const ruf = (a, b, kurz) => { const r = $('ruf'); r.className = ''; r.innerHTML = a + (b ? `<small>${b}</small>` : ''); void r.offsetWidth; r.className = 'an' + (kurz ? ' kurz' : ''); };
  const ORTE = [[6, 'Über den Dächern', ''], [14, 'In den Wolken', 'Jetzt schwingt der Kran wilder'], [26, 'Am Kronkorkenmond', ''], [40, 'Im Weltall', 'Hier oben hat noch keiner gezapft']];
  const anzeige = () => {
    $('zahl').textContent = S.n; $('reserve').innerHTML = [0, 1, 2].map(i => `<i${i < S.reserve ? '' : ' class="weg"'}></i>`).join(''); $('reserve').setAttribute('aria-label', `${S.reserve} von 3 Reservekästen`);
    const n = gegner.find(l => l.best >= S.n); $('zeile').textContent = n ? `Noch ${n.best - S.n + 1} bis ${kurz(n.name)}` : 'Höchster Turm!';
  };
  const melde = (n, d) => {
    if (n === 'los') { TON.play('turmlos'); tipps++; $('tipp').textContent = ''; }
    else if (n === 'sitzt') {
      TON.play('turmklack'); streu(d.x, (S.n - 1) * HOCH, d.genau ? 22 : 9, d.genau ? 1.9 : 1.1, d.genau ? ['#ffd45e', '#fff6e0', '#ffb52e'] : ['#fff6e0', '#d9c3a0']); navigator.vibrate?.(d.genau ? 18 : 10);
      $('zahl').className = ''; void $('zahl').offsetWidth; $('zahl').className = 'hopp'; const ort = ORTE.find(o => o[0] === S.n), vorbei = linien.find(l => l.p === S.n - 1);
      if (d.genau) TON.play('turmperfekt', d.serie);
      if (vorbei) { TON.play('turmfest'); ruf(vorbei.me ? 'Neuer Rekord!' : 'Überholt!', `${vorbei.me ? '' : `An ${esc(vorbei.wer)} vorbei, `}${kaesten(S.n)}`); streu(d.x, S.n * HOCH, 50, 3); }
      else if (d.extra) { TON.play('turmfest'); ruf('Gold sitzt!', 'Ein Reservekasten zurück'); streu(d.x, S.n * HOCH, 50, 3, ['#ffd45e', '#ffb52e', '#fff6e0']); }
      else if (d.gerade) { TON.play('turmfest'); ruf('Zurechtgerückt!', `${d.serie} perfekte in Folge`, 1); }
      else if (ort) ruf(ort[1], ort[2]);
      else if (Math.abs(d.kipp) > .7 && Math.abs(d.kipp) <= 1) { TON.play('turmknarz'); ruf('Er wackelt!', d.kipp > 0 ? 'Nächsten weiter links setzen' : 'Nächsten weiter rechts setzen', 1); }
      else if (d.genau) ruf(d.serie > 1 ? `Perfekt ${d.serie}x` : 'Perfekt!', '', 1);
      else if (Math.abs(d.d) > .36) ruf('Uff, knapp!', '', 1);
      if (!erklaert && Math.abs(d.kipp) > .4) { erklaert = true; $('tipp').textContent = 'Oben: Die Blase zeigt, wohin der nächste muss'; }
      richte(); anzeige();
    }
    else if (n === 'daneben') { TON.play('turmweg'); wackel = Math.max(wackel, d.trifft ? .5 : .2); navigator.vibrate?.(60); if (S.reserve > 0) ruf('Daneben!', S.reserve === 1 ? 'Noch 1 Reservekasten' : `Noch ${S.reserve} Reservekästen`, 1); anzeige(); }
    else if (n === 'kippt') { TON.play('turmknarz'); ruf('Er kippt!'); navigator.vibrate?.([40, 40, 40, 40, 120]); }
    else if (n === 'boden') { if (kamera < H * .9) { TON.play('turmscherben'); wackel = Math.min(1, wackel + .35); streu(d.x, -.1, 14, 2.4, ['#fff6e0', '#ffb52e', '#8a4a12', '#fff']); } }
    else if (n === 'ende') { ende = kamera; weiter = 0; $('tipp').textContent = ''; if (S.reserve <= 0) ruf('Kästen alle!', `Dein Turm: ${kaesten(S.n)}`); }
  };

  // ---- Ablauf ----
  const bild = jetzt => {
    if (!laeuft) return; if (!blatt.isConnected) return fahr(false); const dt = Math.min(.034, (jetzt - alt) / 1000); alt = jetzt; for (let i = 0; i < 4; i++) S.schritt(dt / 4);
    wackel = Math.max(0, wackel - dt * 2.2);
    if (S.phase === 'ende') {          // Kamera fährt am Turm entlang hinunter zum Boden
      weiter += dt; const lang = Math.min(3.2, .9 + ende / H * .55), q = Math.max(0, Math.min(1, (weiter - .7) / lang)), e = q * q * (3 - 2 * q); kamera = ende * (1 - e);
      if (weiter > lang + (S.frei.length > 3 ? 2 : 1.3)) return fertig();
    } else kamera += (camZiel() - kamera) * (1 - Math.exp(-5 * dt));
    if (S.phase === 'hängt' && !tipps && S.seit > .3) $('tipp').textContent = 'Tippen lässt den Kasten fallen';
    const k = Math.max(-1, Math.min(1, S.kipp().wert)); $('blase').style.transform = `translateX(${(-k * ($('waage').clientWidth / 2 - 11) + S.q * -18).toFixed(1)}px)`; $('waage').classList.toggle('rot', Math.abs(k) > .7);
    zeichne(jetzt / 1000, dt); requestAnimationFrame(bild);
  };
  const fahr = an => { if (an === laeuft) return; laeuft = an; if (an) { alt = performance.now(); requestAnimationFrame(bild); } };
  // ---- Seiten ----
  const zeig = n => { for (const s of ['halle', 'spiel']) $(s).hidden = s !== n; $('zu').hidden = false; $(n).scrollTop = 0; if (n === 'halle') liste(); };
  const start = async () => {
    if (laedt) return; const los = $('los'), text = los.textContent; laedt = true; los.textContent = 'Wird geladen …'; $('netz').hidden = true;
    try { await laden(); } catch { $('netz').textContent = 'Keine Verbindung. Versuch es gleich noch mal.'; $('netz').hidden = false; $('netz').scrollIntoView({ block: 'center' }); return; } finally { laedt = false; los.textContent = text; }
    if (!blatt.isConnected) return;
    const l = app.leute(); platzVor = l.findIndex(x => x.me); vor = app.best(); gegner = l.filter(x => !x.me && x.best).reverse();
    // Linien auf der Höhe der Rekorde, gleich hohe teilen sich eine
    linien = []; for (const x of l) { if (x.best < 3) continue; const da = linien.find(y => y.p === x.best), wer = x.me ? 'Dein Rekord' : kurz(x.name); if (!da) linien.push({ p: x.best, me: x.me, wer, text: `${wer} ${x.best}` }); else if (x.me) Object.assign(da, { me: true, wer, text: `${wer} ${x.best}` }); else if (!da.me) { da.wer = 'mehreren'; da.text = `${da.text.split(' +')[0].replace(/ \d+$/, '')} +${da.mehr = (da.mehr || 0) + 1} ${x.best}`; } }
    teile = []; wackel = ende = weiter = tipps = 0; S = new Turm(melde, hang); zeig('spiel'); masse(); kamera = camZiel(); $('ruf').className = ''; $('ruf').innerHTML = ''; $('tipp').textContent = ''; $('pause').hidden = true; anzeige(); fahr(true);
  };
  const besser = (n, p) => { const [b, g] = vor; return n > b || n === b && p > g; };
  const fertig = () => {
    fahr(false); const n = S.n, p = S.perfekt, vorher = vor[0], neu = n > 0 && besser(n, p); let t, platz = -1;
    if (neu) { app.melden(n, p); platz = app.leute().findIndex(x => x.me); t = platz === 0 ? 'Der höchste Turm von allen!' : `${vorher ? 'Dein neuer Rekord' : 'Dein erster Turm'}, Platz ${platz + 1}.` + (vorher && platz < platzVor ? ' Aufgestiegen!' : ''); }
    else t = vorher ? `Dein bester Turm bleibt bei ${kaesten(vorher)}.` : 'Diesmal steht noch kein Turm.';
    $('htitel').textContent = platz === 0 ? 'Rekord!' : S.reserve > 0 && S.phase === 'ende' ? 'Umgekippt' : 'Feierabend'; $('ergebnis').hidden = false; $('epunkte').textContent = kaesten(n); $('etext').textContent = t; $('eklein').textContent = n ? `${p} davon perfekt, macht ${n * 20} Flaschen Bier.` : ''; $('hinfo').hidden = true; $('los').textContent = 'Nochmal bauen';
    TON.play('turmende'); zeig('halle');
  };
  const vorn = () => { $('htitel').textContent = 'Bierturm'; $('ergebnis').hidden = true; $('hinfo').hidden = false; $('los').textContent = 'Turm bauen'; zeig('halle'); };
  // Pause. Der Turm bis hierher wird gemerkt, falls das Handy die App im Hintergrund beendet.
  const halt = () => { if (!laeuft) return; fahr(false); if (S.phase === 'ende') return fertig(); $('pause').hidden = false; $('zu').hidden = true; if (S.n && besser(S.n, S.perfekt)) app.merken(S.n, S.perfekt); };
  const imSpiel = () => blatt.isConnected && !$('spiel').hidden;
  $('spiel').addEventListener('pointerdown', e => { if (!laeuft || e.target.closest('button')) return; e.preventDefault(); if (S.phase === 'ende') { if (weiter > 1.3) fertig(); } else S.los(); });
  addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && laeuft && !e.repeat && !e.target.closest('button')) { e.preventDefault(); S.los(); } });
  for (const n of ['touchstart', 'touchmove']) $('spiel').addEventListener(n, e => { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
  $('spiel').addEventListener('contextmenu', e => e.preventDefault());
  $('los').onclick = start; $('weiter').onclick = () => { $('pause').hidden = true; $('zu').hidden = false; fahr(true); }; $('schluss').onclick = () => { $('pause').hidden = true; fertig(); };
  // Schließen heißt im Spiel erst einmal Pause, true: das Blatt darf zu
  const zurueck = () => { if (!imSpiel()) return true; halt(); return false; };
  $('zu').onclick = () => zurueck() && app.zu();
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
  addEventListener('resize', () => { if (imSpiel() && S) { masse(); if (!laeuft) zeichne(alt / 1000, 0); } });
  return { offen: a => { app = a; blatt.querySelector('.kopf').src = 'plakat-bierturm.webp'; vorn(); return blatt; }, liste, zurueck, weg: () => fahr(false), get spiel() { return S; }, get kamera() { return kamera; } };
})();
