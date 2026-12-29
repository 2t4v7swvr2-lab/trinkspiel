'use strict';
// Glücksrad: erst wird ausgelost, wen es trifft, dann was passiert. Läuft an einem Handy, ohne Server.
// Rahmen, Nabe und Zeiger sind 3D-Bilder (rad-*.webp), die Felder malt die App selbst. Drehen per Knopf oder mit dem Finger.
const RAD = (() => {
  let A, namen = [], dran = '', stufe = 'wer', winkel = 0, dreht = false, lauf = 0, felder = [];
  const FARBEN = ['#c4162a', '#f7dcab', '#0f5f66', '#ee8a1d', '#56277f'], INK = ['#fff', '#3a1206', '#fff', '#2e1002', '#fff'], VOLL = Math.PI * 2;
  const HART = 'Höchststrafe', WAS = [      // auf dem Rad, groß darunter, Erklärung. Mehr als die Höchststrafe trinkt niemand auf einmal.
    ['5 Schlucke', 'Fünf Schlucke', 'Am Stück, ohne abzusetzen.'], ['Handy her', 'Handy her', 'Die Runde schreibt von deinem Handy eine Nachricht an jemanden. Weigern kostet sechs Schlucke.'], [HART, 'Trink dein Glas leer', 'Oder nimm zehn Schlucke. Gilt nicht für Schnaps.'], ['Verteilen', 'Verteile 8 Schlucke', 'An eine Person oder an mehrere.'],
    ['Anruf', 'Ruf jemanden an', 'Sing ihm laut ein Lied vor, die Runde sucht beides aus. Weigern kostet sechs Schlucke.'], ['Alle', 'Alle trinken', 'Jeder nimmt drei Schlucke. Du nimmst fünf.'], ['Regel', 'Erfinde eine Regel', 'Sie gilt, bis du wieder dran bist. Wer sie bricht, trinkt drei Schlucke.'], ['Diener', 'Du bist der Diener', 'Bis zu deinem nächsten Mal holst du allen die Getränke und sagst immer „Jawohl, Chef“.'],
    ['Duell', 'Fordere jemanden heraus', 'Schere, Stein, Papier. Wer verliert, trinkt fünf Schlucke.'], ['Wahrheit', 'Sag die Wahrheit', 'Die Runde stellt dir ihre fieseste Frage. Keine Antwort kostet sechs Schlucke.'], ['Nachbarn', 'Deine Nachbarn trinken', 'Links und rechts je vier Schlucke.'], ['Story', 'Ab in die Story', 'Die Runde macht ein hässliches Foto von dir und du postest es. Weigern kostet sechs Schlucke.']];
  const $ = s => A.sheet.querySelector(s), offen = () => A.sheet.open && A.sheet.classList.contains('rad');
  function start(list) { namen = list; dran = ''; stufe = 'wer'; winkel = Math.random() * VOLL; zeige(); }
  function zeige() {
    dreht = false; cancelAnimationFrame(lauf);
    A.open(`<button class="shut" data-do="close" aria-label="Schließen">${A.CROSS}</button><h2>Glücksrad</h2><div class="rad-feld"><canvas width="900" height="900"></canvas><img class="rad-rahmen" alt="" src="rad-rahmen.webp"><img class="rad-zeiger" alt="" src="rad-zeiger.webp"></div><div class="rad-text" aria-live="polite"></div><button class="go" data-do="rad" data-v="dreh"></button><button class="link" data-do="rad" data-v="neu">Andere Leute</button>`, 'game rad', 'rad');
    finger(); male();
  }
  function male() { rad(); text(); }
  function rad() {
    felder = stufe === 'wer' ? Array.from({ length: namen.length < 6 ? namen.length * (namen.length < 3 ? 3 : 2) : namen.length }, (_, i) => namen[i % namen.length]) : WAS.map(w => w[0]);
    const c = $('canvas'), x = c.getContext('2d'), R = 450, n = felder.length, w = VOLL / n; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 900, 900); x.translate(R, R);
    felder.forEach((t, i) => {
      const f = n % 5 === 1 && i === n - 1 ? 2 : i % 5, a = i * w - Math.PI / 2;
      x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a, a + w); x.closePath(); x.fillStyle = t === HART && stufe === 'was' ? '#140507' : FARBEN[f]; x.fill();
      x.save(); x.rotate(a + w / 2); const gross = Math.min(58, w * 150), kopf = stufe === 'wer' ? Math.min(54, w * 112) : 0;
      if (kopf) { const p = A.bild(t); x.save(); x.translate(R - 34 - kopf, 0); x.rotate(Math.PI / 2); x.beginPath(); x.arc(0, 0, kopf + 5, 0, VOLL); x.fillStyle = '#ffe2a0'; x.fill(); x.beginPath(); x.arc(0, 0, kopf, 0, VOLL); x.clip(); if (p.img) x.drawImage(p.img, -kopf, -kopf, kopf * 2, kopf * 2); else { x.fillStyle = p.farbe; x.fill(); x.fillStyle = '#000'; x.font = `700 ${kopf}px -apple-system,system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText([...t][0].toUpperCase(), 0, 3); } x.restore(); }
      x.fillStyle = t === HART && stufe === 'was' ? '#ffc83d' : INK[f]; x.textAlign = 'right'; x.textBaseline = 'middle'; let g = gross; const platz = R - 60 - kopf * 2 - 100; x.font = `400 ${g}px Siegerschrift`; const b = x.measureText(t).width; if (b > platz) x.font = `400 ${g *= platz / b}px Siegerschrift`; x.fillText(t, R - 50 - kopf * 2 - (kopf ? 6 : 0), 3); x.restore();
      x.beginPath(); x.moveTo(0, 0); x.lineTo(R * Math.cos(a), R * Math.sin(a)); x.strokeStyle = '#f0b84a'; x.lineWidth = 5; x.stroke();
    });
    const s = x.createRadialGradient(0, 0, R * .78, 0, 0, R); s.addColorStop(0, '#0000'); s.addColorStop(1, '#0007'); x.fillStyle = s; x.beginPath(); x.arc(0, 0, R, 0, VOLL); x.fill();
    for (let i = 0; i < n; i++) { const a = i * w - Math.PI / 2, px = (R - 22) * Math.cos(a), py = (R - 22) * Math.sin(a), g = x.createRadialGradient(px - 4, py - 5, 1, px, py, 13); g.addColorStop(0, '#fff6d0'); g.addColorStop(.5, '#e9a62e'); g.addColorStop(1, '#6b3a05'); x.fillStyle = g; x.beginPath(); x.arc(px, py, 12, 0, VOLL); x.fill(); }
    setze();
  }
  const setze = () => { const c = $('canvas'); if (c) c.style.transform = `rotate(${winkel}rad)`; };
  function text(fertig) {
    const t = $('.rad-text'), go = $('.go'), w = WAS[fertig]; t.className = `rad-text ${w ? 'da' : ''} ${w?.[0] === HART ? 'rad-hoechst' : ''}`;
    t.innerHTML = w ? `<small>${w[0] === HART ? 'Höchststrafe für ' : ''}${A.esc(dran)}</small><h3>${w[1]}</h3><p>${w[2]}</p>` : stufe === 'was' ? `<small>Es trifft</small><h3>${A.esc(dran)}</h3><p>Und jetzt: Was passiert?</p>` : `<h3>Wen trifft es?</h3><p>Dreh mit dem Finger oder mit dem Knopf.</p>`;
    go.textContent = w ? 'Nächste Runde' : stufe === 'was' ? 'Nochmal drehen' : 'Drehen'; go.dataset.v = w ? 'weiter' : 'dreh'; go.disabled = false;
  }
  function dreh(richtung = 1, kraft = 1) {
    if (dreht || !offen()) return; dreht = true; $('.go').disabled = true; $('.rad-feld').classList.add('an');
    const n = felder.length, w = VOLL / n, i = Math.floor(Math.random() * n), ziel = -(i + .5 + (Math.random() - .5) * .76) * w, mod = x => ((x % VOLL) + VOLL) % VOLL;
    const rest = richtung > 0 ? mod(ziel - winkel) : mod(ziel - winkel) - VOLL, weg = rest + richtung * VOLL * Math.round(3 + 2 * kraft), von = winkel, dauer = A.calm() ? 500 : 3600 + 1200 * kraft, t0 = performance.now();
    let feld = null;
    (function tick(jetzt) {
      if (!offen()) { dreht = false; return; }
      const k = Math.min(1, Math.max(0, (jetzt - t0) / dauer)); winkel = von + weg * (1 - (1 - k) ** 3.4); setze();
      const f = Math.floor(winkel / w); if (feld !== null && f !== feld) { A.ton('radtick'); if (!A.calm()) $('.rad-zeiger').animate([{ transform: `translateX(-50%) rotate(${richtung * -16}deg)` }, { transform: 'translateX(-50%)' }], { duration: 130 }); } feld = f;
      if (k < 1) { lauf = requestAnimationFrame(tick); return; }
      winkel = mod(winkel); dreht = false; $('.rad-feld').classList.remove('an'); A.ton('gong');
      if (stufe === 'was') { text(i); if (!A.calm()) { if (felder[i] === HART) $('.rad-feld').animate([0, -11, 10, -8, 7, -4, 0].map(d => ({ transform: `translateX(${d}px)` })), { duration: 520 }); else A.confetti(A.sheet); } } else { dran = felder[i]; stufe = 'was'; $('.go').disabled = true; text(); $('.go').disabled = true; setTimeout(() => { if (offen()) { winkel = Math.random() * VOLL; male(); $('.rad-feld').animate(A.calm() ? [] : [{ transform: 'scale(.94)', opacity: .5 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'ease-out' }); } }, 1300); }
    })(t0);
  }
  function finger() {
    const f = $('.rad-feld'), w = e => { const r = f.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); }; let alt = null, tempo = 0, zuletzt = 0;
    f.onpointerdown = e => { if (dreht || $('.go').disabled || $('.go').dataset.v !== 'dreh') return; f.setPointerCapture(e.pointerId); alt = w(e); tempo = 0; zuletzt = e.timeStamp; };
    f.onpointermove = e => { if (alt === null) return; let d = w(e) - alt; if (d > Math.PI) d -= VOLL; if (d < -Math.PI) d += VOLL; alt += d; winkel += d; tempo = tempo * .6 + .4 * d / Math.max(1, e.timeStamp - zuletzt) * 1000; zuletzt = e.timeStamp; setze(); };
    f.onpointerup = f.onpointercancel = e => { if (alt === null) return; alt = null; if (Math.abs(tempo) > 1.2 && e.timeStamp - zuletzt < 90) dreh(Math.sign(tempo), Math.min(1.6, Math.abs(tempo) / 9)); };
  }
  function play(was) { if (was === 'dreh') dreh(); else if (was === 'weiter') { stufe = 'wer'; dran = ''; male(); } else if (was === 'neu') A.waehlen(); }
  return { init(a) { A = a; A.sheet.addEventListener('close', () => { if (!A.sheet.classList.contains('rad')) return; A.sheet.className = ''; A.sheet.innerHTML = ''; }); }, start, play, neu: () => { if (offen() && !dreht) rad(); } };
})();
