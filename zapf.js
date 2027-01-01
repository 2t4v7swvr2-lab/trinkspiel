'use strict';
// Perfekt gezapft: Glas schräg halten, zapfen und genau am Strich stoppen.
// Alle Maße in Spielpunkten (Blatt 390 x 844), Gläser in Einheiten zu 100 Punkten, passend zu den 3D-Bildern.
const ZAPF = (() => {
  const PROFIL = {"stange":{"h":2.4,"ein":[[0.02,0.2],[0.33,0.263],[0.346,0.326],[0.347,0.389],[0.348,0.451],[0.349,0.514],[0.35,0.577],[0.35,0.64],[0.351,0.703],[0.351,0.766],[0.352,0.829],[0.352,0.891],[0.353,0.954],[0.353,1.017],[0.354,1.08],[0.354,1.143],[0.355,1.206],[0.356,1.269],[0.356,1.331],[0.357,1.394],[0.358,1.457],[0.358,1.52],[0.359,1.583],[0.36,1.646],[0.361,1.709],[0.361,1.771],[0.362,1.834],[0.363,1.897],[0.363,1.96],[0.364,2.023],[0.365,2.086],[0.365,2.149],[0.366,2.211],[0.367,2.274],[0.367,2.337],[0.368,2.4]],"ml":200,"strich":0.8},"tulpe":{"h":2.75,"ein":[[0.02,0.74],[0.169,0.797],[0.25,0.855],[0.305,0.912],[0.34,0.97],[0.371,1.027],[0.399,1.085],[0.423,1.142],[0.442,1.199],[0.456,1.257],[0.465,1.314],[0.473,1.372],[0.48,1.429],[0.485,1.487],[0.489,1.544],[0.49,1.601],[0.489,1.659],[0.487,1.716],[0.483,1.774],[0.479,1.831],[0.473,1.889],[0.467,1.946],[0.461,2.003],[0.456,2.061],[0.45,2.118],[0.445,2.176],[0.441,2.233],[0.436,2.291],[0.432,2.348],[0.428,2.405],[0.424,2.463],[0.42,2.52],[0.416,2.578],[0.412,2.635],[0.408,2.693],[0.404,2.75]],"ml":300,"strich":0.77},"weizen":{"h":3.1,"ein":[[0.02,0.24],[0.254,0.322],[0.266,0.403],[0.271,0.485],[0.274,0.567],[0.275,0.649],[0.276,0.73],[0.278,0.812],[0.28,0.894],[0.284,0.975],[0.291,1.057],[0.3,1.139],[0.31,1.221],[0.322,1.302],[0.335,1.384],[0.347,1.466],[0.36,1.547],[0.371,1.629],[0.381,1.711],[0.392,1.793],[0.403,1.874],[0.415,1.956],[0.426,2.038],[0.436,2.119],[0.444,2.201],[0.449,2.283],[0.45,2.365],[0.45,2.446],[0.449,2.528],[0.447,2.61],[0.445,2.691],[0.442,2.773],[0.435,2.855],[0.426,2.937],[0.416,3.018],[0.408,3.1]],"ml":500,"strich":0.78},"krug":{"h":2.2,"ein":[[0.02,0.2],[0.639,0.257],[0.665,0.314],[0.665,0.371],[0.665,0.429],[0.665,0.486],[0.665,0.543],[0.664,0.6],[0.664,0.657],[0.664,0.714],[0.663,0.771],[0.663,0.829],[0.663,0.886],[0.662,0.943],[0.662,1.0],[0.661,1.057],[0.661,1.114],[0.66,1.171],[0.66,1.229],[0.659,1.286],[0.659,1.343],[0.658,1.4],[0.657,1.457],[0.657,1.514],[0.656,1.571],[0.656,1.629],[0.655,1.686],[0.654,1.743],[0.654,1.8],[0.653,1.857],[0.653,1.914],[0.652,1.971],[0.651,2.029],[0.651,2.086],[0.65,2.143],[0.65,2.2]],"ml":1000,"strich":0.8}};
  const AUSLAUF = [240, 287], MUND = 325, TRESEN = 694, MAXT = Math.PI / 4, ZUG = 130, FOLGE = ['tulpe', 'stange', 'weizen', 'krug'];
  const klemm = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, weich = x => x * x * (3 - 2 * x);

  // ---- Flüssigkeit im schrägen Glas: der Spiegel bleibt waagerecht ----
  // Höhe über dem Glasrand-Mittelpunkt: (z - H) cos t - u sin t, u = nach rechts
  const fuellung = (g, t, c) => {                        // Rauminhalt unter der Höhe c
    const co = Math.cos(t), si = Math.sin(t); let v = 0;
    for (let i = 1; i < g.ein.length; i++) {
      const r = (g.ein[i][0] + g.ein[i - 1][0]) / 2, z = (g.ein[i][1] + g.ein[i - 1][1]) / 2, dz = g.ein[i][1] - g.ein[i - 1][1], q = (z - g.h) * co - c;
      if (si < .004) { v += Math.PI * r * r * dz * klemm(.5 - q / dz); continue; }
      const d = klemm(q / si / r, -1, 1); v += r * r * (Math.acos(d) - d * Math.sqrt(1 - d * d)) * dz;
    }
    return v;
  };
  const rand = (g, t) => -g.ein.at(-1)[0] * Math.sin(t);
  const spiegel = (g, t, v) => { let a = -g.h * 1.3, b = rand(g, t); for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (fuellung(g, t, m) < v) a = m; else b = m; } return (a + b) / 2; };
  for (const k in PROFIL) { const g = PROFIL[k]; g.name = k; g.zl = g.h * g.strich; g.ziel = fuellung(g, 0, g.zl - g.h); g.ganz = fuellung(g, 0, 0); }

  // ---- Regeln ----
  const dauer = n => Math.max(.75, 4.6 * .92 ** (n - 1));   // so lange braucht Glas n bis zum Strich
  class Glas {
    constructor(n) { this.n = n; this.g = PROFIL[FOLGE[(n - 1) % 4]]; this.bier = this.schaum = this.weg = this.wegs = this.ventil = 0; this.t = MAXT; this.fluss = this.g.ziel / dauer(n); this.auf = false; }
    schritt(dt) {
      for (; dt > 1e-6; dt -= .008) this.klein(Math.min(dt, .008));
    }
    klein(dt) {
      const g = this.g; this.ventil = klemm(this.ventil + (this.auf ? dt / .1 : -dt / .07));
      if (this.ventil) {
        const s = 1 - this.t / MAXT, fall = 1 - this.bier / g.ganz, dv = this.fluss * this.ventil * dt;
        this.bier += dv; this.schaum += dv * (.10 + .95 * s ** 1.3 * (.55 + .45 * fall));
      }
      this.schaum *= 1 - dt / 26;
      const platz = fuellung(g, this.t, rand(g, this.t)) * (1 + .05 * (1 - this.t / MAXT)); let zu = this.bier + this.schaum - platz;
      if (zu > 0) { const f = Math.min(zu, this.schaum); this.schaum -= f; this.wegs += f; zu -= f; this.bier -= zu; this.weg += zu; }
    }
    wertung() {
      const g = this.g, ab = this.bier / g.ziel - 1, a = Math.abs(ab), k = this.schaum / (g.ganz - g.ziel);
      let stufe = this.weg > g.ziel * .07 ? 0 : a <= .013 ? 3 : a <= .032 ? 2 : a <= .075 ? 1 : 0;
      const krone = k >= .4 && this.wegs < g.ziel * .05; if (stufe === 3 && !krone) stufe = 2;      // perfekt nur mit schöner Krone
      return { stufe, ml: Math.round(ab * g.ml), voll: this.weg > g.ziel * .07, krone: stufe > 0 && krone, schaum: krone ? '' : k < .4 ? 'Zu wenig Schaum' : 'Zu viel Schaum', k };
    }
  }
  const PUNKTE = [0, 100, 200, 300];

  // ---- Anzeige ----
  const bilder = {}, DATEIEN = ['griff', ...FOLGE.flatMap(n => ['leer', 'bier', 'schaum'].map(w => `${n}-${w}`))];
  const lade = () => Promise.all(DATEIEN.map(n => bilder[n] || new Promise((ok, nein) => { const i = new Image(); i.onload = () => { bilder[n] = i; ok(); }; i.onerror = nein; i.src = `zapf-${n}.webp?v=1`; })));
  const zahl = n => n.toLocaleString('de-DE'), HUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500l2 1.700 2.600-.6 1.100 2.400 2.600.6-.1 2.700 2 1.700-1.200 2.400 1.200 2.400-2 1.700.1 2.700-2.600.6-1.100 2.400-2.600-.6-2 1.700-2-1.700-2.600.6-1.100-2.400-2.600-.6.1-2.700-2-1.700L3.400 12 2.200 9.600l2-1.700-.1-2.700 2.600-.6 1.100-2.400 2.600.6z"/></svg>';
  let halt = false, fehlt = '', el, cv, cx, W, H, S, VX, lauf = 0, vor = 0, zu = null, opt, glas, teile = [], phase = 'start', seit = 0, punkte = 0, leben = 3, serie = 0, erg = null, griff = 0, finger = null, x0 = 0, t0 = 0, mx = 0, my = 0, gl = 0, platsch = 0, vt = 0;

  const $ = s => el.querySelector(s);
  const offen = o => {
    opt = o; el = document.createElement('div'); el.id = 'zg';
    el.innerHTML = `<div class="zg-buehne"><div class="zg-raum"></div><canvas></canvas>
      <div class="zg-kopf" hidden><b class="zg-stand">0</b><span class="zg-info"></span><span class="zg-leben" role="img"></span></div>
      <div class="zg-ruf" role="status"></div><p class="zg-tipp" hidden></p>
      <section class="zg-tafel zg-start"><h2>Perfekt gezapft</h2><ol class="zg-regeln"><li><b>Halten</b> öffnet den Hahn.</li><li><b>Nach rechts ziehen</b> richtet das Glas auf. Schräg gibt wenig Schaum, gerade gibt viel. Für „Perfekt“ brauchst du eine schöne Krone.</li><li><b>Loslassen</b>, wenn das Bier genau am Strich steht.</li></ol><button class="zg-los" disabled>Lädt …</button><h3>Rangliste</h3><ol class="zg-liste"></ol><p class="zg-netz" role="status"></p></section>
      <section class="zg-tafel zg-pause" hidden><h2>Pause</h2><button class="zg-los zg-weiter">Weiterzapfen</button><button class="zg-alt">Runde beenden</button></section>
      <section class="zg-tafel zg-ende" hidden><h2></h2><p class="zg-summe"></p><p class="zg-satz"></p><button class="zg-los">Noch eine Runde</button><h3>Rangliste</h3><ol class="zg-liste"></ol><p class="zg-netz" role="status"></p></section>
      <button class="zg-shut" aria-label="Spiel schließen"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>`;
    cv = $('canvas'); cx = cv.getContext('2d'); $('.zg-shut').onclick = () => { if (zurueck()) o.zu(); };
    $('.zg-start .zg-los').onclick = () => DATEIEN.every(n => bilder[n]) ? neu() : holen(); $('.zg-ende .zg-los').onclick = neu; $('.zg-weiter').onclick = weiter; $('.zg-alt').onclick = () => { halt = false; $('.zg-pause').hidden = true; schluss(); };
    const b = $('.zg-buehne'); b.onpointerdown = runter; b.onpointermove = zieh; b.onpointerup = b.onpointercancel = hoch; b.oncontextmenu = e => e.preventDefault();
    addEventListener('resize', mass); document.addEventListener('visibilitychange', weggelegt); addEventListener('keydown', taste); addEventListener('keyup', taste);
    phase = 'start'; glas = null; liste();
    halt = false; holen();
    requestAnimationFrame(() => { if (!el) return; mass(); vor = performance.now(); lauf = requestAnimationFrame(bildlauf); });
    return el;
  };
  const holen = () => {
    const k = $('.zg-start .zg-los'), hier = el; k.disabled = true; k.textContent = 'Lädt …'; fehlt = ''; liste();
    lade().then(() => { if (el === hier) { k.disabled = false; k.textContent = 'Anzapfen'; } }, () => { if (el === hier) { k.disabled = false; k.textContent = 'Noch mal versuchen'; fehlt = 'Keine Verbindung. Die Bilder konnten nicht laden.'; liste(); } });
  };
  // Mitten in der Runde wird erst pausiert. true heisst: das Blatt darf zu
  const spielt = () => phase !== 'start' && phase !== 'ende';
  const pause = () => { if (!spielt() || halt) return; halt = true; TON.strahl(0); if (phase === 'zapft' || phase === 'bereit') naechstes(glas.n); opt.merken(punkte); $('.zg-pause').hidden = false; };
  const weiter = () => { halt = false; vor = performance.now(); $('.zg-pause').hidden = true; };
  const zurueck = () => { if (!el || !spielt()) return true; pause(); return false; };
  const weg = () => { if (!el) return; if (spielt()) opt.merken(punkte); cancelAnimationFrame(lauf); lauf = 0; TON.strahl(0); removeEventListener('resize', mass); document.removeEventListener('visibilitychange', weggelegt); removeEventListener('keydown', taste); removeEventListener('keyup', taste); el = null; phase = 'start'; glas = null; halt = false; };
  const mass = () => { if (!el) return; const r = $('.zg-buehne'), d = Math.min(devicePixelRatio || 1, 2); W = r.clientWidth; H = r.clientHeight; if (!H) return; S = H / 844; VX = W / 2 / S - 195; if (W / S < 400) VX = W / S - 395; cv.width = W * d; cv.height = H * d; cx.setTransform(d * S, 0, 0, d * S, d * S * VX, 0); const b = $('.zg-raum').style; b.width = 560 * S + 'px'; b.left = (VX - 85) * S + 'px'; };
  const liste = () => {
    if (!el) return []; const l = opt.leute(), wo = phase === 'start' ? '.zg-start ' : '.zg-ende ';
    for (const o of el.querySelectorAll('.zg-liste')) if (!o.closest(wo)) o.textContent = '';      // nur die sichtbare Liste, sonst gibt es Profilbilder doppelt
    $(wo + '.zg-liste').innerHTML = l.map((p, i) => `<li${p.me ? ' class="zg-ich"' : ''}><span>${p.points ? i + 1 : ''}</span>${p.disc}<b>${p.html}</b><em${p.points ? '' : ' class="zg-nie"'}>${p.points ? zahl(p.points) : 'noch nicht dabei'}</em></li>`).join('');
    $(wo + '.zg-netz').textContent = fehlt || opt.netz();
    return l;
  };

  const neu = () => { punkte = serie = 0; leben = 3; for (const s of el.querySelectorAll('.zg-tafel')) s.hidden = true; $('.zg-kopf').hidden = false; teile = []; naechstes(1); };
  const naechstes = n => { glas = new Glas(n); glas.blasen = Array.from({ length: 16 }, () => [Math.random(), Math.random(), .4 + Math.random() * .6]); glas.lauf = []; erg = null; finger = null; wechsel('rein'); kopf(); };
  const wechsel = p => { phase = p; seit = 0; tipp(); };
  const tipp = () => { const t = $('.zg-tipp'), n = glas?.n || 9, x = phase === 'bereit' ? (n < 3 ? 'Halten zum Zapfen' : '') : phase === 'zapft' && n < 3 && glas.t > MAXT * .5 && glas.bier > glas.g.ziel * .3 ? 'Nach rechts ziehen: Glas aufrichten' : phase === 'zapft' && n < 3 && glas.bier > glas.g.ziel * .82 ? 'Am Strich loslassen' : ''; t.hidden = !x; if (x && t.textContent !== x) t.textContent = x; };
  const kopf = () => {
    $('.zg-stand').textContent = zahl(punkte); const ml = glas.g.ml;
    $('.zg-info').textContent = `Glas ${glas.n} · ${ml === 1000 ? '1 Liter' : (ml / 1000).toLocaleString('de-DE') + ' Liter'}`;
    const l = $('.zg-leben'); l.innerHTML = [0, 1, 2].map(i => `<i${i < leben ? '' : ' class="zg-aus"'}>${HUT}</i>`).join(''); l.setAttribute('aria-label', `Noch ${leben} Versuche`);
  };

  // ---- Bedienung: ein Finger hält und zieht ----
  const auf = (x, t) => { if (halt || phase !== 'bereit') return; finger = 1; x0 = x; t0 = glas.t; glas.auf = true; wechsel('zapft'); vor = Math.min(vor, t); TON.play('zapfhahn'); };
  const ab = t => {
    if (phase !== 'zapft') return; const dt = klemm((t - vor) / 1000, 0, .1); glas.schritt(dt); if (t > vor) vor = t; finger = null; glas.auf = false; TON.play('zapfhahn');
    wechsel(glas.bier < glas.g.ziel * .45 ? 'bereit' : 'setz'); vt = glas.t;
  };
  const runter = e => { if (halt || e.target.closest('button,.zg-tafel') || finger !== null) return; e.preventDefault(); if (phase === 'wert' && seit > .35) { seit = 9; return; } auf(e.clientX, e.timeStamp); if (phase === 'zapft') { finger = e.pointerId; try { $('.zg-buehne').setPointerCapture(finger); } catch {} } };
  const zieh = e => { if (phase !== 'zapft' || e.pointerId !== finger) return; glas.zielt = klemm(t0 - (e.clientX - x0) / S / ZUG * MAXT, 0, MAXT); if (glas.zielt === MAXT) { x0 = e.clientX; t0 = MAXT; } if (!glas.zielt) { x0 = e.clientX; t0 = 0; } };
  const hoch = e => { if (e.pointerId === finger) ab(e.timeStamp); };
  const taste = e => { if (e.repeat && e.code === 'Space') return e.preventDefault(); if (e.code === 'Space' && phase !== 'start' && phase !== 'ende') { e.preventDefault(); e.type === 'keydown' ? auf(0, e.timeStamp) : ab(e.timeStamp); } if (e.type === 'keydown' && phase === 'zapft' && /Arrow(Left|Right)/.test(e.code)) glas.zielt = klemm((glas.zielt ?? glas.t) + (e.code === 'ArrowLeft' ? .12 : -.12), 0, MAXT); };
  const weggelegt = () => { if (!document.hidden) { vor = performance.now(); return; } TON.strahl(0); pause(); };   // Anruf mitten im Glas: Pause, danach dasselbe Glas noch einmal

  const werten = () => {
    erg = glas.wertung(); const f = erg.stufe === 3 ? Math.min(5, ++serie) : 1; if (erg.stufe < 3) serie = 0;
    erg.plus = PUNKTE[erg.stufe] * f + (erg.krone ? 50 : 0); punkte += erg.plus; if (!erg.stufe) leben--; erg.zurueck = erg.stufe === 3 && serie % 5 === 0 && leben < 3; if (erg.zurueck) leben++;
    const wort = ['', 'Gut', 'Sehr gut', 'Perfekt!'][erg.stufe] || (erg.voll ? 'Übergelaufen' : erg.ml > 0 ? 'Zu viel' : 'Zu wenig'), ml = erg.ml ? `${Math.abs(erg.ml)} ml ${erg.ml > 0 ? 'drüber' : 'drunter'}` : 'Genau am Strich';
    const r = $('.zg-ruf'); r.className = 'zg-ruf zg-da zg-s' + erg.stufe; r.innerHTML = `<b>${wort}</b><span>${ml}</span>${erg.plus ? `<em>+${zahl(erg.plus)}</em>` : ''}${f > 1 ? `<i>${f}x Serie</i>` : ''}${erg.stufe ? `<i>${erg.schaum || 'Schöne Krone'}</i>` : ''}${erg.zurueck ? '<i>Ein Versuch zurück</i>' : ''}`;
    kopf(); TON.play(['zapffehl', 'zapfgut', 'zapfgut', 'zapfperfekt'][erg.stufe]);
    if (erg.stufe === 3) for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3, v = 60 + Math.random() * 190; teile.push({ x: mx, y: TRESEN - glas.g.zl * 100, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 1.5 + Math.random() * 3, l: .9, f: '#ffd76a' }); }
  };
  const schluss = () => {
    wechsel('ende'); TON.strahl(0); $('.zg-ruf').className = 'zg-ruf'; const alt = opt.best(), rekord = punkte > alt; if (punkte) opt.melden(punkte); const l = liste(), platz = l.findIndex(p => p.me), vorne = l[platz - 1], n = glas.n - (erg ? 0 : 1);
    $('.zg-kopf').hidden = true; $('.zg-ende h2').textContent = rekord ? 'Neuer Rekord' : 'Fass leer'; $('.zg-summe').textContent = zahl(punkte);
    $('.zg-satz').textContent = `${n} ${n === 1 ? 'Glas' : 'Gläser'} gezapft. ` + (rekord && vorne ? `Noch ${zahl(vorne.points - punkte + 1)} Punkte bis ${vorne.name}.` : rekord ? 'Du führst die Rangliste an.' : alt ? `Dein Rekord steht bei ${zahl(alt)}.` : '');
    const e = $('.zg-ende'); e.hidden = false; e.scrollTop = 0; TON.play(rekord ? 'dartsieg' : 'zapffehl');
  };

  const bildlauf = jetzt => {
    if (!el) return; lauf = requestAnimationFrame(bildlauf); let dt = klemm((jetzt - vor) / 1000, 0, .1); vor = Math.max(vor, jetzt); if (halt) return malen(); seit += dt;
    if (glas && phase !== 'ende') {
      const g = glas.g;
      if (phase === 'zapft' && glas.zielt !== undefined) glas.t += (glas.zielt - glas.t) * (1 - Math.exp(-dt * 22));
      const w0 = glas.weg + glas.wegs; glas.schritt(dt); const w = glas.weg + glas.wegs - w0;
      if (phase === 'rein' && seit > .55) wechsel('bereit');
      if (phase === 'bereit' && glas.zielt !== undefined) { glas.t += (MAXT - glas.t) * (1 - Math.exp(-dt * 10)); glas.zielt = undefined; }
      if (phase === 'zapft') { tipp(); if (glas.weg > g.ziel * .07) { glas.auf = false; finger = null; vt = glas.t; wechsel('setz'); } }
      if (phase === 'setz') { const q = weich(klemm(seit / .42)); glas.t = vt * (1 - q); if (seit - dt < .42 && seit >= .42) TON.play('zapfstell'); if (seit > .62) { wechsel('wert'); werten(); } }
      if (phase === 'wert' && seit > 1.55) { $('.zg-ruf').className = 'zg-ruf'; wechsel('raus'); }
      if (phase === 'raus' && seit > .42) { if (leben > 0) naechstes(glas.n + 1); else schluss(); }
      // Lage: Mund unter dem Hahn, beim Abstellen bis auf die Tropfschale
      const unten = phase === 'setz' ? weich(klemm(seit / .42)) : /wert|raus/.test(phase) ? 1 : 0, rein = phase === 'rein' ? 1 - weich(klemm(seit / .5)) : 0, raus = phase === 'raus' ? klemm(seit / .4) ** 2 : 0;
      mx = AUSLAUF[0] - rein * 420 + raus * 330; my = MUND + (TRESEN - g.h * 100 - MUND) * unten;
      if (w > g.ziel * 1e-5) { platsch -= dt; if (platsch < 0) { platsch = .2; TON.play('zapfplatsch'); } const s = glas.t > .12 ? 1 : 0, r = g.ein.at(-1)[0] * 100; for (let i = 0; i < 2; i++) { const q = s || Math.random() < .5 ? 1 : -1; teile.push({ x: mx + q * (r * Math.cos(glas.t) + 3), y: my + q * r * Math.sin(glas.t), vx: q * (8 + Math.random() * 26), vy: 20 + Math.random() * 40, r: 2 + Math.random() * 4, l: 1.2, f: glas.schaum > g.ziel * .02 ? '#fff3d8' : '#f2a21c' }); } }
      TON.strahl(glas.ventil * (phase === 'zapft' || phase === 'setz' ? 1 : 0), klemm(glas.bier / g.ganz));
    }
    griff += ((glas?.auf ? 1 : 0) - griff) * (1 - Math.exp(-dt * 24)); gl += dt;
    for (const p of teile) { p.l -= dt; p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } teile = teile.filter(p => p.l > 0 && p.y < TRESEN + 6);
    malen();
  };

  // ---- Zeichnen ----
  const clip = (f, m) => { cx.save(); cx.beginPath(); f(); cx.clip(); m(); cx.restore(); };
  const malen = () => {
    cx.clearRect(-VX - 5, 0, W / S + 10, 844);
    if (bilder.griff) { cx.save(); cx.translate(281.7, 215.4); cx.rotate(-.66 * griff); cx.drawImage(bilder.griff, -40, -125, 80, 140); cx.restore(); }
    if (glas && phase !== 'ende' && bilder.griff) glasmalen();
    for (const p of teile) { cx.globalAlpha = klemm(p.l * 3); cx.fillStyle = p.f; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); } cx.globalAlpha = 1;
  };
  const glasmalen = () => {
    const g = glas.g, t = glas.t, co = Math.cos(t), si = Math.sin(t), ort = (u, z) => [mx + (u * co + (z - g.h) * si) * 100, my - ((z - g.h) * co - u * si) * 100];
    const bild = w => { cx.save(); cx.translate(mx, my); cx.rotate(t); cx.drawImage(bilder[`${g.name}-${w}`], -150, (g.h / 2 - 1.8) * 100 * .9945 + 0, 300, 360); cx.restore(); };
    const cb = spiegel(g, t, glas.bier), cs = spiegel(g, t, glas.bier + glas.schaum), yb = my - cb * 100, dom = t < .2 ? klemm((glas.bier + glas.schaum - g.ganz * .97) / (g.ganz * .08)) * (1 - t / .2) : 0, ys = my - cs * 100;
    const P = [...g.ein.map(([r, z]) => ort(-r, z)).reverse(), ...g.ein.map(([r, z]) => ort(r, z))];   // Innenwand als Linienzug: links runter, rechts rauf
    const breit = y => { const x = []; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i]; if ((b - y) * (d - y) <= 0 && b !== d) x.push(a + (c - a) * (y - b) / (d - b)); } return x.length > 1 ? [Math.min(...x), Math.max(...x)] : null; };
    const innen = () => { P.forEach((p, i) => i ? cx.lineTo(...p) : cx.moveTo(...p)); cx.closePath(); }, tief = (x, r) => Math.min(r, 74) * .1;
    const unter = (y, b) => { const a = mx - 420, e = mx + 420; cx.moveTo(a, y); if (b) { const r = (b[1] - b[0]) / 2, m = (b[0] + b[1]) / 2; cx.lineTo(b[0] - 9, y); cx.ellipse(m, y, r + 9, tief(0, r), 0, Math.PI, 0, true); } cx.lineTo(e, y); cx.lineTo(e, 900); cx.lineTo(a, 900); cx.closePath(); };
    // Schatten auf der Schale
    const nah = klemm(1 - (TRESEN - my - g.h * 100) / 120) * (1 - t / MAXT); if (nah > 0) { cx.fillStyle = `rgba(5,3,8,${.5 * nah})`; cx.beginPath(); cx.ellipse(mx, TRESEN - 3, 58 + (g.name === 'krug' ? 30 : 0), 9, 0, 0, 7); cx.fill(); }
    const bb = breit(yb), bs = breit(ys), da = glas.bier > g.ziel * .002;
    // Strahl
    const sx = AUSLAUF[0], v = glas.ventil; let land = null;
    if (v > .02) {
      let ly = ys; for (let i = P.length - 1; i > P.length / 2; i--) { const [a, b] = P[i], [c, d] = P[i - 1]; if ((a - sx) * (c - sx) <= 0 && a !== c) { const y = b + (d - b) * (sx - a) / (c - a); if (y < ys) { ly = y; land = i - 1; } break; } }
      glas.ly = ly;
    }
    if (!da) bild('leer'); else clip(() => { cx.rect(mx - 420, -300, 840, 1300); unter(ys, bs); }, () => 0);
    if (da) { cx.save(); cx.beginPath(); cx.rect(mx - 420, -300, 840, 1300); unter(ys, bs); cx.clip('evenodd'); bild('leer'); cx.restore(); }
    if (v > .02) {
      const b = 4.6 * v, g1 = cx.createLinearGradient(sx - b, 0, sx + b, 0); for (const [s, f] of [[0, '#b86a06'], [.3, '#ffcf5c'], [.55, '#f5a61d'], [1, '#a85c04']]) g1.addColorStop(s, f);
      cx.fillStyle = g1; cx.beginPath(); cx.moveTo(sx - b, AUSLAUF[1]); const ly = glas.ly, L = ly - AUSLAUF[1]; for (let i = 1; i <= 8; i++) cx.lineTo(sx - b * (1 - .28 * i / 8) + Math.sin(gl * 31 + i * 1.7) * .5, AUSLAUF[1] + L * i / 8); for (let i = 8; i >= 0; i--) cx.lineTo(sx + b * (1 - .28 * i / 8) + Math.sin(gl * 27 + i * 1.9) * .5, AUSLAUF[1] + L * i / 8); cx.fill();
      if (land) { cx.strokeStyle = '#f5ac2a'; cx.lineWidth = 6.5 * v; cx.lineCap = cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(sx - 1, ly); for (let i = land; i > P.length / 2; i--) { if (P[i][1] > ys + 6) break; cx.lineTo(P[i][0] - 2.5 * si - 1, P[i][1] - 2.5 * co); } cx.stroke(); cx.strokeStyle = '#ffe09a90'; cx.lineWidth = 1.6; cx.stroke(); }
    }
    if (da) {
      const E = (b, y, f) => { if (!b) return; const r = (b[1] - b[0]) / 2; cx.fillStyle = f; cx.beginPath(); cx.ellipse((b[0] + b[1]) / 2, y, r, tief(0, r), 0, 0, 7); cx.fill(); };
      if (ys < yb - .5) {
        clip(() => unter(ys, bs), () => { bild('schaum'); clip(innen, () => { for (const [a, q, r] of glas.blasen) for (let k = 0; k < 4; k++) { const x = P[0][0] + ((a + k * .31) % 1) * 200 - 60, y = ys + (yb - ys) * ((q + k * .27) % 1); cx.fillStyle = k % 2 ? '#fffdf4b0' : '#c9a86a38'; cx.beginPath(); cx.arc(x + Math.sin(gl + k) * 1.5, y, r * 2.2, 0, 7); cx.fill(); } }); });
        E(bs, ys, '#fff6e2');
        if (bs) { const r = (bs[1] - bs[0]) / 2, m = (bs[0] + bs[1]) / 2; clip(() => { dom > 0 ? cx.rect(m - r - 30, ys - 60, 2 * r + 60, 64 + tief(0, r)) : innen(); }, () => { for (let i = 0; i < 13; i++) { const q = i / 12 * 2 - 1, k = Math.sqrt(1 - q * q * .9); cx.fillStyle = i % 2 ? '#fffaf0' : '#fbf2dd'; cx.beginPath(); cx.ellipse(m + q * (r - 3), ys - dom * 13 * k + (i % 3 - 1) * 1.2, 7 + 4 * dom + (i * 7 % 4), 3.5 + dom * 10 * k, 0, 0, 7); cx.fill(); } }); }
      } else E(bb, yb, '#ffd27a');
      if (bb) clip(() => unter(yb, bb), () => {
        bild('bier');
        clip(innen, () => { if (v > .05) { const r = 10 + 16 * (1 - t / MAXT), d = (20 + 70 * (1 - t / MAXT)) * v; for (let i = 0; i < 14; i++) { const q = (i / 14 + gl * 1.3) % 1, a = Math.sin(i * 7.3 + gl * 5); cx.fillStyle = `rgba(255,240,205,${.34 * (1 - q)})`; cx.beginPath(); cx.arc((land ? bb[1] - 14 : sx) + a * r * (.4 + q), yb + q * d, 4 + 7 * q, 0, 7); cx.fill(); } }
          cx.fillStyle = '#fff2c8c8'; for (const [a, q, r] of glas.blasen) { const k = (q + gl * .22 * r) % 1; cx.beginPath(); cx.arc(bb[0] + 8 + a * (bb[1] - bb[0] - 16) + Math.sin(gl * 3 + a * 9) * 1.5, 0 + yb + 8 + (1 - k) * 190, r * 1.5, 0, 7); cx.fill(); } });
      });
    }
    // Eichstrich: dreht sich mit dem Glas
    const r = g.ein.reduce((m, p) => Math.abs(p[1] - g.zl) < Math.abs(m[1] - g.zl) ? p : m)[0], lb = phase === 'wert' && erg ? ['#ff6a55', '#fff', '#ffe08a', '#ffd23c'][erg.stufe] : '#fff';
    cx.save(); cx.translate(mx, my); cx.rotate(t); const yl = (g.h - g.zl) * 100; cx.lineCap = 'round';
    for (const [f, w] of [['#0a1a4acc', 4.6], [lb, 2.4]]) { cx.strokeStyle = f; cx.lineWidth = w; cx.beginPath(); cx.ellipse(0, yl, r * 100 + 2, r * 10, 0, .12, Math.PI - .12); cx.stroke(); }
    const qx = g.name === 'krug' ? 92 : r * 100 + 14; cx.fillStyle = lb; cx.strokeStyle = '#0a1a4acc'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(qx - 6, yl); cx.lineTo(qx + 6, yl - 7); cx.lineTo(qx + 6, yl + 7); cx.closePath(); cx.stroke(); cx.fill(); cx.restore();
  };
  return { offen, weg, liste, zurueck, get stand() { return { phase, punkte, leben, glas, erg, serie, halt }; } };
})();
