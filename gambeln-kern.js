'use strict';
// Casino, Regeln ohne Anzeige: Karten, Poker (Texas Hold'em), Blackjack, Roulette, Slots, Shop.
// Eine Karte ist eine Zahl von 0 bis 51: Wert = k % 13 (0 = Zwei, 12 = Ass), Farbe = Herz, Karo, Pik, Kreuz.
// Entschieden wird alles auf dem Server (update-casino.sql) nach denselben Regeln. Hier braucht sie die Anzeige.
const GBK = (() => {
  const WERT = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'], FARBE = ['h', 'k', 'p', 't'];
  const EINZ = ['Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Bube', 'Dame', 'König', 'Ass'];
  const MEHR = ['Zweien', 'Dreien', 'Vieren', 'Fünfen', 'Sechsen', 'Siebenen', 'Achten', 'Neunen', 'Zehnen', 'Buben', 'Damen', 'Könige', 'Asse'];
  const zufall = n => { const a = new Uint32Array(1), g = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= g); return a[0] % n; };
  const wahl = l => l[zufall(l.length)];
  const mischen = l => { for (let i = l.length - 1; i > 0; i--) { const j = zufall(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const stapel = () => mischen(Array.from({ length: 52 }, (_, i) => i));

  // ---------- Poker ----------
  const vergleich = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  // Fünf Karten als Liste zum Vergleichen: [Art, wichtigste Karte, …]
  const fuenf = k => {
    const z = Array(13).fill(0); for (const c of k) z[c % 13]++;
    const w = [...new Set(k.map(c => c % 13))].sort((a, b) => z[b] - z[a] || b - a), m = w.map(x => z[x]).join('');
    const flush = k.every(c => (c / 13 | 0) === (k[0] / 13 | 0));
    const hoch = m !== '11111' ? -1 : w[0] - w[4] === 4 ? w[0] : w[0] === 12 && w[1] === 3 ? 3 : -1;     // A-2-3-4-5 zählt als Straße bis Fünf
    if (hoch >= 0) return flush ? [8, hoch] : [4, hoch];
    return [m === '41' ? 7 : m === '32' ? 6 : flush ? 5 : m === '311' ? 3 : m === '221' ? 2 : m === '2111' ? 1 : 0, ...w];
  };
  const blatt = k => {
    if (k.length < 5) { const a = k.map(c => c % 13); return a.length === 2 && a[0] === a[1] ? { wert: [1], name: 'Paar ' + MEHR[a[0]], karten: k } : { wert: [0], name: 'Höchste Karte ' + EINZ[Math.max(...a)], karten: [] }; }
    let best = null, wer = null; const n = k.length;
    for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++) for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) { const h = [k[a], k[b], k[c], k[d], k[e]], w = fuenf(h); if (!best || vergleich(w, best) > 0) { best = w; wer = h; } }
    const [art, x, y] = best, zaehl = c => wer.filter(o => o % 13 === c % 13).length;
    const name = ['Höchste Karte ' + EINZ[x], 'Paar ' + MEHR[x], `Zwei Paare, ${MEHR[x]} und ${MEHR[y]}`, 'Drilling ' + MEHR[x], 'Straße bis ' + EINZ[x], 'Flush', `Full House, ${MEHR[x]} und ${MEHR[y]}`, 'Vierling ' + MEHR[x], x === 12 ? 'Royal Flush' : 'Straight Flush'][art];
    return { wert: best, name, karten: art === 0 ? wer.filter(c => c % 13 === x) : art < 4 || art === 7 ? wer.filter(c => zaehl(c) > 1) : wer };
  };
  class Poker {
    constructor(sitze, sb, geber) {
      this.s = sitze.map(x => ({ id: x.id, stack: x.stack, karten: [], einsatz: 0, gesamt: 0, raus: false, dran: false, tat: '' }));
      this.sb = sb; this.bb = sb * 2; this.geber = geber % this.s.length; this.deck = stapel(); this.tisch = []; this.strasse = 0;
      const n = this.s.length; for (let r = 0; r < 2; r++) for (const x of this.s) x.karten.push(this.deck.pop());
      const k = n === 2 ? this.geber : (this.geber + 1) % n, g = (k + 1) % n; this.klein = k; this.gross = g;
      this.setze(this.s[k], this.sb); this.setze(this.s[g], this.bb); this.hoch = this.bb; this.schritt = this.bb; this.zug = g;
    }
    setze(x, n) { n = Math.min(n, x.stack); x.stack -= n; x.einsatz += n; x.gesamt += n; return n; }
    get pott() { return this.s.reduce((a, x) => a + x.gesamt, 0); }
    get aktiv() { return this.s.filter(x => !x.raus); }
    mit(x) { return Math.min(x.stack, this.hoch - x.einsatz); }
    mindest(x) { return Math.min(x.stack + x.einsatz, this.hoch + this.schritt); }
    // Was als Nächstes passiert: 'dran' (this.zug), 'karten' (neue Karten liegen) oder 'ende'
    weiter() {
      if (this.aktiv.length === 1) return 'ende';
      const n = this.s.length, kann = this.aktiv.filter(x => x.stack > 0).length;
      for (let i = 1; i <= n; i++) { const j = (this.zug + i) % n, x = this.s[j]; if (!x.raus && x.stack > 0 && (x.einsatz < this.hoch || (!x.dran && kann > 1))) { this.zug = j; return 'dran'; } }
      if (this.strasse === 3) return 'ende';
      this.strasse++; this.deck.pop(); for (let i = this.strasse === 1 ? 3 : 1; i; i--) this.tisch.push(this.deck.pop());
      for (const x of this.s) { x.einsatz = 0; x.dran = false; if (!x.raus) x.tat = ''; }
      this.hoch = 0; this.schritt = this.bb; this.zug = this.geber; return 'karten';
    }
    tu(art, auf = 0) {
      const x = this.s[this.zug]; x.dran = true;
      if (art === 'pass') { x.raus = true; x.tat = 'Passt'; return; }
      if (art === 'mit' || auf <= this.hoch) { const n = this.setze(x, this.hoch - x.einsatz); x.tat = !n ? 'Schiebt' : x.stack ? 'Geht mit' : 'All-in'; return; }
      auf = Math.min(Math.max(auf, this.mindest(x)), x.stack + x.einsatz);
      const vor = this.hoch; this.setze(x, auf - x.einsatz); this.schritt = Math.max(this.schritt, x.einsatz - vor); this.hoch = Math.max(this.hoch, x.einsatz);
      if (x.einsatz > vor) for (const y of this.s) if (y !== x) y.dran = false;
      x.tat = !x.stack ? 'All-in' : vor ? 'Erhöht' : 'Setzt';
    }
    // Teilt den Pott samt Nebenpötten auf und zahlt aus. Das Haus nimmt sich 10 Prozent von allem, worum gespielt wurde.
    abrechnung() {
      const g = new Map(), hand = new Map(), offen = this.aktiv; const gib = (x, n) => g.set(x.id, (g.get(x.id) || 0) + n);
      if (offen.length > 1) for (const x of offen) hand.set(x.id, blatt([...x.karten, ...this.tisch]));
      const rest = this.s.map(x => ({ x, n: x.gesamt })), zwei = [...rest].map(r => r.n).sort((a, b) => b - a)[1] || 0, spiel = rest.reduce((a, r) => a + Math.min(r.n, zwei), 0); let haus = spiel >= 10 ? Math.floor(spiel / 10) : 0; this.haus = haus;
      for (;;) {
        const da = rest.filter(r => r.n > 0); if (!da.length) break;
        const stufe = Math.min(...da.map(r => r.n)); let topf = 0; for (const r of da) { r.n -= stufe; topf += stufe; }
        if (da.length === 1) { da[0].x.stack += topf; continue; }                       // nicht mitgegangen: Einsatz zurück
        let um = da.map(r => r.x).filter(x => !x.raus); if (!um.length) um = offen;
        if (um.length > 1) { let best = um[0]; for (const x of um) if (vergleich(hand.get(x.id).wert, hand.get(best.id).wert) > 0) best = x; um = um.filter(x => !vergleich(hand.get(x.id).wert, hand.get(best.id).wert)); }
        const ab = Math.min(haus, topf - um.length); if (ab > 0) { topf -= ab; haus -= ab; } const je = Math.floor(topf / um.length); let ueber = topf - je * um.length; for (const x of um) { const n = je + (ueber-- > 0 ? 1 : 0); x.stack += n; gib(x, n); }
      }
      this.haus -= haus; return { haus: this.haus, gewinne: [...g].map(([id, n]) => ({ id, n, hand: hand.get(id) || null })), haende: hand };
    }
  }
  // ---------- Blackjack ----------
  const punkte = k => { let s = 0, a = 0; for (const c of k) { const w = c % 13; if (w === 12) { a++; s += 11; } else s += Math.min(10, w + 2); } while (s > 21 && a) { s -= 10; a--; } return { s, weich: a > 0, bj: k.length === 2 && s === 21 }; };
  // Ergebnis einer Hand gegen die Bank: Gewinn in Chips, negativ heißt an die Bank. Bei Gleichstand kommt der Einsatz zurück, Blackjack zahlt 6 zu 5 (nicht nach dem Splitten).
  const bjzahlt = (k, bank, e, geteilt) => { const a = punkte(k), b = punkte(bank); return a.s > 21 ? -e : a.bj && !geteilt ? (b.bj ? 0 : Math.max(1, Math.floor(e * 1.2))) : b.bj ? -e : b.s > 21 || a.s > b.s ? e : a.s === b.s ? 0 : -e; };
  const darfteilen = k => k.length === 2 && punkte([k[0]]).s === punkte([k[1]]).s;
  const bankzieht = k => { const p = punkte(k); return p.s < 17 || (p.s === 17 && p.weich); };
  const darfdoppelt = k => k.length === 2 && [10, 11].includes(punkte(k).s);

  // ---------- Roulette ----------
  // 39 Fächer: 1 bis 36, dazu 0, 00 (als 37) und der Krug (als 38), bei dem die Bank alles bekommt
  const KESSEL = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 37, 15, 3, 24, 36, 13, 1, 2, 14, 35, 23, 4, 16, 38, 33, 21, 6, 18, 31, 19, 8, 12, 29, 25, 10, 27];
  const ROT = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]), echt = n => n > 0 && n < 37;
  const ZAHL = n => n === 37 ? '00' : n === 38 ? 'Krug' : String(n), FARB = n => n === 38 ? 'krug' : !echt(n) ? 'null' : ROT.has(n) ? 'rot' : 'schwarz';
  const FELD = { rot: ['Rot', 1, n => ROT.has(n)], schwarz: ['Schwarz', 1, n => echt(n) && !ROT.has(n)], gerade: ['Gerade', 1, n => echt(n) && n % 2 === 0], ungerade: ['Ungerade', 1, n => echt(n) && n % 2 === 1], tief: ['1 bis 18', 1, n => n > 0 && n < 19], hoch: ['19 bis 36', 1, n => n > 18 && echt(n)],
    d1: ['1 bis 12', 2, n => n > 0 && n < 13], d2: ['13 bis 24', 2, n => n > 12 && n < 25], d3: ['25 bis 36', 2, n => n > 24 && echt(n)], s1: ['Reihe 1', 2, n => echt(n) && n % 3 === 1], s2: ['Reihe 2', 2, n => echt(n) && n % 3 === 2], s3: ['Reihe 3', 2, n => echt(n) && n % 3 === 0] };
  for (let i = 0; i < 38; i++) FELD['n' + i] = [ZAHL(i), 35, n => n === i];
  // Was ein Spieler aus seinen Einsätzen {feld: chips} bei Zahl n unterm Strich gewinnt
  const rouletteBilanz = (e, n) => Object.entries(e).reduce((a, [f, c]) => a + (FELD[f][2](n) ? c * FELD[f][1] : -c), 0);

  // ---------- Slots (allein) ----------
  // Name und was drei gleiche auf einer Linie zahlen, mal Einsatz
  const SYMBOL = { kirsche: ['Kirschen', 1], brezel: ['Brezeln', 3], glocke: ['Glocken', 4], krug: ['Maß', 15], krone: ['Kronen', 25], sieben: ['Sieben', 100] };
  const lang = { k: 'kirsche', b: 'brezel', g: 'glocke', m: 'krug', c: 'krone', s: 'sieben' };
  const ROLLE = ['kbgkbmkgbkcgbkmbgkcs', 'bkgmbkgkbcgkbkmgbksc', 'gkbkcbgkmbkgsbkgmbkc'].map(r => [...r].map(c => lang[c]));
  const LINIEN = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]], JACKAB = 10;
  const fenster = h => h.map((s, i) => [0, 1, 2].map(z => ROLLE[i][(s + z) % 20]));      // je Walze die drei sichtbaren Bilder von oben nach unten
  const dreh = () => ROLLE.map(() => zufall(20));
  // Alle Linien mit drei gleichen Bildern. Sieben holen ab 10 Chips Einsatz den Jackpot.
  const slotGewinn = (h, einsatz, jackpot = 0) => { const f = fenster(h), t = []; LINIEN.forEach((l, i) => { const [a, b, c] = l.map((z, w) => f[w][z]); if (a === b && b === c) t.push({ linie: i, s: a, n: SYMBOL[a][1] * einsatz }); }); const jack = einsatz >= JACKAB && t.some(x => x.s === 'sieben'); return { linien: t, jack, n: t.reduce((a, x) => a + x.n, 0) + (jack ? jackpot : 0) }; };

  // ---------- Shop: alles hat eine Wirkung, die jeder sieht, aber nichts hilft beim Spielen oder in der Rangliste ----------
  // Art: kopf und rahmen (eins davon trägt man), an (ein oder aus), titel (eigener Text), streich (wirkt sofort und eine Zeit lang)
  // Reihe: Gruppe, Art, Name, Preis, kurz, lang
  const KASTEN = 5000;
  const WARE = {
    zylinder: ['Auf den Kopf', 'kopf', 'Zylinder', 400, 'Sitzt auf deinem Bild', 'Dein Profilbild trägt den Zylinder von Herrn Maß, in der Rangliste und in allen Spielen.'],
    hoerner: ['Auf den Kopf', 'kopf', 'Teufelshörner', 450, 'Sitzen auf deinem Bild', 'Deinem Profilbild wachsen Hörner, in der Rangliste und in allen Spielen.'],
    schein: ['Auf den Kopf', 'kopf', 'Heiligenschein', 500, 'Schwebt über deinem Bild', 'Über deinem Profilbild schwebt ein leuchtender Heiligenschein. Glauben muss dir das keiner.'],
    krone: ['Auf den Kopf', 'kopf', 'Krone', 900, 'Sitzt auf deinem Bild', 'Alle sehen die Krone auf deinem Profilbild, in der Rangliste und in allen Spielen.'],
    neon: ['Um dein Bild', 'rahmen', 'Neonrahmen', 700, 'Leuchtet und dreht sich', 'Um dein Profilbild läuft ein bunter Neonring, überall in der App.'],
    feuer: ['Um dein Bild', 'rahmen', 'Feuerrahmen', 1200, 'Dein Bild steht in Flammen', 'Um dein Profilbild lodern echte Flammen, überall in der App.'],
    gold: ['Um dein Bild', 'rahmen', 'Goldrahmen', 1500, 'Glänzt um dein Bild', 'Dein Profilbild bekommt einen schweren goldenen Rahmen, überall in der App.'],
    kronkorken: ['Rahmen aus dem Wirtshaus', 'rahmen', 'Kronkorken', 300, 'Frisch von der Flasche', 'Dein Profilbild sitzt in einem roten Kronkorken mit goldenem Rand.'],
    hopfen: ['Rahmen aus dem Wirtshaus', 'rahmen', 'Hopfenkranz', 350, 'Frisch gepflückt', 'Um dein Profilbild rankt sich Hopfen mit dicken Dolden.'],
    brezel: ['Rahmen aus dem Wirtshaus', 'rahmen', 'Brezelrahmen', 400, 'Ofenfrisch mit Salz', 'Um dein Profilbild ist eine Laugenbrezel geflochten, mit grobem Salz.'],
    donut: ['Rahmen aus dem Wirtshaus', 'rahmen', 'Donut', 450, 'Für den Hunger danach', 'Dein Profilbild schaut durch einen rosa Donut mit bunten Streuseln.'],
    fass: ['Rahmen aus dem Wirtshaus', 'rahmen', 'Bierfass', 500, 'Aus alter Eiche', 'Dein Profilbild steckt im Deckel eines Eichenfasses mit Eisenreifen.'],
    schaum: ['Rahmen aus dem Wirtshaus', 'rahmen', 'Schaumkrone', 600, 'Läuft gleich über', 'Um dein Profilbild perlt frisches Bier, und oben quillt der Schaum über.'],
    chip: ['Rahmen mit Glanz', 'rahmen', 'Casinochip', 550, 'Setz auf dich selbst', 'Dein Profilbild wird zum roten Casinochip mit Herz, Pik, Karo und Kreuz.'],
    rosen: ['Rahmen mit Glanz', 'rahmen', 'Rosenkranz', 650, 'Für echte Romantiker', 'Um dein Profilbild blühen rote Rosen.'],
    lorbeer: ['Rahmen mit Glanz', 'rahmen', 'Lorbeerkranz', 750, 'Für Siegertypen', 'Ein goldener Lorbeerkranz mit roter Schleife liegt um dein Profilbild.'],
    disco: ['Rahmen mit Glanz', 'rahmen', 'Discokugel', 850, 'Glitzert bei jedem Licht', 'Um dein Profilbild funkeln die Spiegel einer Discokugel.'],
    lichter: ['Rahmen mit Glanz', 'rahmen', 'Lichterrahmen', 950, 'Blinkt wie in Las Vegas', 'Um dein Profilbild blinken Glühbirnen wie an einem Casino in Las Vegas.'],
    diamant: ['Rahmen mit Glanz', 'rahmen', 'Diamantrahmen', 2500, 'Teurer geht es nicht', 'Dein Profilbild ist rundum mit funkelnden Diamanten besetzt. Mehr Angeben geht nicht.'],
    zahnrad: ['Wilde Rahmen', 'rahmen', 'Zahnradrahmen', 800, 'Dreht sich um dein Bild', 'Um dein Profilbild dreht sich ein großes Zahnrad aus Messing.'],
    krake: ['Wilde Rahmen', 'rahmen', 'Krake', 900, 'Lässt nicht mehr los', 'Eine lila Krake hält dein Profilbild mit ihren Armen fest.'],
    schlange: ['Wilde Rahmen', 'rahmen', 'Schlange', 1000, 'Windet sich um dein Bild', 'Eine grüne Schlange windet sich um dein Profilbild und züngelt.'],
    eis: ['Wilde Rahmen', 'rahmen', 'Eisrahmen', 1100, 'Eiskalt serviert', 'Um dein Profilbild wachsen glitzernde Eiskristalle, oben liegt Schnee.'],
    fluegel: ['Wilde Rahmen', 'rahmen', 'Engelsflügel', 1300, 'Dein Bild hebt ab', 'Deinem Profilbild wachsen große weiße Flügel.'],
    weltall: ['Wilde Rahmen', 'rahmen', 'Weltall', 1400, 'Planeten kreisen um dich', 'Um dein Profilbild leuchtet das Weltall, und Planeten ziehen ihre Bahn.'],
    lava: ['Wilde Rahmen', 'rahmen', 'Lavarahmen', 1600, 'Glüht und pulsiert', 'Um dein Profilbild bricht glühende Lava durch den schwarzen Fels.'],
    drache: ['Wilde Rahmen', 'rahmen', 'Drachenrahmen', 2000, 'Bewacht dein Bild', 'Ein roter Drache legt sich um dein Profilbild und breitet die Flügel aus.'],
    goldname: ['Dein Name', 'an', 'Goldener Name', 800, 'Dein Name schimmert', 'Dein Name steht überall in schimmerndem Gold.'],
    titel: ['Dein Name', 'titel', 'Eigener Titel', 1000, 'Steht unter deinem Namen', 'Such dir einen Titel aus oder schreib selbst einen. Er steht in der Rangliste unter deinem Namen, und du kannst ihn jederzeit ändern.'],
    konfetti: ['Dein Auftritt', 'an', 'Konfettikanone', 550, 'Knallt bei deinen Fotos', 'Immer wenn du ein Getränk hochlädst, regnet es bei allen Konfetti.'],
    karten: ['Dein Auftritt', 'an', 'Goldenes Kartendeck', 600, 'Für jeden Tisch mit dir', 'Sitzt du beim Poker oder Blackjack am Tisch, wird mit goldenen Karten gespielt. Das sehen alle.'],
    foto: ['Dein Auftritt', 'an', 'Goldene Fotos', 650, 'Auf der Fotowand', 'Alle deine Fotos haben auf der Fotowand einen goldenen Rand.'],
    tomate: ['Streiche', 'streich', 'Tomate', 150, 'Klebt eine Stunde', 'Wirf jemandem eine Tomate ins Profilbild. Sie klebt dort eine Stunde lang, und alle sehen sie.', 36e5],
    licht: ['Streiche', 'streich', 'Rampenlicht', 250, 'Eine Stunde nur du', 'Eine Stunde lang steht dein Bild groß im Scheinwerfer, ganz oben auf der Startseite und im Casino.', 36e5],
    spitz: ['Streiche', 'streich', 'Spitzname', 300, 'Für jemand anderen', 'Such dir jemanden aus. Die Person heißt 24 Stunden lang überall so, wie du willst.', 864e5],
  };
  // Ring ums Profilbild (deko.css). Gold, Neon und Feuer sind gezeichnet, alle anderen sind Bilder rahmen-<name>.webp.
  const ring = r => WARE[r]?.[1] !== 'rahmen' ? '' : `<kopf-rahmen class="${['gold', 'neon', 'feuer'].includes(r) ? r : `ra ra-${r}`}" aria-hidden="true"></kopf-rahmen>`;
  const TITEL = ['Highroller', 'Freibierminister', 'Bankräuber', 'Chefin vom Ganzen', 'Chef vom Ganzen', 'Trinkt nur Wasser'];
  return { WERT, FARBE, zufall, wahl, mischen, stapel, vergleich, blatt, Poker, punkte, bjzahlt, bankzieht, darfdoppelt, darfteilen, KESSEL, ROT, ZAHL, FARB, FELD, rouletteBilanz, SYMBOL, ROLLE, LINIEN, JACKAB, fenster, dreh, slotGewinn, WARE, ring, TITEL, KASTEN };
})();
if (typeof module === 'object') module.exports = GBK;
