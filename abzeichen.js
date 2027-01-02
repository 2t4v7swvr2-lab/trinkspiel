'use strict';
// Meilensteine und Abzeichen im Profil, gezeichnet als Kronkorken. Gezählt wird in der Datenbank (update-meilensteine.sql).
const LEVELS = [
  ['Noch offen', ['#5c5866', '#3b3843', '#24222a'], '#7d7888'],
  ['Bronze', ['#ffc79c', '#c9753f', '#74380f'], '#3d1a05'],
  ['Silber', ['#ffffff', '#c3cad6', '#737d90'], '#262c38'],
  ['Gold', ['#fff2b0', '#f7bb22', '#9c6400'], '#4a2b00'],
  ['Platin', ['#eafffb', '#7fd0cb', '#2c737b'], '#08312f'],
  ['Diamant', ['#fbeaff', '#a98bff', '#4a35c9'], '#1b0f66'],
];
const SIGNS = {      // i: Farbe des Zeichens, h: Farbe der Aussparungen
  kamera: (i, h) => `<path d="M31 38h8l4-6h14l4 6h8q5 0 5 5v20q0 5-5 5H31q-5 0-5-5V43q0-5 5-5z" fill="${i}"/><circle cx="50" cy="52" r="10.500" fill="${h}"/><circle cx="50" cy="52" r="6" fill="${i}"/>`,
  krug: (i, h) => `<path d="M58 46h7q5 0 5 5v9q0 5-5 5h-7" fill="none" stroke="${i}" stroke-width="5"/><path d="M31 40h28v27q0 4-4 4H35q-4 0-4-4z" fill="${i}"/><g fill="${i}"><circle cx="33" cy="37" r="6.500"/><circle cx="44" cy="33" r="8"/><circle cx="55" cy="36" r="7"/></g><path d="M38 49v14M45 49v14M52 49v14" stroke="${h}" stroke-width="3.200" stroke-linecap="round"/>`,
  maske: (i, h) => `<path d="M25 39q13-6 25 0 12-6 25 0 2 15-5 23-8 8-15 1-3-4-5-4t-5 4q-7 7-15-1-7-8-5-23z" fill="${i}"/><path d="M31 49q7-8 14 1-7 6-14-1zM69 49q-7-8-14 1 7 6 14-1z" fill="${h}"/>`,
  lenkrad: i => `<circle cx="50" cy="51" r="20" fill="none" stroke="${i}" stroke-width="6"/><path d="M32 47q18-6 36 0M50 54v15" fill="none" stroke="${i}" stroke-width="6"/><circle cx="50" cy="51" r="7.500" fill="${i}"/>`,
  karten: (i, h) => `<rect x="33" y="33" width="24" height="34" rx="4" fill="${i}" transform="rotate(-16 45 50)"/><rect x="43" y="33" width="25" height="36" rx="4" fill="${i}" stroke="${h}" stroke-width="3" transform="rotate(11 55 51)"/><path d="M51 46q1-5 6-4 5 2 3 6-1 2-3.500 3.500-1.500 1-1.500 3" fill="none" stroke="${h}" stroke-width="3.200" stroke-linecap="round"/><circle cx="54" cy="60" r="2.200" fill="${h}"/>`,
  detektiv: i => `<path d="M35 44q1-16 8-16 7 4 14 0 7 0 8 16z" fill="${i}"/><ellipse cx="50" cy="45" rx="25" ry="4.500" fill="${i}"/><g fill="${i}"><circle cx="40" cy="59" r="8"/><circle cx="60" cy="59" r="8"/></g><path d="M44 57q6-4 12 0" fill="none" stroke="${i}" stroke-width="3.500"/>`,
  lupe: i => `<circle cx="46" cy="46" r="14" fill="none" stroke="${i}" stroke-width="6"/><path d="M58 58l11 11" stroke="${i}" stroke-width="9" stroke-linecap="round"/><path d="M39 45q1-6 7-7" fill="none" stroke="${i}" stroke-width="3" stroke-linecap="round"/>`,
  bus: (i, h) => `<path d="M33 64h9v5q0 3-3 3h-3q-3 0-3-3zM58 64h9v5q0 3-3 3h-3q-3 0-3-3zM25 41h4v10h-4zM71 41h4v10h-4z" fill="${i}"/><rect x="30" y="29" width="40" height="38" rx="7" fill="${i}"/><rect x="35" y="37" width="30" height="14" rx="3" fill="${h}"/><circle cx="38" cy="59" r="3.200" fill="${h}"/><circle cx="62" cy="59" r="3.200" fill="${h}"/>`,
  hufeisen: (i, h) => `<path d="M37 70C24 52 28 29 50 29s26 23 13 41" fill="none" stroke="${i}" stroke-width="11"/><path d="M29 70h13M58 70h13" stroke="${i}" stroke-width="6"/><g fill="${h}"><circle cx="34" cy="56" r="2.300"/><circle cx="33.500" cy="45" r="2.300"/><circle cx="40" cy="35" r="2.300"/><circle cx="60" cy="35" r="2.300"/><circle cx="66.500" cy="45" r="2.300"/><circle cx="66" cy="56" r="2.300"/></g>`,
  klee: (i, h) => `<g fill="${i}">${[0, 90, 180, 270].map(a => `<path d="M49 48C38 42 33 34 39 29q6-4 10 2 4-6 10-2c6 5 1 13-10 19z" transform="rotate(${a} 49 48)"/>`).join('')}</g><path d="M36 35l26 26M62 35L36 61" stroke="${h}" stroke-width="2.400"/><path d="M50 50q4 14 14 21" fill="none" stroke="${i}" stroke-width="4.500" stroke-linecap="round"/>`,
  prost: (i, h) => `<g transform="rotate(16 40 52)"><path d="M32 29h15l-1.500 19q-1 7-6 7t-6-7z" fill="${i}"/><path d="M39.500 54v17M33 72h13" stroke="${i}" stroke-width="3.400" stroke-linecap="round"/><path d="M34 37h11" stroke="${h}" stroke-width="2.400"/></g><g transform="rotate(-16 60 52)"><path d="M53 29h15l-1.500 19q-1 7-6 7t-6-7z" fill="${i}"/><path d="M60.500 54v17M54 72h13" stroke="${i}" stroke-width="3.400" stroke-linecap="round"/><path d="M55 37h11" stroke="${h}" stroke-width="2.400"/></g><path d="M50 18v6M41 20l2.500 5M59 20l-2.500 5" stroke="${i}" stroke-width="3" stroke-linecap="round"/>`,
  flipper: (i, h) => `<path d="M25 57q3-6 9-3l15 12q3 4-2 5L29 67q-6-3-4-10zM75 57q-3-6-9-3L51 66q-3 4 2 5l18-4q6-3 4-10z" fill="${i}"/><circle cx="50" cy="41" r="11" fill="${i}"/><path d="M44 39q1-5 6-5" fill="none" stroke="${h}" stroke-width="3" stroke-linecap="round"/>`,
  turm: (i, h) => `<g fill="${i}"><rect x="31" y="57" width="38" height="14" rx="3"/><rect x="34" y="41" width="38" height="14" rx="3"/><rect x="30" y="25" width="38" height="14" rx="3"/></g><path d="M43 31h12M47 47h12M44 63h12" stroke="${h}" stroke-width="4" stroke-linecap="round"/>`,
  shaker: (i, h) => `<g transform="rotate(14 50 50)"><path d="M44 23h12v6H44zM38 31h24l2 9H36zM36 43h28l-5 29q-.5 3-4 3H45q-3.500 0-4-3z" fill="${i}"/><path d="M44 50l2 17" stroke="${h}" stroke-width="3" stroke-linecap="round"/></g>`,
  hahn: (i, h) => `<path d="M46 23h10l-2 15h-6zM30 40h38q5 0 5 5v9h-9v-4H30zM63 57h11l-2 6h-7z" fill="${i}"/><path d="M30 36v18" stroke="${i}" stroke-width="5" stroke-linecap="round"/><path d="M34 60h20l-2 14H36z" fill="${i}"/><path d="M38 65h12" stroke="${h}" stroke-width="2.600"/>`,
  haus: (i, h) => `<path d="M50 25l27 23h-7v23H30V48h-7z" fill="${i}"/><path d="M44 71V56q0-3 3-3h6q3 0 3 3v15z" fill="${h}"/>`,
  pfeil: (i, h) => `<circle cx="47" cy="53" r="21" fill="none" stroke="${i}" stroke-width="5"/><circle cx="47" cy="53" r="11" fill="none" stroke="${i}" stroke-width="4"/><path d="M47 53l20-20" stroke="${h}" stroke-width="8"/><path d="M47 53l19-19" stroke="${i}" stroke-width="4" stroke-linecap="round"/><path d="M62 30l9-8 1 7 7 1-8 9-8-1z" fill="${i}"/>`,
  stern: i => `<path d="M50 24l8 17 18 2-13 13 3 18-16-9-16 9 3-18-13-13 18-2z" fill="${i}"/>`,
};
// Rand mit 21 Zacken wie beim echten Kronkorken
const EDGE = (() => { const n = 21, p = (r, a) => `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`, s = Math.PI / n; let d = `M${p(45, -s)}`; for (let i = 0; i < n; i++) d += `Q${p(52.500, 2 * i * s)} ${p(45, (2 * i + 1) * s)}`; return `${d}z`; })();
const RIBS = Array.from({ length: 21 }, (_, i) => `<path d="M50 5.500v6.500" transform="rotate(${((i + .5) * 360 / 21).toFixed(1)} 50 50)"/>`).join('');
let capId = 0;
function cap(sign, [hell, mitte, dunkel], ink, face) {      // face: Lackfarbe der Abzeichen, sonst blankes Metall
  const a = `kk${++capId}`, b = `${a}b`, [f1, f2] = face || [hell, mitte];
  return `<svg class="kork" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${a}" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="${hell}"/><stop offset=".5" stop-color="${mitte}"/><stop offset="1" stop-color="${dunkel}"/></linearGradient><radialGradient id="${b}" cx=".35" cy=".25" r=".95"><stop stop-color="${f1}"/><stop offset=".65" stop-color="${f2}"/><stop offset="1" stop-color="${face ? f2 : dunkel}"/></radialGradient></defs>
    <path d="${EDGE}" fill="url(#${a})"/><g stroke="${dunkel}" stroke-width="2.200" stroke-linecap="round" opacity=".75">${RIBS}</g><circle cx="50" cy="50" r="37.500" fill="${dunkel}" opacity=".55"/><circle cx="50" cy="50" r="36" fill="url(#${b})"/><circle cx="50" cy="50" r="33" fill="none" stroke="${hell}" stroke-opacity=".5" stroke-width="1.200"/>
    <g opacity=".5" transform="translate(0 1.400)">${SIGNS[sign](face ? '#000' : hell, f2)}</g>${SIGNS[sign](ink, f2)}<path d="M21 42q5-17 22-22" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.500" stroke-linecap="round"/></svg>`;
}
const STONES = [      // Zähler vom Server, Name, Zeichen, Stufen von Bronze bis Diamant
  ['bilder', 'Bilder', 'kamera', [10, 50, 100, 250, 500]],
  ['drinks', 'Getränke gesamt', 'krug', [10, 50, 100, 250, 500]],
  ['luegner', 'Finde den Lügner', 'maske', [5, 25, 50, 100, 200]],
  ['bus', 'Busfahrer', 'lenkrad', [5, 25, 50, 100, 200]],
  ['picolo', 'Picolo', 'karten', [5, 25, 50, 100, 200]],
  ['pferde', 'Pferderennen', 'hufeisen', [5, 25, 50, 100, 200]],
];
const BADGES = [      // Zähler, Name, wofür, Zeichen, nötige Anzahl, Lackfarbe
  ['luege', 'Meisterlügner', 'Dreimal als Lügner davongekommen', 'detektiv', 3, ['#ff6a5c', '#c3142c']],
  ['spuer', 'Kommissar', 'Fünfmal den Lügner erkannt', 'lupe', 5, ['#5cb4ff', '#1457c4']],
  ['fahrer', 'Stammfahrer', 'Fünfmal Busfahrer gewesen', 'bus', 5, ['#ff9d4a', '#d0510a']],
  ['glueck', 'Glückspilz', 'Die Busfahrt beim ersten Versuch geschafft', 'klee', 1, ['#5fdc7e', '#118040']],
  ['flipper', 'Flipperkönig', 'Fünf Millionen Punkte beim Flipper', 'flipper', 5000000, ['#d77bff', '#6d1fc0']],
  ['bierturm', 'Turmbauer', 'Einen Turm aus 25 Kästen gebaut', 'turm', 25, ['#ffcf5a', '#c98500']],
  ['barkeeper', 'Chef der Bar', '800 € Trinkgeld an einem Abend', 'shaker', 800, ['#4fd6c4', '#0c7a75']],
  ['zapf', 'Zapfmeister', '5.000 Punkte bei Perfekt gezapft', 'hahn', 5000, ['#6fa8ff', '#1d3fb0']],
  ['heimweg', 'Heimgekommen', '3.000 Meter nach Hause getorkelt', 'haus', 3000, ['#ff8fb8', '#b81e5c']],
  ['dart', 'Scharfschütze', 'Fünf Siege beim Dart', 'pfeil', 5, ['#7ed957', '#2b7d1c']],
  ['solo', 'Alleskönner', 'In allen fünf Solo-Spielen einen Rekord', 'stern', 5, ['#ff7a5a', '#a5154b']],
  ['silvester', 'Silvester 2026', 'In der Silvesternacht ein Foto eingetragen', 'prost', 1, ['#5a49c8', '#1a1250'], true],      // goldener Rand
];
const levelOf = (n, steps) => steps.filter(s => n >= s).length;
const stoneCap = (sign, l) => cap(sign, LEVELS[l][1], LEVELS[l][2]);
const badgeCap = (sign, face, got, gold) => got ? cap(sign, LEVELS[gold ? 3 : 2][1], gold ? '#ffe08a' : '#fff', face) : stoneCap(sign, 0);
