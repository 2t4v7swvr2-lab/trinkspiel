// Gambeln: der Spieltisch in 3D. Karten, Chips, Filz, Rad und Kugel, dazu die Kamera.
// Gezeichnet wird nur, solange sich etwas bewegt. Namen und Beträge sind HTML und hängen an Punkten im Raum.
import * as T from './three.module.min.js';
const V = (x, y, z) => new T.Vector3(x, y, z), { PI, cos, sin, min, max, random } = Math;
const zufall = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const WEICH = p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2, AUS = p => 1 - (1 - p) ** 3;
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
let atlas = null, muster = null;
const bild = u => new Promise((ok, no) => new T.TextureLoader().load(u, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; ok(t); }, undefined, no));
export const laden = async () => { atlas ||= await bild('gambeln-karten.webp'); await document.fonts.load('40px Limelight'); await document.fonts.load('600 40px Barlow'); };
const lein = (b, h, f) => { const c = document.createElement('canvas'); c.width = b; c.height = h; f(c.getContext('2d'), b, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------- Formen ----------
const dreh = (p, n = 96) => { const g = new T.LatheGeometry(p.map(([r, y]) => new T.Vector2(max(r, .0001), y)), n); g.computeVertexNormals(); return g; };
const vereint = l => { const p = [], n = [], u = [], i = []; let o = 0; for (const g of l) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); for (const k of g.index.array) i.push(k + o); o += g.attributes.position.count; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(i); return g; };

// Karten: 0,72 breit, 1,02 hoch, liegen in der Ebene, Vorderseite nach oben
const KB = .72, KH = 1.02;
const kartenform = (() => { const s = new T.Shape(), b = KB / 2, h = KH / 2, r = .05; s.moveTo(-b + r, -h).lineTo(b - r, -h).quadraticCurveTo(b, -h, b, -h + r).lineTo(b, h - r).quadraticCurveTo(b, h, b - r, h).lineTo(-b + r, h).quadraticCurveTo(-b, h, -b, h - r).lineTo(-b, -h + r).quadraticCurveTo(-b, -h, -b + r, -h); return s; })();
const seite = (n, hinten) => { const g = new T.ShapeGeometry(kartenform, 5), p = g.attributes.position, u = g.attributes.uv, x0 = n % 9, y0 = n / 9 | 0; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / KB + .5, b = p.getY(i) / KH + .5; u.setXY(i, (x0 + .006 + (hinten ? 1 - a : a) * .988) / 9, 1 - (y0 + .006 + (1 - b) * .988) / 6); } g.rotateX(-PI / 2); if (hinten) { g.rotateZ(PI); g.translate(0, -.0085, 0); } else g.translate(0, .0085, 0); return g; };
const vorn = {}; let kante = null; const rueckseite = {};
const kartenteil = () => { if (!kante) { kante = new T.ExtrudeGeometry(kartenform, { depth: .012, bevelEnabled: false, curveSegments: 5 }); kante.translate(0, 0, -.006); kante.rotateX(-PI / 2); } };

