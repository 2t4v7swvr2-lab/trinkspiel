'use strict';
// Geräusche der Spiele, auf dem Handy selbst erzeugt (Web Audio), ohne Dateien und fremde Rechte.
// Jede Funktion bekommt den AudioContext, den Ausgang und die Startzeit.
const GERAEUSCH = (() => {
  const puffer = new WeakMap();
  const noise = c => { let b = puffer.get(c); if (!b) { b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; puffer.set(c, b); } const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s; };
  const gain = (c, out) => { const g = c.createGain(); g.gain.value = 0; g.connect(out); return g; };
  // Lautstärke über die Zeit: [[Sekunde, Wert], …], beginnt und endet still
  const env = (g, t, pts) => { g.gain.setValueAtTime(0, t); for (const [s, v] of pts) g.gain.linearRampToValueAtTime(v, t + s); };
  const hiss = (c, out, t, len, type, freq, q, pts) => { const n = noise(c), f = c.createBiquadFilter(), g = gain(c, out); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; n.connect(f).connect(g); env(g, t, pts); n.start(t, Math.random()); n.stop(t + len); return f; };
  const tone = (c, out, t, len, type, from, to, pts) => { const o = c.createOscillator(), g = gain(c, out); o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(g); env(g, t, pts); o.start(t); o.stop(t + len); return o; };
  return {
    // Gambeln: Chip, Karte, Karte umdrehen, Klopfen, Kugel rollt, Kugel klackt, Hebel, Walzen, Walze stoppt, Spannung, Zahl, Gewinn, Jackpot, verloren, Kasse
    gbchip(c, out, t) { for (const [d, h, v] of [[0, 2600, .3], [.035, 3300, .2], [.08, 2900, .12]]) { tone(c, out, t + d, .06, 'triangle', h, h * .9, [[.001, v], [.055, 0]]); hiss(c, out, t + d, .02, 'highpass', 4200, .8, [[.001, v * .8], [.018, 0]]); } },
    gbkarte(c, out, t) { const f = hiss(c, out, t, .13, 'bandpass', 1500, .9, [[.02, .4], [.07, .25], [.12, 0]]); f.frequency.exponentialRampToValueAtTime(4200, t + .1); },
    gbflip(c, out, t) { hiss(c, out, t, .05, 'bandpass', 2600, 1.2, [[.004, .5], [.045, 0]]); tone(c, out, t + .02, .06, 'triangle', 420, 260, [[.003, .22], [.055, 0]]); },
    gbklopf(c, out, t) { for (const d of [0, .13]) { tone(c, out, t + d, .12, 'sine', 190, 95, [[.003, .6], [.11, 0]]); hiss(c, out, t + d, .03, 'lowpass', 900, .8, [[.002, .5], [.028, 0]]); } },
    gbroll(c, out, t) { const f = hiss(c, out, t, 5.9, 'bandpass', 2100, 3.2, [[.15, .34], [3, .24], [4.4, .13], [5.8, 0]]); f.frequency.linearRampToValueAtTime(760, t + 5.6); hiss(c, out, t, 5.9, 'lowpass', 240, 1, [[.2, .3], [4, .18], [5.8, 0]]); },
    gbklack(c, out, t) { tone(c, out, t, .05, 'triangle', 2500 + Math.random() * 700, 2100, [[.001, .42], [.045, 0]]); hiss(c, out, t, .02, 'highpass', 3600, .8, [[.001, .5], [.018, 0]]); },
    gbhebel(c, out, t) { for (let i = 0; i < 5; i++) hiss(c, out, t + i * .035, .025, 'bandpass', 1300 + i * 160, 4, [[.002, .6], [.022, 0]]); tone(c, out, t + .19, .2, 'sine', 160, 60, [[.004, .8], [.19, 0]]); },
    gbwalze(c, out, t) { for (let i = 0; i < 20; i++) tone(c, out, t + i * .055, .03, 'square', 620 + (i % 4) * 90, 560, [[.002, .05], [.027, 0]]); },
    gbstop(c, out, t) { tone(c, out, t, .16, 'sine', 230, 80, [[.003, .8], [.15, 0]]); tone(c, out, t, .07, 'triangle', 1500, 1200, [[.002, .25], [.065, 0]]); },
    gbspannung(c, out, t) { for (let i = 0; i < 12; i++) tone(c, out, t + i * .11, .1, 'triangle', 380 * 1.06 ** i, 380 * 1.06 ** i, [[.006, .14 + i * .008], [.095, 0]]); },
    gbzahl(c, out, t) { for (const [d, h] of [[0, 880], [.1, 1319]]) tone(c, out, t + d, .5, 'sine', h, h, [[.004, .3], [.48, 0]]); },
    gbgewinn(c, out, t) { [523, 659, 784, 1047, 1319, 1568].forEach((h, i) => tone(c, out, t + i * .075, .5, 'triangle', h, h, [[.006, .24], [.48, 0]])); for (let i = 0; i < 12; i++) tone(c, out, t + .35 + i * .055, .08, 'triangle', 2500 + Math.random() * 1300, 2300, [[.001, .15], [.075, 0]]); },
    gbjackpot(c, out, t) { for (let r = 0; r < 3; r++) [523, 659, 784, 1047, 1319].forEach((h, i) => tone(c, out, t + r * .5 + i * .09, .4, 'sawtooth', h * 1.122 ** r, h * 1.122 ** r, [[.008, .13], [.38, 0]])); for (let i = 0; i < 44; i++) tone(c, out, t + .3 + i * .055, .08, 'triangle', 2300 + Math.random() * 1700, 2200, [[.001, .15], [.075, 0]]); hiss(c, out, t + .4, 2.3, 'bandpass', 1300, .5, [[.4, .4], [1.6, .3], [2.25, 0]]); },
    gbaus(c, out, t) { for (const [d, h] of [[0, 330], [.16, 277], [.32, 220]]) tone(c, out, t + d, .28, 'triangle', h, h * .97, [[.01, .24], [.27, 0]]); },
    gbkauf(c, out, t) { hiss(c, out, t, .09, 'bandpass', 900, 1, [[.004, .7], [.085, 0]]); for (const [d, h] of [[.09, 2093], [.13, 2637], [.13, 3136]]) tone(c, out, t + d, .7, 'sine', h, h, [[.003, .22], [.68, 0]]); },
    // Dart: Pfeil nehmen, werfen, stecken, Mauer, guter Treffer, 180, überworfen, Pfeile ziehen, Sieg
    dartnimm(c, out, t) { tone(c, out, t, .05, 'triangle', 2100, 1700, [[.003, .10], [.045, 0]]); },
    dartziel(c, out, t) { tone(c, out, t, .09, 'sine', 1250, 1650, [[.004, .16], [.08, 0]]); },
    dartwurf(c, out, t) { const f = hiss(c, out, t, .32, 'bandpass', 700, 1.2, [[.08, .22], [.22, .16], [.31, 0]]); f.frequency.exponentialRampToValueAtTime(2600, t + .3); },
    dartsteck(c, out, t) { hiss(c, out, t, .06, 'lowpass', 1900, .8, [[.002, 1], [.02, .3], [.055, 0]]); tone(c, out, t, .16, 'sine', 210, 85, [[.003, .9], [.05, .4], [.15, 0]]); tone(c, out, t + .01, .2, 'triangle', 92, 88, [[.01, .3], [.19, 0]]); },
    dartwand(c, out, t) { for (const [d, v] of [[0, .5], [.34, .22], [.43, .12]]) { tone(c, out, t + d, .12, 'triangle', 3100, 2700, [[.002, v * .6], [.11, 0]]); hiss(c, out, t + d, .05, 'highpass', 2600, .8, [[.002, v], [.045, 0]]); } },
    dartgut(c, out, t) { t += .09; for (const [d, h] of [[0, 1319], [.08, 1760]]) tone(c, out, t + d, .4, 'sine', h, h, [[.004, .3], [.39, 0]]); },
    darthundert(c, out, t) { [523, 659, 784, 1047, 1319].forEach((h, i) => { tone(c, out, t + i * .09, .9 - i * .09, 'sawtooth', h, h, [[.01, .13], [.4, .09], [.85 - i * .09, 0]]); }); hiss(c, out, t + .3, 1.6, 'bandpass', 1300, .5, [[.3, .5], [.9, .4], [1.55, 0]]); },
    dartaus(c, out, t) { for (const [d, h] of [[0, 233], [.2, 185]]) tone(c, out, t + d, .3, 'sawtooth', h, h * .94, [[.01, .2], [.28, 0]]); },
    dartzieh(c, out, t) { for (let i = 0; i < 3; i++) hiss(c, out, t + i * .06, .05, 'bandpass', 1500 + i * 250, 2, [[.005, .3], [.045, 0]]); },
    dartsieg(c, out, t) { for (const [d, h, l] of [[0, 523, .12], [.14, 659, .12], [.28, 784, .12], [.42, 1047, .6]]) for (const q of [1, 1.26]) tone(c, out, t + d, l, 'triangle', h * q, h * q, [[.01, .24], [l - .02, 0]]); hiss(c, out, t + .5, 1.9, 'bandpass', 1200, .5, [[.3, .5], [1.1, .35], [1.85, 0]]); },
    // Barkeeper: Gast kommt (Türglöckchen), Glas nehmen, schieben, abstellen, Trinkgeld, Scherben, Glocke, Ärger
    barkommt(c, out, t) { for (const [d, h] of [[0, 1568], [.07, 2093]]) tone(c, out, t + d, .22, 'sine', h, h, [[.003, .07], [.2, 0]]); },
    barnimm(c, out, t) { tone(c, out, t, .09, 'sine', 2350, 2300, [[.002, .12], [.08, 0]]); tone(c, out, t, .04, 'triangle', 700, 500, [[.002, .15], [.035, 0]]); },
    barwurf(c, out, t) { hiss(c, out, t, .36, 'bandpass', 520, 1.3, [[.03, .42], [.24, .26], [.35, 0]]).frequency.exponentialRampToValueAtTime(1500, t + .34); },
    barstell(c, out, t) { tone(c, out, t, .09, 'triangle', 300, 150, [[.002, .6], [.08, 0]]); tone(c, out, t, .3, 'sine', 1975, 1965, [[.003, .16], [.28, 0]]); },
    barkasse(c, out, t) { tone(c, out, t, .09, 'triangle', 300, 150, [[.002, .5], [.08, 0]]); for (const [d, h] of [[.03, 1319], [.11, 1760]]) tone(c, out, t + d, .34, 'triangle', h, h, [[.003, .24], [.32, 0]]); for (let i = 0; i < 4; i++) tone(c, out, t + .2 + i * .055, .09, 'sine', 3100 + Math.random() * 1500, 3000, [[.002, .09], [.08, 0]]); },
    bargold(c, out, t) { [1047, 1319, 1568, 2093].forEach((h, i) => tone(c, out, t + i * .07, .4, 'triangle', h, h, [[.004, .26], [.38, 0]])); for (let i = 0; i < 9; i++) tone(c, out, t + .28 + i * .05, .1, 'sine', 3000 + Math.random() * 1800, 3000, [[.002, .09], [.09, 0]]); },
    barfalsch(c, out, t) { for (const [d, h] of [[0, 196], [.14, 155]]) tone(c, out, t + d, .17, 'sawtooth', h, h * .95, [[.006, .22], [.16, 0]]); for (let i = 0; i < 5; i++) tone(c, out, t + i * .03, .12, 'triangle', 2300 + Math.random() * 2400, 2200, [[.002, .09], [.11, 0]]); },
    barscherben(c, out, t) { hiss(c, out, t, .2, 'highpass', 3200, .8, [[.002, .6], [.18, 0]]); for (let i = 0; i < 11; i++) tone(c, out, t + Math.random() * .3, .14, 'triangle', 2200 + Math.random() * 3800, 2100, [[.002, .11], [.13, 0]]); },
    barsauer(c, out, t) { tone(c, out, t, .2, 'sine', 120, 55, [[.003, .9], [.18, 0]]); [330, 277, 220].forEach((h, i) => tone(c, out, t + .06 + i * .13, .2, 'sawtooth', h, h * .93, [[.01, .16], [.18, 0]])); },
    barmurrt(c, out, t) { for (const d of [0, .12]) tone(c, out, t + d, .08, 'square', 415, 400, [[.004, .07], [.07, 0]]); },
    baranders(c, out, t) { tone(c, out, t, .16, 'sine', 620, 380, [[.01, .22], [.15, 0]]); tone(c, out, t + .17, .18, 'sine', 420, 820, [[.01, .24], [.17, 0]]); },
    barfaktor(c, out, t) { [784, 988, 1175, 1568].forEach((h, i) => tone(c, out, t + i * .06, .22, 'triangle', h, h, [[.004, .28], [.2, 0]])); },
    barbereit(c, out, t) { for (const d of [0, .18]) tone(c, out, t + d, .6, 'sine', 2093, 2093, [[.003, .2], [.58, 0]]); },
    barglocke(c, out, t) { for (const d of [0, .2, .4]) for (const [m, v] of [[1, .3], [2.76, .12], [5.4, .05]]) tone(c, out, t + d, 1, 'sine', 1480 * m, 1478 * m, [[.002, v], [.3, v * .4], [.97, 0]]); hiss(c, out, t + .45, 1.4, 'bandpass', 1250, .5, [[.25, .45], [.8, .32], [1.35, 0]]); },
    barrunde(c, out, t) { for (const [d, h, l] of [[0, 523, .1], [.11, 659, .1], [.22, 784, .1], [.33, 1047, .35]]) for (const q of [1, 1.5]) tone(c, out, t + d, l, 'triangle', h * q, h * q, [[.008, .2], [l - .02, 0]]); },
    barende(c, out, t) { for (const [d, h] of [[0, 784], [.2, 659], [.4, 523], [.62, 392]]) { tone(c, out, t + d, .5, 'triangle', h, h, [[.008, .3], [.48, 0]]); tone(c, out, t + d, .5, 'sine', h / 2, h / 2, [[.008, .25], [.48, 0]]); } },
    // Perfekt gezapft: Glas abstellen, guter Strich, perfekter Strich, daneben, übergelaufen
    zapfstell(c, out, t) { for (const [h, v] of [[1870, .22], [2960, .12], [4310, .06]]) tone(c, out, t, .35, 'sine', h, h * .995, [[.002, v], [.08, v * .4], [.33, 0]]); tone(c, out, t, .12, 'sine', 160, 70, [[.003, .6], [.11, 0]]); hiss(c, out, t, .04, 'lowpass', 1500, .8, [[.002, .5], [.035, 0]]); },
    zapfhahn(c, out, t) { tone(c, out, t, .05, 'triangle', 620, 380, [[.002, .35], [.045, 0]]); hiss(c, out, t, .09, 'highpass', 3200, .8, [[.01, .25], [.085, 0]]); },
    zapfgut(c, out, t) { for (const [d, h] of [[0, 1047], [.09, 1319]]) tone(c, out, t + d, .45, 'sine', h, h, [[.004, .28], [.43, 0]]); },
    zapfperfekt(c, out, t) { [784, 988, 1175, 1568].forEach((h, i) => tone(c, out, t + i * .07, .8 - i * .07, 'triangle', h, h, [[.005, .26], [.3, .14], [.76 - i * .07, 0]])); hiss(c, out, t + .15, .9, 'bandpass', 1300, .5, [[.2, .3], [.5, .2], [.88, 0]]); },
    zapffehl(c, out, t) { for (const [d, h] of [[0, 220], [.19, 165]]) tone(c, out, t + d, .3, 'triangle', h, h * .93, [[.01, .5], [.28, 0]]); },
    zapfplatsch(c, out, t) { const f = hiss(c, out, t, .3, 'bandpass', 900 + Math.random() * 500, 1, [[.01, .3], [.1, .15], [.28, 0]]); f.frequency.exponentialRampToValueAtTime(400, t + .28); },
    // Reifenquietschen, dann rumst es
    quietschen(c, out, t) {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.1; f.connect(out);
      for (const [k, v] of [[1, .34], [1.52, .2], [2.03, .12]]) {
        const steps = new Float32Array(90); for (let i = 0; i < 90; i++) { const x = i / 89; steps[i] = k * (1180 - 330 * x * x + 40 * Math.sin(x * 34) + (Math.random() - .5) * 90); }
        const o = c.createOscillator(), g = gain(c, f); o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(steps, t, .95); o.connect(g);
        env(g, t, [[.05, v], [.3, v * .75], [.75, v], [.95, 0]]); o.start(t); o.stop(t + .97);
      }
      hiss(c, out, t, 1, 'bandpass', 2300, 1.5, [[.05, .22], [.8, .3], [.97, 0]]);
      hiss(c, out, t + .92, .5, 'lowpass', 1300, .7, [[.006, .9], [.12, .35], [.45, 0]]);
      tone(c, out, t + .92, .4, 'sine', 130, 40, [[.008, .9], [.38, 0]]);
      for (const [d, h] of [[.98, 2100], [1.08, 2900], [1.2, 1700]]) tone(c, out, t + d, .16, 'triangle', h, h * .96, [[.004, .12], [.15, 0]]);
    },
    // Stempel auf Papier auf Holztisch, passend zur Bewegung auf dem Bildschirm
    stempel(c, out, t) {
      t += .5;
      hiss(c, out, t, .09, 'lowpass', 2600, .7, [[.002, 1], [.02, .4], [.08, 0]]);
      tone(c, out, t, .26, 'sine', 170, 48, [[.004, 1], [.07, .6], [.25, 0]]);
      tone(c, out, t, .12, 'triangle', 390, 300, [[.003, .4], [.11, 0]]);
      hiss(c, out, t + .19, .07, 'bandpass', 1900, 1, [[.01, .16], [.06, 0]]);
    },
    // Kronkorken auf und kurzes Zischen
    zischen(c, out, t) {
      tone(c, out, t, .05, 'triangle', 900, 260, [[.002, .5], [.045, 0]]);
      hiss(c, out, t, .03, 'highpass', 2500, .7, [[.001, .5], [.025, 0]]);
      hiss(c, out, t + .03, .55, 'highpass', 4200, .7, [[.015, .38], [.12, .2], [.52, 0]]);
    },
    // Höchststrafe: großes Zischen, dann läuft das Glas leer
    leeren(c, out, t) {
      hiss(c, out, t, 1, 'highpass', 3600, .7, [[.01, .5], [.3, .25], [.95, 0]]);
      for (let i = 0; i < 5; i++) tone(c, out, t + .5 + i * .19, .13, 'sine', 190 + i * 22, 430 + i * 38, [[.03, .55], [.12, 0]]);
    },
    // Glücksrad: der Zeiger springt über einen Stift
    radtick(c, out, t) { tone(c, out, t, .035, 'triangle', 1500, 900, [[.001, .35], [.03, 0]]); hiss(c, out, t, .02, 'highpass', 3000, .8, [[.001, .2], [.015, 0]]); },
    // Haltegong: eine Haltestelle geschafft
    gong(c, out, t) { for (const [d, h] of [[0, 1047], [.16, 1319]]) { tone(c, out, t + d, .7, 'sine', h, h, [[.005, .4], [.68, 0]]); tone(c, out, t + d, .3, 'sine', h * 2.76, h * 2.76, [[.003, .09], [.28, 0]]); } },
    // Pferderennen: Trompete zum Start, Hufschlag je Karte, Wiehern beim Zurückgehen, Jubel im Ziel
    fanfare(c, out, t) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.connect(out);
      for (const [d, h, l] of [[0, 392, .1], [.12, 523, .1], [.24, 659, .1], [.36, 784, .22], [.6, 659, .1], [.72, 784, .5]]) tone(c, f, t + d, l, 'sawtooth', h, h, [[.015, .34], [l - .03, .26], [l, 0]]);
    },
    hufe(c, out, t) { for (const [d, h] of [[0, 620], [.09, 520], [.18, 680], [.42, 620], [.51, 520], [.6, 680]]) { tone(c, out, t + d, .07, 'triangle', h, h * .6, [[.003, .5], [.06, 0]]); hiss(c, out, t + d, .04, 'bandpass', 1500, 1.5, [[.002, .3], [.035, 0]]); } },
    wiehern(c, out, t) {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .8; f.connect(out);
      const steps = new Float32Array(120); for (let i = 0; i < 120; i++) { const x = i / 119; steps[i] = 1250 - 780 * x + 130 * Math.sin(x * 62) * (1 - x * .4); }
      const o = c.createOscillator(), g = gain(c, f); o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(steps, t, .9); o.connect(g);
      env(g, t, [[.05, .5], [.5, .4], [.9, 0]]); o.start(t); o.stop(t + .92);
    },
    jubel(c, out, t) {
      hiss(c, out, t, 1.8, 'bandpass', 1100, .6, [[.15, .5], [.9, .4], [1.75, 0]]); hiss(c, out, t, 1.8, 'bandpass', 2300, .9, [[.2, .22], [.9, .16], [1.75, 0]]);
      for (const [d, h, l] of [[0, 523, .13], [.15, 659, .13], [.3, 784, .13], [.45, 1047, .6]]) tone(c, out, t + d, l, 'triangle', h, h, [[.01, .4], [l - .03, .3], [l, 0]]);
    },
    // Würfelspiel: Würfel im Lederbecher, dann auf den Tisch; Bier einschenken; ein Schluck
    wuerfeln(c, out, t) {
      for (let i = 0; i < 13; i++) { const d = i * .068 + Math.random() * .02, h = 1500 + Math.random() * 900; tone(c, out, t + d, .04, 'triangle', h, h * .7, [[.002, .3], [.035, 0]]); hiss(c, out, t + d, .05, 'bandpass', 900 + Math.random() * 500, 1.4, [[.003, .4], [.045, 0]]); }
      hiss(c, out, t + .95, .12, 'lowpass', 900, .7, [[.003, .9], [.1, 0]]); tone(c, out, t + .95, .16, 'sine', 150, 70, [[.004, .7], [.15, 0]]);
    },
    einschenken(c, out, t) {
      const f = hiss(c, out, t, 1.2, 'bandpass', 500, 1.6, [[.08, .4], [.95, .34], [1.15, 0]]); f.frequency.linearRampToValueAtTime(1500, t + 1.1);
      for (let i = 0; i < 14; i++) { const h = 300 + i * 34 + Math.random() * 60; tone(c, out, t + .08 + i * .07, .07, 'sine', h, h * 1.5, [[.01, .26], [.06, 0]]); }
      hiss(c, out, t + 1.05, .6, 'highpass', 4500, .7, [[.05, .2], [.55, 0]]);
    },
    schluck(c, out, t) { tone(c, out, t, .15, 'sine', 210, 460, [[.03, .6], [.13, 0]]); hiss(c, out, t, .1, 'lowpass', 700, .7, [[.02, .25], [.09, 0]]); },
    // Zweimal hupen: angekommen
    hupe(c, out, t) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700; f.connect(out);
      for (const [d, l] of [[0, .16], [.26, .5]]) for (const h of [311, 392]) tone(c, f, t + d, l, 'sawtooth', h, h, [[.02, .36], [l - .04, .36], [l, 0]]);
    },
    // Flipper: jedes Teil klingt anders, kurz und trocken wie ein mechanischer Automat
    flip(c, out, t) { hiss(c, out, t, .05, 'lowpass', 1500, .8, [[.002, .55], [.04, 0]]); tone(c, out, t, .07, 'triangle', 210, 90, [[.002, .5], [.06, 0]]); },
    flipkappe(c, out, t) { const h = [880, 988, 1175][Math.floor(Math.random() * 3)]; tone(c, out, t, .4, 'sine', h, h, [[.002, .3], [.38, 0]]); tone(c, out, t, .18, 'sine', h * 2.76, h * 2.76, [[.002, .12], [.16, 0]]); tone(c, out, t, .08, 'triangle', 170, 70, [[.002, .6], [.07, 0]]); },
    flipschleuder(c, out, t) { tone(c, out, t, .1, 'square', 320, 110, [[.002, .16], [.09, 0]]); hiss(c, out, t, .06, 'bandpass', 1100, 1, [[.002, .5], [.05, 0]]); },
    flipklack(c, out, t) { tone(c, out, t, .035, 'triangle', 1500, 700, [[.001, .16], [.03, 0]]); hiss(c, out, t, .03, 'bandpass', 2600, 1.5, [[.001, .14], [.025, 0]]); },
    flipdreh(c, out, t) { tone(c, out, t, .03, 'square', 1250, 900, [[.001, .07], [.025, 0]]); },
    flipziel(c, out, t) { for (const [d, h] of [[0, 784], [.06, 1175]]) tone(c, out, t + d, .22, 'triangle', h, h, [[.003, .32], [.2, 0]]); hiss(c, out, t, .04, 'lowpass', 1800, .8, [[.002, .5], [.035, 0]]); },
    flipgasse(c, out, t) { tone(c, out, t, .25, 'sine', 1319, 1319, [[.003, .25], [.23, 0]]); },
    flipmal(c, out, t) { [659, 784, 988, 1319].forEach((h, i) => tone(c, out, t + i * .07, .2, 'triangle', h, h, [[.004, .32], [.18, 0]])); },
    flipschuss(c, out, t) { hiss(c, out, t, .3, 'bandpass', 700, 1, [[.004, .6], [.28, 0]]).frequency.exponentialRampToValueAtTime(2600, t + .28); tone(c, out, t, .12, 'sine', 190, 60, [[.003, .8], [.11, 0]]); },
    flipfass(c, out, t) { tone(c, out, t, .3, 'sine', 160, 62, [[.004, .9], [.28, 0]]); for (let i = 0; i < 6; i++) tone(c, out, t + .15 + i * .09, .09, 'sine', 260 + i * 40, 430 + i * 60, [[.02, .3], [.08, 0]]); },
    flipprost(c, out, t) { for (const h of [2093, 2637, 3520]) tone(c, out, t, .9, 'sine', h, h, [[.002, .16], [.88, 0]]); [523, 659, 784, 1047, 1319].forEach((h, i) => tone(c, out, t + .12 + i * .08, .3, 'triangle', h, h, [[.005, .34], [.28, 0]])); },
    flipfreibier(c, out, t) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; f.connect(out); for (const [d, h, l] of [[0, 523, .12], [.14, 523, .1], [.26, 659, .12], [.4, 784, .16], [.6, 659, .12], [.74, 1047, .7]]) for (const k of [1, 1.5]) tone(c, f, t + d, l, 'sawtooth', h * k, h * k, [[.012, .2], [l - .03, .15], [l, 0]]); hiss(c, out, t + .7, 1.3, 'highpass', 3600, .7, [[.05, .3], [1.25, 0]]); },
    flipweg(c, out, t) { [440, 370, 311, 233].forEach((h, i) => tone(c, out, t + i * .13, .2, 'triangle', h, h * .96, [[.006, .4], [.18, 0]])); },
    fliprampe(c, out, t) { const f = hiss(c, out, t, .8, 'bandpass', 600, 3, [[.05, .3], [.55, .22], [.78, 0]]); f.frequency.linearRampToValueAtTime(1700, t + .75); tone(c, out, t, .7, 'triangle', 240, 620, [[.04, .12], [.68, 0]]); },
    flipkrug(c, out, t) { tone(c, out, t, .09, 'triangle', 520, 190, [[.002, .5], [.08, 0]]); hiss(c, out, t, .07, 'bandpass', 1700, 1, [[.002, .5], [.06, 0]]); tone(c, out, t + .02, .25, 'sine', 1760, 1740, [[.003, .14], [.23, 0]]); },
    flipmission(c, out, t) { [[0, 392, .1], [.12, 392, .1], [.24, 587, .1], [.36, 784, .4]].forEach(([d, h, l]) => { tone(c, out, t + d, l, 'square', h, h, [[.006, .1], [l - .02, .07], [l, 0]]); tone(c, out, t + d, l, 'triangle', h / 2, h / 2, [[.006, .3], [l, 0]]); }); },
    flipjackpot(c, out, t) { for (let i = 0; i < 6; i++) tone(c, out, t + i * .06, .16, 'triangle', [1047, 1319][i % 2], [1047, 1319][i % 2], [[.003, .36], [.15, 0]]); tone(c, out, t + .36, .6, 'sine', 2093, 2093, [[.003, .28], [.58, 0]]); tone(c, out, t, .2, 'sine', 140, 60, [[.003, .7], [.18, 0]]); },
    flipende(c, out, t) { [[0, 392], [.18, 523], [.36, 659], [.54, 784], [.72, 1047]].forEach(([d, h]) => { tone(c, out, t + d, .5, 'triangle', h, h, [[.006, .3], [.48, 0]]); tone(c, out, t + d, .5, 'sine', h / 2, h / 2, [[.006, .25], [.48, 0]]); }); },
    // Silvester: Ticken der letzten zehn Sekunden, Glocke um Mitternacht, Rakete, Knall und Knistern
    svtick(c, out, t) { tone(c, out, t, .09, 'triangle', 880, 860, [[.002, .5], [.08, 0]]); tone(c, out, t, .12, 'sine', 220, 180, [[.003, .4], [.11, 0]]); },
    svtack(c, out, t) { tone(c, out, t, .3, 'triangle', 1175, 1175, [[.003, .5], [.28, 0]]); tone(c, out, t, .2, 'sine', 294, 280, [[.003, .5], [.19, 0]]); },
    svglocke(c, out, t) { for (const [d, k] of [[0, 1], [1.5, .8], [3, .65]]) for (const [m, v, l] of [[.5, .3, 2.6], [1, .4, 2.2], [1.19, .22, 1.7], [1.5, .16, 1.4], [2, .2, 1.2], [2.67, .1, .8]]) tone(c, out, t + d, l, 'sine', 392 * m, 391 * m, [[.004, v * k], [l * .3, v * k * .35], [l - .02, 0]]); },
    svrakete(c, out, t) { tone(c, out, t, .7, 'sine', 700, 2300, [[.05, .07], [.5, .05], [.68, 0]]); hiss(c, out, t, .7, 'bandpass', 2600, .8, [[.05, .12], [.5, .07], [.68, 0]]); },
    svknall(c, out, t) { const k = .5 + Math.random() * .5; hiss(c, out, t, .8, 'lowpass', 500 + Math.random() * 500, .7, [[.005, k], [.12, k * .4], [.78, 0]]); tone(c, out, t, .5, 'sine', 105, 34, [[.005, k], [.48, 0]]); },
    svknistern(c, out, t) { for (let i = 0; i < 26; i++) hiss(c, out, t + Math.random() * 1.1, .03, 'highpass', 3000 + Math.random() * 3000, .8, [[.001, .05 + Math.random() * .16], [.022, 0]]); },
    // Bierturm: Kasten landet (Kunststoff auf Kunststoff, Flaschen klirren), perfekter Treffer, daneben, Einsturz
    turmklack(c, out, t) { hiss(c, out, t, .1, 'lowpass', 1100, .8, [[.002, .9], [.03, .3], [.09, 0]]); tone(c, out, t, .2, 'sine', 150, 55, [[.003, .9], [.18, 0]]); for (let i = 0; i < 5; i++) { const h = 2300 + Math.random() * 2100; tone(c, out, t + .015 + i * .028 + Math.random() * .012, .13, 'sine', h, h * .995, [[.001, .085], [.12, 0]]); } },
    turmlos(c, out, t) { tone(c, out, t, .05, 'square', 620, 240, [[.002, .13], [.045, 0]]); hiss(c, out, t, .05, 'bandpass', 2600, 1.4, [[.002, .35], [.045, 0]]); },
    turmperfekt(c, out, t, n = 1) { const h = 659 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n - 1)] / 12); for (const [d, k] of [[0, 1], [.07, 1.5]]) { tone(c, out, t + d, .45, 'sine', h * k, h * k, [[.003, .32], [.43, 0]]); tone(c, out, t + d, .2, 'sine', h * k * 2.76, h * k * 2.76, [[.002, .08], [.18, 0]]); } },
    turmweg(c, out, t) { tone(c, out, t, .5, 'triangle', 620, 150, [[.02, .3], [.48, 0]]); },
    turmscherben(c, out, t) { hiss(c, out, t, .16, 'lowpass', 1500, .8, [[.002, 1], [.14, 0]]); hiss(c, out, t + .01, .5, 'highpass', 3800, .7, [[.004, .5], [.12, .18], [.48, 0]]); for (let i = 0; i < 9; i++) { const h = 2600 + Math.random() * 3600; tone(c, out, t + Math.random() * .3, .16, 'sine', h, h * .98, [[.001, .1], [.14, 0]]); } },
    turmknarz(c, out, t) { const o = c.createOscillator(), f = c.createBiquadFilter(), g = gain(c, out), k = new Float32Array(60); for (let i = 0; i < 60; i++) k[i] = 62 + i * .5 + Math.random() * 26; o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(k, t, .7); f.type = 'bandpass'; f.frequency.value = 720; f.Q.value = 3; o.connect(f).connect(g); env(g, t, [[.08, .5], [.45, .35], [.7, 0]]); o.start(t); o.stop(t + .72); },
    turmfest(c, out, t) { [523, 659, 784, 1047, 1319].forEach((h, i) => tone(c, out, t + i * .075, .34, 'triangle', h, h, [[.005, .32], [.32, 0]])); for (const h of [2093, 2637]) tone(c, out, t + .36, .8, 'sine', h, h, [[.002, .13], [.78, 0]]); },
    turmende(c, out, t) { [[0, 392], [.18, 523], [.36, 659], [.54, 784], [.72, 1047]].forEach(([d, h]) => { tone(c, out, t + d, .5, 'triangle', h, h, [[.006, .3], [.48, 0]]); tone(c, out, t + d, .5, 'sine', h / 2, h / 2, [[.006, .25], [.48, 0]]); }); },
  };
})();
const TON = (() => {
  let ctx = null, out = null, on = true, tapped = 0, last = 0; const zuletzt = {};
  try { on = localStorage['deckel-ton'] !== 'aus'; } catch {}
  // Handys geben Ton erst nach einem Tipp frei, auch wieder nach dem Sperren
  const wake = () => {
    if (!on) return; tapped = Date.now();
    try {
      if (!ctx) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}      // laufende Musik spielt weiter, der Stummschalter gilt
        ctx = new A(); const comp = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = .7; out.connect(comp).connect(ctx.destination);
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { ctx = null; }
  };
  for (const g of ['pointerup', 'touchend', 'pointerdown', 'touchstart', 'click', 'keydown']) document.addEventListener(g, wake, { capture: true, passive: true });
  return {
    get on() { return on; },
    toggle() { on = !on; try { localStorage['deckel-ton'] = on ? 'an' : 'aus'; } catch {} if (on) { wake(); TON.play('gong'); } else if (ctx) { ctx.close().catch(() => {}); ctx = null; } return on; },
    // Laufendes Bier: klingt heller, je voller das Glas ist. staerke 0 = aus
    strahl(staerke, voll = 0) {
      if (!on || !ctx || ctx.state !== 'running') { this._s = null; return; }
      if (this._s && this._s.c !== ctx) this._s = null;
      if (!this._s) { if (!staerke) return; const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), h = ctx.createBiquadFilter(), g = ctx.createGain(), k = ctx.createGain(); n.buffer = b; n.loop = true; f.type = h.type = 'bandpass'; f.Q.value = 3.500; h.frequency.value = 5200; h.Q.value = .6; k.gain.value = .18; g.gain.value = 0; n.connect(f).connect(g); n.connect(h).connect(k).connect(g); g.connect(out); n.start(); this._s = { c: ctx, f, g }; }
      const t = ctx.currentTime; this._s.f.frequency.setTargetAtTime(380 + 1500 * voll * voll, t, .05); this._s.g.gain.setTargetAtTime(staerke * .55, t, .03);
    },
    play(name, wert) {
      if (!name || !on || !ctx || document.hidden || (ctx.state !== 'running' && Date.now() - tapped > 1000) || Date.now() - (/^(turm|zapf|flip|bar|sv|rad|dart|gb)/.test(name) ? zuletzt[name] || 0 : last) < 45) return;
      zuletzt[name] = last = Date.now();
      try { GERAEUSCH[name](ctx, out, ctx.currentTime + .02, wert); } catch {}
    },
  };
})();
