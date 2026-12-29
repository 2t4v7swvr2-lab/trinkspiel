'use strict';
// Silvester-Special: von 18 Uhr am 31.12. bis 6 Uhr am 1.1. goldenes Aussehen, Countdown in der Rangliste, um Mitternacht Feuerwerk.
// Das Abzeichen bekommt, wer in dieser Zeit mindestens ein Foto einträgt, Wasser zählt mit. Danach ruht hier alles.
const SILVESTER = (() => {
  const JAHR = 2027, AB = Date.parse('2026-12-31T18:00:00+01:00'), NULL = Date.parse('2027-01-01T00:00:00+01:00'), BIS = Date.parse('2027-01-01T06:00:00+01:00');
  const KEY = 'deckel-silvester', $ = (s, r = document) => r.querySelector(s), calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  let vor = 0, app = null, war = null, buehne = null, zuletzt = null, gefeiert = false, wach = null;      // vor: Zeitsprung der Vorschau in Millisekunden
  try { gefeiert = localStorage[KEY] === String(JAHR); } catch {}
  const jetzt = () => Date.now() + vor, nacht = () => jetzt() >= AB && jetzt() < BIS;
  const drin = d => { const t = Date.parse(d.at); return t >= AB && t < BIS; };
  const zwei = n => String(n).padStart(2, '0');
  const teile = () => { const s = Math.max(0, Math.ceil((NULL - jetzt()) / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(zwei); };

  // ---------- Karte über der Rangliste ----------
  function karte() {
    if (!nacht()) return '';
    const rest = jetzt() < NULL, da = app.dabei(), kork = badgeCap('prost', FEST, da, true);
    return `<section class="sv-karte">${rest
      ? `<h2>Noch bis ${JAHR}</h2><div class="sv-uhr" role="timer" aria-label="Stunden, Minuten, Sekunden">${teile().map((t, i) => `<span><b class="num" data-sv="${i}">${t}</b></span>`).join('<i>:</i>')}</div>`
      : `<h2 class="sv-gross">Frohes neues Jahr!</h2><button class="alt" data-sv-feuer>Feuerwerk zünden</button>`}
      <p class="sv-dabei ${da ? 'da' : ''}">${kork}<span>${da ? '<b>Du bist dabei.</b> Dein Abzeichen ist im Profil.' : '<b>Hol dir das Silvester-Abzeichen</b>Trag bis 6 Uhr früh ein Foto ein. Wasser zählt auch.'}</span></p></section>`;
  }

  // ---------- Feuerwerk ----------
  // Jeder Funke folgt einer festen Bahn, gezeichnet wird das Stück der letzten Augenblicke. So bleibt die Leinwand durchsichtig und die Rangliste sichtbar.
  const FARBEN = [['#ffd873', '#ff9d2e'], ['#fff3cf', '#ffc94a'], ['#ff7a6b', '#ff2f55'], ['#8fe3ff', '#2f9bff'], ['#d9a4ff', '#9a4dff'], ['#a6ffb0', '#2fd15c'], ['#ffb0dd', '#ff4fa3']];
  const KRUG = (() => {      // Umriss eines Maßkrugs als Funkenbild
    const p = [], linie = (x1, y1, x2, y2, n) => { for (let i = 0; i < n; i++) p.push([x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, 0]); };
    linie(-.62, -.42, -.55, .85, 20); linie(-.55, .85, .38, .85, 14); linie(.38, .85, .45, -.42, 20); linie(-.25, -.1, -.22, .55, 9); linie(.08, -.1, .06, .55, 9);
    for (let i = 0; i <= 20; i++) { const a = -1.45 + i / 20 * 2.9; p.push([.45 + .44 * Math.cos(a), .2 + .42 * Math.sin(a), 0]); }
    for (const [x, y, r] of [[-.5, -.58, .22], [-.1, -.72, .28], [.32, -.58, .24]]) for (let i = 0; i < 16; i++) { const a = Math.PI * (.92 + i / 15 * 1.16); p.push([x + r * Math.cos(a), y + r * Math.sin(a), 1]); }
    return p;
  })();
  let leinwand = null, x = null, w = 0, h = 0, raketen = [], blumen = [], show = 0, naechste = 0, laeuft = false;
  const zufall = (a, b) => a + Math.random() * (b - a), eins = a => a[Math.floor(Math.random() * a.length)];
  function gross() {
    if (!leinwand) return; const d = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight;
    leinwand.width = Math.round(w * d); leinwand.height = Math.round(h * d); x.setTransform(d, 0, 0, d, 0, 0); x.lineCap = 'round';
  }
  addEventListener('resize', gross);
  function oben(e) { e.popover = 'manual'; document.body.append(e); try { e.showPopover(); } catch {} return e; }      // liegt so auch über offenen Fenstern und Spielen
  function rakete(px = zufall(.14, .86) * w, py = zufall(.10, .46) * h, art) {
    if (raketen.length + blumen.length > 16) return;
    raketen.push({ x0: px + zufall(-.12, .12) * w, y0: h + 10, x: px, y: py, t: performance.now(), l: zufall(650, 900), art, f: eins(FARBEN) });
    if (Math.random() < .35) TON.play('svrakete');
  }
  function platzen(r, t) {
    const art = r.art || eins(['kugel', 'kugel', 'kugel', 'weide', 'weide', 'ring', 'palme', 'glitzer', 'krug']), s = Math.min(w, 520) * zufall(.30, .44), f = art === 'weide' || art === 'palme' ? FARBEN[Math.random() < .7 ? 0 : 1] : r.f, b = { x: r.x, y: r.y, t, art, f, s, k: 2.6, g: 34, l: 1.9, p: [] };
    const kugel = (n, v0, v1) => { for (let i = 0; i < n; i++) { const z = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - z * z), v = zufall(v0, v1); b.p.push([q * Math.cos(a) * v, z * v, i % 3 === 0 ? 1 : 0, Math.random()]); } };
    if (art === 'weide') { b.k = 1.7; b.g = 40; b.l = 2.8; kugel(74, .55, 1); b.lang = 1.9; }
    else if (art === 'palme') { b.k = 1.8; b.g = 60; b.l = 2.3; b.lang = 2.2; for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + zufall(-.1, .1); for (let j = 0; j < 4; j++) b.p.push([Math.cos(a) * (.8 + j * .07), Math.sin(a) * (.8 + j * .07) - .2, j % 2, Math.random()]); } }
    else if (art === 'ring') { const n = zufall(-.6, .6), e = zufall(.3, .75); for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, u = Math.cos(a), v = Math.sin(a) * e; b.p.push([u * Math.cos(n) - v * Math.sin(n), u * Math.sin(n) + v * Math.cos(n), 0, Math.random()]); } kugel(26, .25, .5); }
    else if (art === 'krug') { b.s *= .92; b.k = 4.6; b.g = 9; b.l = 2.8; b.dick = 2; b.f = ['#ffb52e', '#fff6dc']; b.p = KRUG.map(([u, v, c]) => [u, v, c, Math.random()]); }
    else if (art === 'glitzer') { b.l = 2.7; b.g = 26; b.blink = true; kugel(110, .15, 1); }
    else kugel(96, .86, 1);
    blumen.push(b); TON.play('svknall'); if (b.blink || art === 'weide') setTimeout(() => TON.play('svknistern'), 350);
  }
  function malen() {
    const t = performance.now(); x.clearRect(0, 0, w, h);
    if (t < show && t > naechste && !document.hidden) { rakete(); if (Math.random() < .3) rakete(); naechste = t + (show - t < 3500 ? zufall(120, 260) : zufall(330, 780)); }
    x.globalCompositeOperation = 'lighter';
    raketen = raketen.filter(r => {
      const q = Math.min(1, (t - r.t) / r.l), e = q => 1 - (1 - q) ** 2, at = q => [r.x0 + (r.x - r.x0) * q + Math.sin(q * 22) * 1.5, r.y0 + (r.y - r.y0) * e(q)];
      if (q >= 1) { platzen(r, t); return false; }
      const a = at(q); for (const [z, b, c] of [[.10, 3.2, '#ff9d2e55'], [.045, 2.4, '#ffd873cc']]) { const o = at(Math.max(0, q - z)); x.strokeStyle = c; x.lineWidth = b; x.beginPath(); x.moveTo(...o); x.lineTo(...a); x.stroke(); }
      x.fillStyle = '#fff'; x.beginPath(); x.arc(a[0], a[1], 1.8, 0, 7); x.fill(); return true;
    });
    blumen = blumen.filter(b => {
      const s = (t - b.t) / 1000, q = s / b.l; if (q >= 1) return false;
      const e = s => (1 - Math.exp(-b.k * s)) * b.s, fall = s => b.g * s * s * (s < 1 ? s * .5 + .5 : 1), hell = q < .55 ? 1 : 1 - (q - .55) / .45, lang = b.lang || 1;
      const schein = Math.exp(-s * 2.4) * .34 + .05 * hell, rad = b.s * 1.5, v = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad); v.addColorStop(0, b.f[0]); v.addColorStop(.35, b.f[1] + '66'); v.addColorStop(1, b.f[1] + '00');
      x.globalAlpha = schein; x.fillStyle = v; x.fillRect(b.x - rad, b.y - rad, rad * 2, rad * 2);
      for (const c of [0, 1]) for (const [zurueck, breit, stark] of [[.20 * lang, 3.4, .20], [.09 * lang, 2.3, .55], [.03, 2.6, 1]]) {
        const o = Math.max(0, s - zurueck), e0 = e(o), e1 = e(s), f0 = fall(o), f1 = fall(s);
        x.globalAlpha = stark * hell; x.strokeStyle = zurueck === .03 && q < .4 ? '#fff8e4' : b.f[c]; x.lineWidth = breit * (b.dick || 1) * (1 - q * .45); x.beginPath();
        for (const p of b.p) { if (p[2] !== c || (b.blink && q > .3 && Math.sin(t / 38 + p[3] * 40) < .1) || (q > .6 && p[3] < (q - .6) * 1.8)) continue; x.moveTo(b.x + p[0] * e0, b.y + p[1] * e0 + f0); x.lineTo(b.x + p[0] * e1, b.y + p[1] * e1 + f1 + .1); }
        x.stroke();
      }
      return true;
    });
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    if (t < show || raketen.length || blumen.length) requestAnimationFrame(malen); else { laeuft = false; leinwand.remove(); leinwand = null; }
  }
  function feuer(ms) {
    if (calm()) return;
    if (!leinwand) { leinwand = document.createElement('canvas'); leinwand.className = 'sv-feuer'; leinwand.setAttribute('aria-hidden', 'true'); x = leinwand.getContext('2d'); oben(leinwand); gross(); }
    show = Math.max(show, performance.now() + ms); if (!laeuft) { laeuft = true; naechste = 0; requestAnimationFrame(malen); }
  }
  function vorn() { if (leinwand) try { leinwand.hidePopover(); leinwand.showPopover(); } catch {} }      // Feuerwerk vor die Ballons holen
  addEventListener('pointerdown', e => { if (laeuft && e.clientY < h * .8) rakete(e.clientX, Math.max(40, e.clientY)); }, { passive: true });

  // ---------- Die letzten zehn Sekunden und Mitternacht ----------
  const ballons = t => [...t].map(z => `<img src="ballon-${z}.webp" alt="">`).join('');
  function vorhang() { if (!buehne) { buehne = document.createElement('div'); buehne.className = 'sv-buehne'; oben(buehne); } return buehne; }
  function abbau() { const b = buehne; if (!b) return; buehne = null; b.classList.add('aus'); setTimeout(() => b.remove(), 900); }
  function zaehlen(s) {
    if (document.querySelector('dialog[open]')) return;      // wer gerade spielt oder etwas einträgt, wird nicht gestört
    vorhang().innerHTML = `<p>Gleich ist ${JAHR}</p><div class="sv-zahl ${s > 9 ? 'zwei' : ''}" role="img" aria-label="${s}">${ballons(String(s))}</div>`;
  }
  function mitternacht() {
    gefeiert = true; try { localStorage[KEY] = String(JAHR); } catch {}
    TON.play('svglocke'); feuer(32000);
    if (document.querySelector('dialog[open]')) { abbau(); app.toast('Frohes neues Jahr!'); return; }
    app.zeigen();
    const da = app.dabei(), b = vorhang(); b.classList.add('jahr');
    b.innerHTML = `<div class="sv-jahr" role="img" aria-label="${JAHR}">${ballons(String(JAHR))}</div><h2>Frohes neues Jahr!</h2>${da ? `<div class="sv-preis">${badgeCap('prost', FEST, true, true)}<b>Abzeichen verdient</b><small>Du warst in der Silvesternacht dabei</small></div>` : ''}`;
    vorn(); if (!calm()) [[.5, .16, 'weide'], [.2, .3, 'kugel'], [.8, .27, 'ring'], [.5, .36, 'krug']].forEach(([a, c, art], i) => setTimeout(() => laeuft && rakete(a * w, c * h, art), i * 420));
    setTimeout(() => { if (buehne === b) abbau(); }, 7000);
  }

  async function wachBleiben() {      // in den letzten zehn Minuten soll das Handy nicht dunkel werden
    const soll = nacht() && NULL - jetzt() < 6e5 && NULL - jetzt() > -6e4 && !document.hidden;
    if (soll && !wach) { wach = 'gleich'; try { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } catch { wach = 'nein'; } }
    else if (!soll && wach?.release) wach.release().catch(() => {});
  }
  function takt() {
    if (!app) return;
    const n = nacht(), s = Math.ceil((NULL - jetzt()) / 1000), phase = !n ? 'aus' : s > 0 ? 'vor' : 'nach';
    if (phase !== war) { const alt = war; war = phase; app.tageszeit(); if (alt !== null || n) app.neu(); if (n) for (let i = 0; i < 10; i++) new Image().src = `ballon-${i}.webp`; }
    if (!n || document.hidden) { zuletzt = null; return; }
    if (s > 0) {
      const t = teile(); document.querySelectorAll('[data-sv]').forEach(e => { const v = t[e.dataset.sv]; if (e.textContent !== v) e.textContent = v; });
      if (s <= 10 && s !== zuletzt) { zaehlen(s); TON.play(s > 3 ? 'svtick' : 'svtack'); }
    } else if (!gefeiert && app.bereit()) mitternacht();      // auch für alle, die erst nach Mitternacht in die App schauen
    zuletzt = s; wachBleiben();
  }
  (function weiter() { takt(); setTimeout(weiter, nacht() && !document.hidden ? 100 : 1000); })();      // außerhalb der Nacht reicht einmal je Sekunde
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (typeof wach === 'string') wach = null; } else takt(); });
  document.addEventListener('click', e => { if (e.target.closest('[data-sv-feuer]')) { feuer(12000); TON.play('svrakete'); rakete(w / 2, h * .25, 'krug'); } });
  const FEST = ['#5a49c8', '#1a1250'];
  return {
    FEST, nacht, karte, drin, start(a) { app = a; takt(); },
    // Für die Vorschau: so tun, als wäre es n Sekunden vor (oder nach) Mitternacht
    sprung(n) { vor = NULL - n * 1000 - Date.now(); gefeiert = false; show = 0; raketen = []; blumen = []; buehne?.remove(); buehne = null; zuletzt = null; war = null; takt(); },
    get vor() { return vor; }, rakete, feuer,
  };
})();
