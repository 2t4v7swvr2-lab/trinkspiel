'use strict';
// Zeichnungen für die vier Spiele. Hintergründe liegen als bild-*.svg daneben, das Aussehen steht in spiele.css.
let artId = 0;
// ---------- Finde den Lügner ----------
const MASK = '<svg class="mask" viewBox="0 0 124 70" aria-hidden="true"><path d="M4 6q28-10 58 2v34c-6 4-8 24-26 24C10 66 0 34 4 6z" fill="#ff9f0a"/><path d="M120 6Q92-4 62 8v34c6 4 8 24 26 24 26 0 36-32 32-60z" fill="#ff375f"/><path d="M20 32q15-16 30 2-15 14-30-2zM104 32q-15-16-30 2 15 14 30-2z" fill="#1a0d14"/></svg>';
const MASKE = '<img class="mask" src="luegner-maske.webp" width="270" height="190" alt="" draggable="false">';
const LENS = '<svg class="mask lens" viewBox="0 0 124 70" aria-hidden="true"><path d="M74 44l26 20" stroke="#2b1608" stroke-width="11" stroke-linecap="round"/><circle cx="56" cy="31" r="25" fill="#cfeaf8" stroke="#ff9f0a" stroke-width="8"/><path d="M42 27q4-11 15-12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>';
const LUPE = '<img class="mask" src="luegner-lupe.webp" width="270" height="190" alt="" draggable="false">';
const FINGER = '<img class="siegel" src="luegner-siegel.webp" width="120" height="120" alt="" draggable="false">';
const GITTER = '<img class="gitter" src="luegner-gitter.webp" width="240" height="260" alt="" draggable="false">';
const FOLDER = '<img class="mappe" src="luegner-akte.webp" width="340" height="396" alt="" draggable="false">';
const CLIP = '<svg class="clip" viewBox="0 0 26 64" aria-hidden="true"><path d="M7 54V16a7 7 0 0 1 14 0v34a4 4 0 0 1-8 0V20" fill="none" stroke="#d6dde6" stroke-width="3.500" stroke-linecap="round"/></svg>';
const RINGS = '<svg class="kringel" viewBox="0 0 160 170" preserveAspectRatio="none" aria-hidden="true"><path d="M96 8C30 0 6 46 10 102c4 52 34 66 88 60 52-6 58-44 50-98C141 14 110-4 74 12" pathLength="1" fill="none" stroke="#d3202a" stroke-width="6" stroke-linecap="round"/></svg>';
// Strichliste: je fünf Striche ein Bündel
const strokes = n => { const w = Math.ceil(n / 5) * 58; let s = ''; for (let i = 0; i < n; i++) { const x = Math.floor(i / 5) * 58, j = i % 5; s += j < 4 ? `<path d="M${x + 7 + j * 11} ${4 + j % 2}l${j % 2 ? 1 : -1} 27"/>` : `<path class="quer" d="M${x + 1} 27l47-17"/>`; } return n ? `<svg class="striche" viewBox="0 0 ${w} 36" width="${w * .75}" height="27" preserveAspectRatio="xMinYMid meet" aria-hidden="true">${s}</svg>` : ''; };