// Chips: ein Bild für alle Sorten, oben die Fläche mit Zahl, unten der Randstreifen
const FARBE = { 1: ['#f6eedd', '#b5122a'], 5: ['#b80d26', '#fff3d9'], 10: ['#0c3fae', '#fff3d9'], 25: ['#0b7a42', '#fff3d9'], 50: ['#d6620c', '#fff3d9'], 100: ['#17141b', '#f0c469'], 500: ['#5a1a9a', '#f6d58a'], 1000: ['#e9b64a', '#3a1503'] }, SORTEN = [1000, 500, 100, 50, 25, 10, 5, 1];
const chipbild = () => lein(2048, 320, (c, b) => SORTEN.forEach((s, i) => {
  const [f, g] = FARBE[s], x = i * 256 + 128, y = 128; c.save(); c.beginPath(); c.arc(x, y, 127, 0, 7); c.fillStyle = f; c.fill();
  for (let k = 0; k < 8; k++) { c.beginPath(); c.arc(x, y, 127, k * PI / 4 - .17, k * PI / 4 + .17); c.arc(x, y, 97, k * PI / 4 + .17, k * PI / 4 - .17, true); c.fillStyle = g; c.fill(); }
  c.lineWidth = 5; c.strokeStyle = '#e8b85a'; c.beginPath(); c.arc(x, y, 92, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(x, y, 83, 0, 7); c.stroke();
  c.strokeStyle = g; c.globalAlpha = .4; for (let k = 0; k < 40; k++) { const a = k * PI / 20; c.beginPath(); c.moveTo(x + 62 * cos(a), y + 62 * sin(a)); c.lineTo(x + 78 * cos(a), y + 78 * sin(a)); c.stroke(); } c.globalAlpha = 1;
  c.fillStyle = g; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${s > 99 ? 62 : 84}px Limelight`; c.fillText(s === 1000 ? '1T' : s, x, y + 5); c.restore();
  c.fillStyle = f; c.fillRect(i * 256, 258, 256, 62); c.fillStyle = g; for (let k = 0; k < 8; k++) c.fillRect(i * 256 + ((k * 32 - 7 + 256) % 256), 258, 14, 62); c.fillRect(i * 256, 258, 7, 62);
}));
const CR = .2, CD = .062, chipform = {};
const chipgeo = s => chipform[s] ||= (() => { const i = SORTEN.indexOf(s), rand = dreh([[CR * .93, 0], [CR, .008], [CR, CD - .008], [CR * .93, CD]], 40), u = rand.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i + u.getX(k)) / 8, (4 + u.getY(k) * 52) / 320); const o = new T.CircleGeometry(CR * .935, 40), w = o.attributes.uv; for (let k = 0; k < w.count; k++) w.setXY(k, (i + .5 + (w.getX(k) - .5) * .985) / 8, (192 + (w.getY(k) - .5) * 252) / 320); o.rotateX(-PI / 2); o.translate(0, CD, 0); return vereint([rand, o]); })();

const holz = () => lein(512, 512, (c, b, h) => { const r = zufall(7); c.fillStyle = '#4a1a0a'; c.fillRect(0, 0, b, h); for (let i = 0; i < 420; i++) { c.strokeStyle = `rgba(${r() < .5 ? '20,5,2' : '150,66,26'},${.05 + r() * .16})`; c.lineWidth = 1 + r() * 4; const y = r() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(b * .3, y + r() * 26 - 13, b * .7, y + r() * 26 - 13, b, y); c.stroke(); } });
const filz = (farbe, hell) => lein(1024, 1024, (c, b, h) => {
  const g = c.createRadialGradient(b / 2, h / 2, 60, b / 2, h / 2, b * .56); g.addColorStop(0, hell); g.addColorStop(1, farbe); c.fillStyle = g; c.fillRect(0, 0, b, h); const r = zufall(3), d = c.getImageData(0, 0, b, h), a = d.data; for (let i = 0; i < a.length; i += 4) { const n = (r() - .5) * 17; a[i] += n; a[i + 1] += n; a[i + 2] += n; } c.putImageData(d, 0, 0);
  c.strokeStyle = '#e8bd62'; c.lineCap = 'round'; const ring = (q, w, al) => { c.globalAlpha = al; c.lineWidth = w; c.beginPath(); c.arc(b / 2, h / 2, q, 0, 7); c.stroke(); };
  ring(418, 5, .75); ring(404, 2, .6); ring(150, 3, .3); ring(142, 1.5, .3);
  for (let i = 0; i < 72; i++) { const w = i * PI / 36, l = i % 2 ? 372 : 392; c.globalAlpha = .13; c.lineWidth = i % 2 ? 2 : 4; c.beginPath(); c.moveTo(b / 2 + 158 * cos(w), h / 2 + 158 * sin(w)); c.lineTo(b / 2 + l * cos(w), h / 2 + l * sin(w)); c.stroke(); } c.globalAlpha = 1;
});

// ---------- Die Bühne ----------
export const buehne = (wirt, feld, art, gold = false) => {
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }), S = new T.Scene(), C = new T.PerspectiveCamera(34, 1, .1, 60);
  R.setPixelRatio(min(2, devicePixelRatio)); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.domElement.className = 'g-3d'; wirt.querySelector('.g-marken').before(R.domElement);
  // Spiegelungen: ein dunkler Saal mit warmen Lampen
  { const s = new T.Scene(), k = (x, y, z, a, b, c, f, i) => { const m = new T.Mesh(new T.BoxGeometry(a, b, c), new T.MeshBasicMaterial({ color: new T.Color(f).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); }; s.background = new T.Color('#1a0d0a'); k(0, 9, -3, 5, .3, 3, '#ffe2b0', 11); k(-8, 4, 2, .3, 4, 5, '#ffb066', 5); k(8, 4, 1, .3, 5, 3, '#ff9a5a', 5); k(0, 4, 9, 9, 3, .3, '#ffd9a0', 1.6); k(-3, 7, 6, 2, .3, 2, '#fff3dd', 9); k(4, 7, -6, 2, .3, 2, '#fff', 7); k(0, -6, 0, 30, .3, 30, '#200c06', 1); const p = new T.PMREMGenerator(R); S.environment = p.fromScene(s, .03).texture; p.dispose(); }
  const spot = new T.SpotLight('#ffe9c6', 190, 0, .52, .7, 1.9); spot.position.set(-1.2, 9.5, 1.2); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0004; spot.shadow.normalBias = .02; spot.shadow.radius = 5; spot.shadow.camera.near = 4; spot.shadow.camera.far = 14; S.add(spot, spot.target); S.environmentIntensity = .62;
  const GOLD = new T.MeshStandardMaterial({ color: '#f0b54a', metalness: 1, roughness: .22, side: T.DoubleSide }), HOLZ = new T.MeshPhysicalMaterial({ map: holz(), roughness: .38, clearcoat: 1, clearcoatRoughness: .08, side: T.DoubleSide }), LEDER = new T.MeshPhysicalMaterial({ color: '#1b0d0c', roughness: .5, clearcoat: .35, clearcoatRoughness: .35, side: T.DoubleSide });
  const netz = (g, m, e = S, wirft = true) => { const o = new T.Mesh(g, m); o.castShadow = wirft; o.receiveShadow = true; e.add(o); return o; };

  // ---------- Zeichnen nur bei Bewegung ----------
  const api = { tempo: 1 };                                     // tempo unter 1: Verpasstes im Zeitraffer nachholen
  let laeuft = 0, an = true, noch = 0; const wege = new Set(), marken = new Map();
  const zeichne = () => { noch = 3; if (!laeuft && an) laeuft = requestAnimationFrame(bildlauf); };
  const v = V(0, 0, 0);
  const bildlauf = t => {
    laeuft = 0; if (!an) return; for (const w of [...wege]) { w.t0 ??= t; const p = min(1, (t - w.t0 - w.warte) / w.ms); if (p >= 0) w.f(w.e(p), p); if (p >= 1) { wege.delete(w); w.ok(); } }
    R.render(S, C); const b = R.domElement.clientWidth, h = R.domElement.clientHeight; for (const [e, o] of marken) { if (!o.f) { v.copy(o).project(C); if (e.classList.contains('g-sitz')) { const r = (e.offsetWidth / 2 + 5) / b * 2; v.x = max(r - 1, min(1 - r, v.x)); } } if (typeof o.f === 'function') { o.f(); continue; } e.style.transform = `translate(${((v.x + 1) / 2 * b).toFixed(1)}px,${((1 - v.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`; }
    if (wege.size || --noch > 0) laeuft = requestAnimationFrame(bildlauf);
  };
  const weg = (ms, f, { warte = 0, e = WEICH } = {}) => new Promise(ok => { wege.add({ ms: ruhig ? 1 : ms * api.tempo, f, warte: ruhig ? 0 : warte * api.tempo, e, ok }); zeichne(); });
  // Von hier nach dort, im Bogen
  const fahre = (o, z, ms = 420, { hoch = 0, warte = 0, e } = {}) => { const a = o.position.clone(), q = o.quaternion.clone(), s = o.scale.x, b = z.p || a.clone(), r = z.q || (z.r ? new T.Quaternion().setFromEuler(new T.Euler(...z.r)) : q.clone()), k = z.s ?? s; return weg(ms, (p, x) => { o.position.lerpVectors(a, b, p); o.position.y += hoch * sin(PI * x); o.quaternion.slerpQuaternions(q, r, p); o.scale.setScalar(s + (k - s) * p); }, { warte, e }); };

  // ---------- Kamera: passt sich so ein, dass alles aus „halt“ ins Feld passt ----------
  let sicht = null; const stand = { p: V(0, 9, 8), z: V(0, 0, 0) };
  const rahmen = () => { const a = wirt.getBoundingClientRect(), f = feld.getBoundingClientRect(); return { b: a.width, h: a.height, x: f.left - a.left, y: f.top - a.top, w: max(50, f.width), k: max(50, f.height) }; };
  const linse = () => { const m = rahmen(); if (!m.b || !m.h) return; if (R.domElement.width !== Math.round(m.b * R.getPixelRatio()) || R.domElement.height !== Math.round(m.h * R.getPixelRatio())) R.setSize(m.b, m.h); C.aspect = m.w / m.k; C.setViewOffset(m.w, m.k, -m.x, -m.y, m.b, m.h); C.updateProjectionMatrix(); };
  const einpassen = s => { // Abstand suchen, bei dem alle Punkte im Bild sind, dann mittig rücken
    const m = rahmen(), k = new T.PerspectiveCamera(C.fov, m.w / m.k, .1, 90), r = V(0, sin(s.winkel), cos(s.winkel)), z = s.ziel.clone(); let lo = 2, hi = 40;
    for (let n = 0; n < 3; n++) { lo = 2; hi = 40; const maß = d => { k.position.copy(z).addScaledVector(r, d); k.lookAt(z); k.updateMatrixWorld(); let x = 0, a = 9, b = -9; for (const q of s.halt) { v.copy(q).project(k); x = max(x, Math.abs(v.x)); a = min(a, v.y); b = max(b, v.y); } return { x, a, b }; }; for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2, e = maß(d); (max(e.x, (e.b - e.a) / 2) > 1 ? lo = d : hi = d); } const e = maß(hi); z.addScaledVector(V(0, cos(s.winkel), -sin(s.winkel)), (e.a + e.b) / 2 * hi * Math.tan(C.fov * PI / 360)); }
    return { p: z.clone().addScaledVector(r, hi), z };
  };
  const setz = (p, z) => { stand.p.copy(p); stand.z.copy(z); C.position.copy(p); C.lookAt(z); };
  const kamera = (s, ms = 0, e) => { sicht = s; let n = s.p ? s : einpassen(s); if (!ms) { linse(); setz(n.p, n.z); zeichne(); return Promise.resolve(); } const a = stand.p.clone(), b = stand.z.clone(), p = V(0, 0, 0), z = V(0, 0, 0); return weg(ms, q => { linse(); if (!s.p) n = einpassen(s); setz(p.lerpVectors(a, n.p, q), z.lerpVectors(b, n.z, q)); }, { e }); };
  const neu = () => { if (!an) return; linse(); if (sicht) { const n = sicht.p ? sicht : einpassen(sicht); setz(n.p, n.z); } zeichne(); }, waechter = new ResizeObserver(neu); waechter.observe(wirt); waechter.observe(feld);

  // ---------- Tisch (Poker, Blackjack): Filz im Oval, Lederrand, Gold ----------
  const A = 2.72, Bz = 3.25;
  if (art !== 'roulette') {
    const [f, h] = { poker: ['#04301f', '#0b6b45'], black: ['#071a48', '#1746a0'] }[art], g = new T.CircleGeometry(1, 128); g.rotateX(-PI / 2); const o = netz(g, new T.MeshStandardMaterial({ map: filz(f, h), roughness: .95, envMapIntensity: .25 }), S, false); o.scale.set(A, 1, Bz);
    // Ein Rand aus Punkten rund um das Oval, überall gleich breit
    const rand = (p, m, n = 160) => { const q = [], u = [], ix = []; for (let i = 0; i <= n; i++) { const w = i / n * 2 * PI, nx = cos(w) / A, nz = sin(w) / Bz, l = Math.hypot(nx, nz); p.forEach(([r, y], j) => { q.push(A * cos(w) + nx / l * r, y, Bz * sin(w) + nz / l * r); u.push(i / n * 14, j / p.length * 2); }); } const k = p.length; for (let i = 0; i < n; i++) for (let j = 0; j < k - 1; j++) { const a = i * k + j, b = a + k; ix.push(a, a + 1, b, b, a + 1, b + 1); } const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(q, 3)); e.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); e.setIndex(ix); e.computeVertexNormals(); return netz(e, m); };
    const rund = (r0, y0, r, n = 8) => Array.from({ length: n + 1 }, (_, i) => [r0 - r * cos(i / n * 2 * PI), y0 + r * sin(i / n * 2 * PI)]);
    rand(rund(-.02, .025, .035), GOLD); rand([[.0, .0], [.03, .10], [.10, .17], [.20, .195], [.30, .17], [.36, .10], [.37, .0]], LEDER); rand(rund(.385, .05, .03), GOLD); rand([[.40, .05], [.56, .03], [.60, -.03], [.60, -.4]], HOLZ); rand(rund(.60, -.02, .022), GOLD);
  }

  // ---------- Karten ----------
  const KM = new T.MeshPhysicalMaterial({ map: atlas, roughness: .62, clearcoat: .1, clearcoatRoughness: .3, envMapIntensity: .3, specularIntensity: .35 }), RM = new T.MeshStandardMaterial({ color: '#efe4cc', roughness: .7 }), DM = KM.clone(); DM.color.set('#6b6560');
  const ruecken = rueckseite[+gold] ||= seite(gold ? 53 : 52, true);
  const deckort = art === 'black' ? V(1.75, .12, -2.0) : V(0, .12, -2.35); let deckstapel = null;
  if (art !== 'roulette') { kartenteil(); const kb = new T.Mesh(kante, RM); deckstapel = new T.Group(); kb.scale.y = 14; kb.castShadow = true; const rb = new T.Mesh(ruecken, KM); rb.rotation.z = PI; rb.position.y = .085; deckstapel.add(kb, rb); deckstapel.position.copy(deckort); deckstapel.position.y = .088; deckstapel.rotation.y = -.25; deckstapel.scale.setScalar(.8); S.add(deckstapel); }
  const karte = () => { kartenteil(); const g = new T.Group(), rk = new T.Mesh(ruecken, KM), kt = new T.Mesh(kante, RM); let vk = null; for (const m of [rk, kt]) { m.castShadow = m.receiveShadow = true; g.add(m); } g.position.copy(deckort); g.position.y = .2; g.rotation.set(0, -.25, PI); g.scale.setScalar(.8); S.add(g);
    return { g, c: null, zeig(c) { this.c = c; if (vk) g.remove(vk); vk = new T.Mesh(vorn[c] ||= seite(c, false), KM); vk.castShadow = vk.receiveShadow = true; g.add(vk); zeichne(); },
      // o: Ort, r: Drehung, zu: verdeckt
      nach(o, { r = [0, 0, 0], s = 1, zu = false, ms = 420, hoch = .7, warte = 0 } = {}) { const q = new T.Quaternion().setFromEuler(new T.Euler(...r)); if (zu) q.multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), PI)); this.r = r; this.s = s; return fahre(g, { p: o, q, s }, ms, { hoch, warte, e: AUS }); },
      auf(ms = 380) { const q = new T.Quaternion().setFromEuler(new T.Euler(...this.r)); return fahre(g, { q }, ms, { hoch: .45 * (this.s || 1) }); }, dunkel(j) { if (vk) vk.material = j ? DM : KM; zeichne(); }, weg() { S.remove(g); zeichne(); } }; };

  // ---------- Chips ----------
  const CM = art === 'keins' ? null : new T.MeshPhysicalMaterial({ map: muster ||= chipbild(), roughness: .36, clearcoat: .6, clearcoatRoughness: .2, envMapIntensity: .8 });
  const zerlegt = n => { const l = []; for (const s of SORTEN) while (n >= s && l.length < 60) { l.push(s); n -= s; } if (l.length < 4) for (let i = 0; i < l.length && l.length < 7; i++) { const s = l[i], k = { 5: [1, 1, 1, 1, 1], 10: [5, 5], 25: [10, 10, 5], 50: [25, 25], 100: [50, 50] }[s]; if (k && l.length - 1 + k.length <= 8) { l.splice(i, 1, ...k); i--; } } return l.sort((a, b) => b - a); };
  // Ein Haufen Chips: höchstens drei Türme nebeneinander
  const haufen = (ort, hoehe = 8) => { const l = []; let n = 0; const platz = i => { const t = i / hoehe | 0, j = i % hoehe, [x, z] = [[0, 0], [.42, .06], [-.42, .06], [.21, -.36], [-.21, -.36], [.63, -.3]][t % 6]; return V(ort.x + x + (random() - .5) * .025, ort.y + j * CD, ort.z + z + (random() - .5) * .025); };
    return { get n() { return n; }, ort, setz(neu, von = null, ms = 430) { const soll = zerlegt(neu); n = neu; const alt = l.splice(0); const w = []; soll.forEach((s, i) => { let j = alt.findIndex(o => o.userData.s === s), o; if (j >= 0) { o = alt.splice(j, 1)[0]; w.push(fahre(o, { p: platz(i) }, 180)); } else { o = netz(chipgeo(s), CM); o.userData.s = s; o.rotation.y = random() * 6; const p = platz(i); if (von) { o.position.copy(von).add(V((random() - .5) * .3, .1, (random() - .5) * .3)); w.push(fahre(o, { p, r: [0, random() * 6, 0] }, ms, { hoch: .9, warte: i * 34 })); } else { o.position.copy(p).add(V(0, .5, 0)); w.push(fahre(o, { p }, 200, { warte: i * 14 })); } } l.push(o); }); for (const o of alt) S.remove(o); zeichne(); return Promise.all(w); },
      // Alle Chips wandern an einen Ort und verschwinden dort
      zu(wohin, ms = 480) { const a = l.splice(0); n = 0; return Promise.all(a.map((o, i) => fahre(o, { p: wohin.clone().add(V((random() - .5) * .35, i % 7 * CD, (random() - .5) * .35)) }, ms, { hoch: .7, warte: i * 16 }).then(() => S.remove(o)))).then(zeichne); }, weg() { for (const o of l.splice(0)) S.remove(o); n = 0; zeichne(); } }; };

  // ---------- Roulette: Kessel, Zahlenring, Kugel ----------
  let rad = null;
  if (art === 'roulette') {
    const K = GBK, N = 39, G = new T.Group(), D = new T.Group(); S.add(G); G.add(D);
    netz(dreh([[.985, -.05], [.99, .05], [1.0, .075], [1.10, .12], [1.21, .20], [1.225, .235]], 160), HOLZ, G); netz(dreh([[1.222, .23], [1.235, .262], [1.255, .268], [1.27, .25]], 160), GOLD, G); netz(dreh([[1.265, .25], [1.30, .285], [1.37, .29], [1.43, .25], [1.45, .16], [1.45, -.2]], 160), HOLZ, G);
    const ring = (r, y, d, e) => { const o = netz(new T.TorusGeometry(r, d, 8, 160), GOLD, e); o.rotation.x = PI / 2; o.position.y = y; return o; }; ring(1.44, .20, .014, G); ring(.988, .06, .011, G);
    for (let i = 0; i < 8; i++) { const w = i * PI / 4 + PI / 8, o = netz(new T.SphereGeometry(.075, 20, 12), GOLD, G); o.scale.set(i % 2 ? 1.15 : .42, .5, i % 2 ? .42 : 1.15); o.position.set(1.105 * cos(w), .135, 1.105 * sin(w)); o.rotation.y = -w; }
    const F = { rot: '#b90a20', schwarz: '#121014', null: '#0a7a40', krug: '#e0a030' }, scheibe = lein(2048, 2048, c => { c.translate(1024, 1024); K.KESSEL.forEach((z, i) => { const a = (i - .5) * 2 * PI / N - PI / 2, b = a + 2 * PI / N; c.fillStyle = F[K.FARB(z)]; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 1024, a, b); c.fill(); const g = c.createRadialGradient(0, 0, 590, 0, 0, 805); g.addColorStop(0, '#000a'); g.addColorStop(.25, '#0003'); g.addColorStop(.8, '#0002'); g.addColorStop(1, '#000a'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 803, a, b); c.arc(0, 0, 588, b, a, true); c.fill(); }); c.textAlign = 'center'; c.textBaseline = 'middle'; K.KESSEL.forEach((z, i) => { c.save(); c.rotate(i * 2 * PI / N); c.fillStyle = z === 38 ? '#3a1503' : '#fff6e2'; if (z === 38) { c.translate(0, -914); c.fillRect(-24, -34, 40, 68); c.lineWidth = 9; c.strokeStyle = '#3a1503'; c.beginPath(); c.arc(17, 2, 19, -1.4, 1.4); c.stroke(); c.fillStyle = '#fff6e2'; c.beginPath(); for (const x of [-20, -4, 12]) c.arc(x, -36, 13, 0, 7); c.fill(); } else { c.font = '600 104px Barlow'; c.fillText(K.ZAHL(z), 0, -908); } c.restore(); }); });
    // Ring von oben gesehen, Bild liegt eben darauf
    const eben = (p, m) => { const g = dreh(p, 156), q = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < q.count; i++) u.setXY(i, .5 + q.getX(i) / 1.96, .5 - q.getZ(i) / 1.96); return netz(g, m, D); }, PM = new T.MeshPhysicalMaterial({ map: scheibe, roughness: .6, clearcoat: .12, clearcoatRoughness: .3, envMapIntensity: .22, side: T.DoubleSide });
    eben([[.765, .02], [.98, .056]], PM); eben([[.55, -.05], [.765, -.05], [.7651, .02]], PM); ring(.765, .026, .007, D); ring(.978, .058, .009, D); ring(.558, -.012, .010, D);
    const steg = new T.BoxGeometry(.21, .055, .010), stege = new T.InstancedMesh(steg, GOLD, N), linien = new T.InstancedMesh(new T.BoxGeometry(.215, .006, .005), GOLD, N), M = new T.Object3D(); for (let i = 0; i < N; i++) { const w = (i + .5) * 2 * PI / N; M.rotation.set(0, -w, 0); M.position.set(.662 * cos(w), -.02, .662 * sin(w)); M.updateMatrix(); stege.setMatrixAt(i, M.matrix); M.rotation.set(0, -w, .165); M.position.set(.872 * cos(w), .041, .872 * sin(w)); M.updateMatrix(); linien.setMatrixAt(i, M.matrix); } stege.castShadow = true; const st = new T.Group(); st.add(stege, linien); st.rotation.y = PI / 2; D.add(st);
    netz(dreh([[.557, -.03], [.50, .02], [.36, .09], [.22, .15], [.14, .17]], 128), HOLZ, D); ring(.42, .064, .006, D); ring(.30, .119, .006, D); netz(dreh([[.15, .16], [.15, .19], [.11, .21], [.055, .24], [.045, .33], [.075, .36], [.085, .39], [.06, .43], [.03, .45], [.04, .48], [.03, .51], [.001, .52]], 48), GOLD, D);
    for (let i = 0; i < 4; i++) { const w = i * PI / 2 + PI / 4, a = netz(new T.CylinderGeometry(.015, .015, .22, 10), GOLD, D); a.rotation.set(0, -w, PI / 2); a.position.set(.15 * cos(w), .35, .15 * sin(w)); const o = netz(new T.SphereGeometry(.034, 16, 12), GOLD, D); o.position.set(.265 * cos(w), .34, .265 * sin(w)); }
    const boden = netz(new T.CircleGeometry(6, 64), new T.MeshStandardMaterial({ map: filz('#2c0308', '#7a0c1c'), roughness: .95, envMapIntensity: .2 }), S, false); boden.rotation.x = -PI / 2; boden.position.y = -.2;
    const kugel = netz(new T.SphereGeometry(.043, 28, 20), new T.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .12, clearcoat: 1 }), G); let w0 = random() * 6; D.rotation.y = -w0; const lage = (w, r, y) => kugel.position.set(r * sin(w), y, -r * cos(w)); lage(.6, 1.165, .205);
    // Höhe der Bahn je nach Abstand zur Mitte
    const bahn = r => r > 1.1 ? .12 + (r - 1.1) * .72 + .043 : r > .985 ? .065 + (r - .985) * .45 + .043 : r > .765 ? .02 + (r - .765) * .165 + .043 : -.05 + .043;
    rad = { // Ergebnis steht vorher fest: Die Kugel läuft so aus, dass sie im Fach der Zahl landet
      lauf(zahl, ton) { const ms = (ruhig ? 900 : 8200) * api.tempo, TL = .8, idx = K.KESSEL.indexOf(zahl) * 2 * PI / N, a0 = w0, rot = p => a0 + 9.5 * (1 - (1 - min(1, p * .82)) ** 2), ziel = rot(TL) + idx; let knack = 0;
        return weg(ms, (_, p) => { const a = rot(p); D.rotation.y = -a; let r, w, y; if (p < TL) { const x = p / TL, q = max(0, (x - .64) / .36), s = q * 4.5, h = Math.abs(sin(s * PI)); w = ziel - 2 * PI * 9 * (1 - x) ** 1.75; r = q < .32 ? 1.165 - .13 * (q / .32) ** 2 : 1.035 - (1.035 - .665) * min(1, (q - .32) / .68) ** .8; y = bahn(r) + (q > .3 ? .13 * h * (1 - q) ** .7 : 0); if (s > knack + 1.4) { knack++; ton('gbklack'); } } else { const q = (p - TL) / (1 - TL); w = a + idx + .06 * sin(q * 22) * (1 - q) ** 3; r = .665 + .02 * sin(q * 16) * (1 - q) ** 2; y = bahn(.665) + .05 * Math.abs(sin(q * PI * 3)) * (1 - q) ** 3; if (knack < 90) { knack = 90; ton('gbklack'); } } lage(w, r, y); rad.w = w; if (rad.nah) { const f = rad.nah(p); if (f) setz(f.p, f.z); } }, { e: p => p }).then(() => { w0 = rot(1) % (2 * PI); D.rotation.y = -w0; lage(w0 + idx, .665, bahn(.665)); zeichne(); }); },
      ort: () => kugel.position.clone(), w: 0, nah: null };
  }

  linse();
  return Object.assign(api, { V, R, karte, haufen, kamera, stand, setz, rad, weg, zeichne, einpassen, A, Bz, WEICH, marke(e, o) { marken.set(e, o); zeichne(); return e; }, ohne(e) { marken.delete(e); }, ohnemarken() { marken.clear(); },
    zeige(o) { const p = o.clone().project(C), b = R.domElement; return [(p.x + 1) / 2 * b.clientWidth, (1 - p.y) / 2 * b.clientHeight]; },
    ende() { an = false; cancelAnimationFrame(laeuft); waechter.disconnect(); wege.clear(); marken.clear(); S.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !Object.values(vorn).includes(o.geometry) && o.geometry !== ruecken && o.geometry !== kante && !Object.values(chipform).includes(o.geometry)) o.geometry.dispose(); }); S.environment?.dispose(); R.dispose(); R.forceContextLoss(); R.domElement.remove(); } });
};
