'use strict';
// QR-Code für den Einladungslink, auf dem Handy selbst gezeichnet. Byte-Modus, Fehlerkorrektur M, Größen 4 bis 6 (bis 106 Zeichen).
const QR = (() => {
  const GR = { 4: [2, 32, 18], 5: [2, 43, 24], 6: [4, 27, 16] };      // Blöcke, Datenbytes je Block, Prüfbytes je Block
  const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 285 : 0); }
  const mal = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
  function pruef(d, n) {
    let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; g.forEach((c, j) => { h[j + 1] ^= mal(c, EXP[i]); }); g = h; }
    const r = [...d, ...Array(n).fill(0)]; for (let i = 0; i < d.length; i++) { const f = r[i]; if (f) g.forEach((c, j) => { r[i + j] ^= mal(c, f); }); }
    return r.slice(d.length);
  }
  function muster(text) {
    const b = [...new TextEncoder().encode(text)], v = [4, 5, 6].find(v => b.length <= GR[v][0] * GR[v][1] - 2); if (!v) return null;
    const [bl, je, ec] = GR[v], platz = bl * je, bits = [0, 1, 0, 0], zu = (n, k) => { for (let i = k - 1; i >= 0; i--) bits.push(n >> i & 1); };
    zu(b.length, 8); b.forEach(x => zu(x, 8)); for (let i = 0; i < 4 && bits.length < platz * 8; i++) bits.push(0); while (bits.length % 8) bits.push(0);
    const d = []; for (let i = 0; i < bits.length; i += 8) d.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; d.length < platz; i++) d.push(i % 2 ? 17 : 236);
    const B = Array.from({ length: bl }, (_, i) => d.slice(i * je, i * je + je)), E = B.map(x => pruef(x, ec)), strom = [];
    for (let i = 0; i < je; i++) B.forEach(x => strom.push(x[i])); for (let i = 0; i < ec; i++) E.forEach(x => strom.push(x[i]));
    const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(null)), setz = (y, x, w) => { if (y >= 0 && x >= 0 && y < n && x < n) m[y][x] = w; };
    for (const [y, x] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) { const r = Math.max(Math.abs(i - 3), Math.abs(j - 3)); setz(y + i, x + j, +(r !== 2 && r < 4)); }
    for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) setz(n - 7 + i, n - 7 + j, +(Math.max(Math.abs(i), Math.abs(j)) !== 1));
    for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = +(i % 2 === 0);
    const fest = m.map(z => z.map(x => x !== null)); for (let i = 0; i < 9; i++) { fest[8][i] = fest[i][8] = true; if (i < 8) fest[8][n - 1 - i] = fest[n - 1 - i][8] = true; }
    let k = 0; for (let x = n - 1, auf = true; x > 0; x -= 2) { if (x === 6) x--; for (let i = 0; i < n; i++) { const y = auf ? n - 1 - i : i; for (const c of [x, x - 1]) if (!fest[y][c]) { m[y][c] = strom[k >> 3] >> (7 - k % 8) & 1; k++; } } auf = !auf; }
    const MASKE = [(y, x) => (y + x) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2];
    const fertig = MASKE.map((f, q) => {
      const o = m.map((z, y) => z.map((w, x) => fest[y][x] ? w : w ^ +(f(y, x) === 0))); let r = q << 10; for (let i = 14; i > 9; i--) if (r >> i & 1) r ^= 1335 << (i - 10); const w = (q << 10 | r) ^ 21522;      // Stufe M = 00
      for (let i = 0; i < 15; i++) { const a = w >> i & 1; o[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = a; o[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = a; } o[n - 8][8] = 1;
      let s = 0, an = 0; for (let y = 0; y < n; y++) for (const z of [x => o[y][x], x => o[x][y]]) { let lauf = 1; for (let x = 1; x <= n; x++) if (x < n && z(x) === z(x - 1)) lauf++; else { if (lauf > 4) s += lauf - 2; lauf = 1; } }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { an += o[y][x]; if (y && x && o[y][x] + o[y - 1][x] + o[y][x - 1] + o[y - 1][x - 1] in { 0: 1, 4: 1 }) s += 3; }
      return [s + Math.floor(Math.abs(an / n / n - .5) * 20) * 10, o];
    }).sort((a, b) => a[0] - b[0])[0][1];
    return fertig;
  }
  const bild = text => { const m = muster(text); if (!m) return ''; const n = m.length + 8; return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="QR-Code mit dem Einladungslink" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#140b10" d="${m.map((z, y) => z.map((w, x) => w ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')}"/></svg>`; };
  return { bild };
})();