// ---------- Busfahrer ----------
const FRONT = '<ellipse cx="150" cy="344" rx="146" ry="12" fill="#000" opacity=".4"/><rect x="34" y="300" width="46" height="46" rx="9" fill="#101014"/><rect x="220" y="300" width="46" height="46" rx="9" fill="#101014"/><path d="M22 40Q24 8 60 6h180q36 2 38 34l8 250H14z" fill="#fc0"/><path d="M22 40Q24 8 60 6h180q36 2 38 34l1 14H21z" fill="#ffe066"/><path d="M14 262h272l4 44q0 10-10 10H20q-10 0-10-10z" fill="#e79a00"/><rect x="34" y="70" width="232" height="140" rx="16" fill="#101426"/><rect x="40" y="76" width="220" height="128" rx="12" fill="#2f4a7a"/><rect x="-2" y="96" width="22" height="48" rx="8" fill="#101014"/><rect x="280" y="96" width="22" height="48" rx="8" fill="#101014"/><g fill="#e79a00"><circle cx="58" cy="242" r="23"/><circle cx="242" cy="242" r="23"/></g><g fill="#fff6cf"><circle cx="58" cy="242" r="18"/><circle cx="242" cy="242" r="18"/></g><path d="M96 230h108M96 242h108M96 254h108" stroke="#b87900" stroke-width="5" stroke-linecap="round"/><rect x="98" y="276" width="104" height="26" rx="4" fill="#fff" stroke="#111" stroke-width="2"/><path d="M98 280q0-4 4-4h10v26h-10q-4 0-4-4z" fill="#1c50b4"/><text x="157" y="296" text-anchor="middle" font-family="Schildschrift" font-weight="900" font-size="18" fill="#111">PR OST 4</text>';
// Bus von vorne mit dem Gesicht am Steuer, guests sitzen dahinter
const busFront = (driver, guests = [], text = 'Endstation Kater') => `<div class="front"><svg viewBox="-4 0 308 358" aria-hidden="true">${FRONT}</svg><span class="ziel">${text}</span>${guests.slice(0, 2).map((g, i) => `<span class="gast g${i}">${g}</span>`).join('')}<span class="fahrer">${driver}</span><svg class="lenker" viewBox="0 0 220 60" aria-hidden="true"><path d="M0 34h220v14q0 12-12 12H12Q0 60 0 48z" fill="#15192b"/><path d="M58 60a52 44 0 0 1 104 0" fill="none" stroke="#050507" stroke-width="10"/></svg></div>`;
// Bus von der Seite, schleudernd
const busSide = (driver, guests) => `<div class="side"><svg viewBox="0 0 336 206" aria-hidden="true"><path d="M8 40Q8 14 34 14h262q28 0 32 30l6 78v40q0 10-10 10H18q-10 0-10-10z" fill="#ffd838" stroke="#111" stroke-width="5"/><path d="M8 126h326v36q0 10-10 10H18q-10 0-10-10z" fill="#f09a00"/><path d="M8 126h326" stroke="#111" stroke-width="4"/><g fill="#9fd3f3" stroke="#111" stroke-width="4"><rect x="24" y="38" width="60" height="66" rx="9"/><rect x="94" y="38" width="60" height="66" rx="9"/><rect x="164" y="38" width="60" height="66" rx="9"/><path d="M236 38h70q10 0 12 14l5 56h-87z"/></g><g fill="#111"><circle cx="76" cy="174" r="29"/><circle cx="262" cy="174" r="29"/></g><g fill="#d5d8e0"><circle cx="76" cy="174" r="12"/><circle cx="262" cy="174" r="12"/></g><rect x="318" y="134" width="16" height="14" rx="4" fill="#fff6cf"/></svg>${guests.slice(0, 3).map((g, i) => `<span class="gast g${i}">${g}</span>`).join('')}<span class="fahrer">${driver}</span><svg class="rauch" viewBox="0 0 90 60" aria-hidden="true"><g fill="#e8e6df"><circle cx="58" cy="34" r="17"/><circle cx="34" cy="26" r="22"/><circle cx="14" cy="38" r="13"/></g></svg></div>`;
const WHEEL = '<svg class="rad" viewBox="0 0 280 170" aria-hidden="true"><circle cx="140" cy="140" r="122" fill="none" stroke="#07070a" stroke-width="30"/><circle cx="140" cy="140" r="122" fill="none" stroke="#3a3b46" stroke-width="22"/><path d="M25 140q115-46 230 0" fill="none" stroke="#3a3b46" stroke-width="24"/><circle cx="140" cy="126" r="38" fill="#fc0"/><circle cx="140" cy="126" r="32" fill="#fff3d9"/><path d="M128 111v30M136.500 111v30M145 111v30M153.500 111v30M119 136l43-20" stroke="#c8321f" stroke-width="4.500" stroke-linecap="round"/></svg>';
const ROAD = '<svg class="fahrbahn" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M195 412V844" stroke="#fff3d9" stroke-width="9" stroke-dasharray="34 30"/></svg>';
const arrow = d => `<svg class="pfeil" viewBox="0 0 100 100" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
const ARROWS = { hoch: arrow('M50 10L88 50H65v40H35V50H12z'), tief: arrow('M50 90L12 50h23V10h30v40h23z'), innen: arrow('M4 38h20V20l28 30-28 30V62H4zM96 38H76V20L48 50l28 30V62h20z'), aussen: arrow('M46 38H30V20L2 50l28 30V62h16zM54 38h16V20l28 30-28 30V62H54z') };

// ---------- Picolo ----------
// Bierdeckel: Farbring mit Schrift im Bogen, der Inhalt liegt als Text darüber
// Bierdeckel als 3D-Bild. Sitzt unten ein Gesicht auf dem Rand, fehlt dort das Wort Picolo.
const pbild = (n, w, h, cls = '') => `<img class="${cls}" src="picolo-${n}.webp" width="${w}" height="${h}" alt="" draggable="false">`;
const coaster = art => pbild(`deckel-${art}`, 344, 344, 'deckel');
const MIC = '<svg class="mikro" viewBox="0 0 96 126" aria-hidden="true"><path d="M34 54L8 108q-3 8 5 11 7 3 11-4l28-54z" fill="#2b2d36"/><circle cx="56" cy="34" r="27" fill="#aeb6c4"/><path d="M34 18q22 6 44 32M46 8q22 8 36 28M30 34q14 6 28 26" stroke="#6b7484" stroke-width="3" fill="none"/><path d="M30 46l28 16-6 8-26-15z" fill="#fc0"/></svg>';
// Glas, das zu f (0 bis 1) voll ist
// f: wie voll das Glas ist, 0 bis 1. Das Bier ist ein eigenes Bild über dem leeren Krug und wird von oben abgeschnitten.
const beer = f => `<span class="bier f${Math.round(f * 10)}">${pbild('krug-leer', 200, 260)}${f > 0 ? pbild('krug-voll', 200, 260, 'voll') + pbild('krug-schaum', 200, 260, 'schaum') : ''}</span>`;

// ---------- Pferderennen ----------
// Vier Pferde, eins je Farbe: 0 Kreuz, 1 Pik, 2 Herz, 3 Karo.
// Gerendert, 3D: steed steht schräg (Wetten, Ziel), racer galoppiert auf der Bahn (8 Bilder nebeneinander, spiele.css schaltet weiter)
const rider = face => face ? `<span class="reiter">${face}</span>` : '';
const steed = (h, face = '') => `<span class="steed"><img alt="" src="pferde-held${h}.webp">${rider(face)}</span>`;
const racer = (h, face = '') => `<span class="racer"><span><img alt="" src="pferde-lauf${h}.webp"></span>${rider(face)}</span>`;
