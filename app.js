'use strict';
{
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), sheet = $('#sheet'), cam = $('#cam'), gal = $('#gal');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KINDS = { bier: 'Bier', radler: 'Radler', wein: 'Wein', sekt: 'Sekt', shot: 'Shot', longdrink: 'Mische', cocktail: 'Cocktail', anderes: 'Anderes', wasser: 'Alkoholfrei' };
const extra = k => S.extra?.find(x => x.id === k);
const kindName = k => extra(k)?.name || KINDS[k] || 'Getränk';   // Tom kann auch die festen Sorten umbenennen
const OLD = ['shot', 'cocktail', 'wasser'];        // nicht mehr zur Auswahl, nur noch für alte Einträge und als Symbol
const kinds = () => [...new Set([...Object.keys(KINDS), ...(S.extra || []).map(x => x.id)])].filter(k => k in S.points && !OLD.includes(k));
const COLORS = [['#ff9f0a', '#ff375f'], ['#64d2ff', '#0a84ff'], ['#b4f34d', '#30c04f'], ['#ffd60a', '#ff9500'], ['#f59bff', '#bf5af2'], ['#7df5e6', '#1fb5b0'], ['#ff9ac1', '#ff2d78'], ['#c3c8ff', '#5e5ce6']];
const ERR = {
  zugang: 'Dein Zugang gilt nicht mehr. Tritt der Runde neu bei.', name: 'Der Name braucht 1 bis 16 Zeichen.',
  name_vergeben: 'Der Name ist in dieser Runde schon vergeben.', name_tom: 'Tom heißt immer Tom, weil daran die Admin-Rechte hängen.', gruppe: 'Gib der Runde einen Namen.',
  code: 'Diesen Code gibt es nicht. Schau noch mal nach.', voll: 'Die Runde ist voll (50 Leute).',
  zu_viele_sorten: 'Mehr als 40 eigene Getränke gehen nicht.', punkte: 'Punkte gehen von 0 bis 99.', punkte_bild: 'Punkte gehen von 0 bis 999.999.999.', score: 'Dieser Score ließ sich nicht speichern.', letztes: 'Ein Getränk muss übrig bleiben.', getraenk: 'Dieses Getränk gibt es nicht mehr. Wähle ein anderes.', foto: 'Das Foto ließ sich nicht verwenden. Mach ein neues.',
  feedback: 'Schreib 1 bis 500 Zeichen.', feedback_voll: 'Für heute ist der Briefkasten voll. Versuch es morgen nochmal.', zu_schnell: 'Langsam! Höchstens 3 Getränke pro Minute.', recht: 'Das darf nur Tom.', zu_spaet: 'Das geht nur beim letzten Foto und nur 10 Minuten lang. Danach kann nur noch Tom das Foto löschen oder die Punkte ändern.', pin: 'Die PIN braucht 4 bis 8 Ziffern.',
  kommentar: 'Ein Kommentar hat 1 bis 300 Zeichen.', weg: 'Dieses Foto wurde gelöscht.', gewicht: 'Das Gewicht geht von 30 bis 250 kg.', groesse: 'Die Größe geht von 120 bis 230 cm.',
  happy_da: 'Für dieses Getränk gibt es schon eine Happy Hour.', happy_voll: 'Alle Getränke haben schon eine Happy Hour.',
  fehlt: 'Das ist noch nicht freigeschaltet.',
  team_laeuft: 'Es läuft schon ein Team-Abend.', team_aus: 'Der Team-Abend ist schon vorbei.', team_wenige: 'Dafür sind zu wenige Leute ausgewählt.', team_recht: 'Das darf nur, wer den Team-Abend gestartet hat, oder Tom.', team_punkte: 'Es gibt schon Punkte, neu mischen geht nicht mehr.',
  bus_laeuft: 'Das Spiel hat schon angefangen. Du kannst zuschauen.', bus_voll: 'Alle 12 Plätze sind belegt.', bus_recht: 'Das darf nur, wer das Spiel leitet, oder Tom.',
  dart_wer: 'Diese Person ist nicht mehr in deiner Runde.', dart_besetzt: 'Da läuft gerade schon ein anderes Dartspiel.',
  bus_wenige: 'Dafür braucht ihr mindestens 3 Leute.', bus_warten: 'Einen Moment noch, jemand ist noch dran.', bus_dabei: 'Du spielst gerade nicht mit.', bus_zug: 'Das geht gerade nicht.',
  pferd_wenige: 'Es müssen mindestens 2 Leute gesetzt haben.',
  wurf_wenige: 'Es müssen mindestens 2 Leute mitspielen.',
  casino_gleich: 'Einen Moment, die letzte Runde läuft noch.', casino_pleite: 'Du hast gerade keine Chips. Am Monatsersten gibt es 100 neue.', casino_voll: 'An diesem Tisch ist kein Platz mehr frei.', casino_wenige: 'Dafür braucht ihr mindestens zwei Leute am Tisch.',
  casino_chips: 'Dafür reichen deine Chips nicht.', casino_text: 'Das ist zu lang oder leer.', casino_name: 'So heißt schon jemand in der Runde.', casino_licht: 'Im Rampenlicht steht schon jemand. Versuch es später.', casino_alt: 'Das hat nicht geklappt. Zieh noch einmal.',
  liar_voll: 'Alle 20 Plätze sind belegt.', liar_wahl: 'Jemand ist ausgestiegen. Wähle noch mal.',
  netz: 'Keine Verbindung. Versuch es gleich noch mal.',
};

// ---------- Hintergrund je nach Tageszeit ----------
// 6 bis 18 Uhr Biergarten, 18 bis 22 Uhr Sonnenuntergang, 22 bis 6 Uhr Neon-Bar (Uhr des Handys)
function daytime() {
  const h = new Date().getHours(), z = SILVESTER.nacht() ? 'silvester' : h >= 6 && h < 18 ? 'tag' : h >= 18 && h < 22 ? 'abend' : 'nacht', el = document.documentElement;
  if (el.dataset.zeit === z) return;
  el.dataset.zeit = z; $('meta[name=theme-color]').content = { tag: '#2c300f', abend: '#1a1136', nacht: '#120b1d', silvester: '#0b0716' }[z];
}
daytime(); setInterval(daytime, 20000);
document.addEventListener('visibilitychange', () => document.hidden || daytime());

// ---------- Speicher & Server ----------
const load = () => { try { return JSON.parse(localStorage.deckel) || []; } catch { return []; } };
let runs = load();                       // [{token, name}], die erste ist die aktive Runde
const save = () => { try { localStorage.deckel = JSON.stringify(runs); } catch {} };
const enter = (token, name, code) => { runs = [{ token, name, code }, ...runs.filter(r => r.token !== token && !(code && r.code === code))]; save(); S = null; who = null; };
// Abgelaufene Zugänge merken, damit ein altes Symbol auf dem Home-Bildschirm sie nicht wieder hervorholt
const dead = () => { try { return JSON.parse(localStorage.deckelAlt) || []; } catch { return []; } };
// Der letzte Stand der Runde: damit steht die Rangliste sofort da, auch ganz ohne Empfang
const STAND = 'deckel-stand';
const standSave = t => { if (lastSince === null) try { localStorage[STAND] = JSON.stringify({ t, d: S.feed.length > 200 ? { ...S, feed: S.feed.slice(0, 200) } : S }); } catch { try { localStorage.removeItem(STAND); } catch {} } };
function standLoad() {
  if (S || !token() || since() !== null) return;
  try { const x = JSON.parse(localStorage[STAND] || 'null'); if (x?.t === token() && x.d?.players) { S = x.d; lastSince = null; casLaden(); } } catch {}
}
const drop = () => { const [r] = runs.splice(0, 1); save(); S = null; try { localStorage.removeItem(STAND); } catch {} if (r) try { localStorage.deckelAlt = JSON.stringify([r.token, ...dead()].slice(0, 20)); } catch {} };

async function api(fn, args, ms = 25000) {
  const { url, key } = window.DECKEL;
  let r, server = false;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    r = await fetch(`${url}/rest/v1/rpc/deckel_${fn}`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: stop.signal,
    });
    server = r.status >= 500; const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (r.ok) return data;
    const msg = data?.code === 'PGRST202' ? 'fehlt' : data?.message;
    throw Object.assign(new Error(msg), { known: msg in ERR });
  } catch (e) {
    throw e.known ? e : Object.assign(new Error('netz'), { server });      // server: Netz ist da, aber die Datenbank streikt
  } finally { clearTimeout(timer); }
}
// Schnelle Zeitgeber der Spiele: laufen nur, solange das Fenster offen ist, sonst schläft das Handy nie richtig
function beiOffen(f, ms) {
  let t = 0;
  new MutationObserver(() => { if (sheet.open && !t) t = setInterval(f, ms); else if (!sheet.open && t) { clearInterval(t); t = 0; } }).observe(sheet, { attributes: true, attributeFilter: ['open'] });
}
const say = e => e.server ? 'Der Server antwortet gerade nicht. Versuch es gleich noch einmal.' : ERR[e.message] || ERR.netz;
const token = () => runs[0]?.token;

let S = null, who = null, album = false, boardY = 0, tab = 'rang', span = 'alles', boardSpan = 'alles', busy = false, offline = false;

// Ein Tag geht bis 6 Uhr morgens, damit eine Nacht zusammenbleibt.
function since() {
  if (span === 'alles') return null;
  const d = new Date(); d.setHours(d.getHours() - 6);
  if (span === 'woche') d.setDate(d.getDate() - (d.getDay() + 6) % 7);   // ab Montag
  if (span === 'monat') d.setDate(1);
  d.setHours(6, 0, 0, 0);
  return d.toISOString();
}
// Eine Anfrage für alles statt acht einzelner (update-tempo.sql). Kennt die Datenbank sie nicht, fragt die App einzeln wie früher.
// Ein offenes Spiel fragt zusätzlich selbst und öfter nach.
let einzeln = false, halt = false, again = false;
async function abruf(args, t) {
  if (!einzeln) try {
    const v = (x, von) => x && von === t ? x.v : -1;
    return await api('poll', { ...args, p_v: { bus: v(bus, busFor), liar: v(lg, lgFor), cards: v(cd, cdFor), horse: v(hz, hzFor), dice: v(dz, dzFor), pyra: v(py, pyFor), dart: v(dt, dtFor), casino: v(cas, casFor), team: TEAM.kennt(t) } });
  } catch (e) { if (e.message !== 'fehlt') throw e; einzeln = true; }
  return { state: await api('state', args) };
}
function verteilen(x, nr) {
  if (!S) return;
  // Ein Fehler in einem Spiel darf die anderen und die Rangliste nicht aufhalten
  for (const f of [() => busTake(x.bus), () => lgTake(x.liar), () => cdTake(x.cards), () => hzTake(x.horse), () => dzTake(x.dice), () => pyTake(x.pyra), () => dtTake(x.dart, nr), () => casTake(x.casino), () => 'teamv' in x && TEAM.nimm(x.team, x.teamv)])
    try { f(); } catch (e) { console.error(e); }
}
let lastSince, lastDay;
function range(v) { if (span === v) return; span = v; sync(true); }
async function sync(force) {
  const t = token(), s = since();
  if (!t || (busy && !force)) return;
  busy = true;
  try {
    const fresh = force || !S || s !== lastSince;
    const nr = dtNr, alles = await abruf({ p_token: t, p_since: s, p_version: fresh ? 0 : S.version }, t), da = alles.state;
    if (t !== token() || s !== since()) return;
    const back = offline; offline = false;
    // Zwei Abfragen können sich überholen: eine ältere Antwort überschreibt keinen neueren Stand
    const d = da && S?.code === da.code && s === lastSince && da.version < S.version ? null : da;
    if (d) { umbenannt(S, d); anhang(S, d); S = d; d.happys?.forEach(h => { if (h.left) h.end = Date.now() + h.left * 1000; }); lastSince = s; try { localStorage.deckelCode = d.code; } catch {} if (runs[0].name !== d.name || runs[0].code !== d.code || runs.slice(1).some(r => r.code === d.code)) { runs = [{ token: t, name: d.name, code: d.code }, ...runs.slice(1).filter(r => r.code !== d.code)]; save(); } standSave(t); }
    const day = dayNo(Date.now()), next = lastDay !== day; lastDay = day;     // um 6 Uhr können Streaks enden
    halt = true; again = !!(d || back || next);                               // alles übernehmen, dann nur einmal zeichnen
    try { verteilen(alles, nr); } finally { halt = false; if (again) render(); }
    if (d) knallt(); if (d) { tidy(); faces(); talkUnder(); happyTick(); mehrFrisch(); }
    if (einzeln) { if (busFor !== t) busPoll(); if (lgFor !== t) lgPoll(); if (cdFor !== t) cdPoll(); if (hzFor !== t) hzPoll(); if (dzFor !== t) dzPoll(); if (pyFor !== t) pyPoll(); dtPoll(); }
    warteLos(); kastenTick(); review(); reports(); dtMelden(); einzeln ? TEAM.poll() : TEAM.gruss(); if (tab === 'rang' && !who) resLoad(); if (msShown() || tab === 'rang' && boardOf === 'spiele') rkLoad(); if (msShown() || msFor !== t) msLoad();
  } catch (e) {
    if (t !== token()) return;
    if (e.message === 'zugang') { drop(); toast(say(e)); render(); if (token()) setTimeout(sync, 0, true); }
    else if (!(e.known || e.message === 'netz')) console.error(e);      // ein Fehler in der App ist kein Funkloch
    else if (!offline) { offline = true; render(); }
  } finally { busy = false; }
}
setInterval(() => document.hidden || sync(), 5000);
addEventListener('offline', () => { if (!offline && token()) { offline = true; render(); } });
addEventListener('online', () => { warteAb = 0; sync(true); });
// Nach einer Pause beginnt die App wieder mit der Rangliste für „Gesamt“, außer man ist gerade beim Eintragen, Schreiben oder Spielen.
let left = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { left = Date.now(); return; }
  if (left && Date.now() - left > 60000 && S && !sheet.open && !adding) { range('alles'); tab = 'rang'; boardOf = 'drinks'; who = null; album = false; fresh = true; render(); scrollTo(0, 0); }
  sync();
});

// ---------- Zeichnungen ----------
const I = {
  bier: '<path d="M10 14h20v22H10z" fill="#f2a71b"/><path d="M30 18h5v12h-5" fill="none" stroke="#eef1f6" stroke-width="3"/><path d="M8 14c0-5 4-7 7-5 2-4 9-4 11 0 4-1 7 2 6 6H8z" fill="#fff"/><path d="M16 20v11M23 20v11" stroke="#d98a08" stroke-width="2.5"/>',
  radler: '<path d="M12 6h16l-2 30H14z" fill="#ffe27a"/><path d="M12 6h16l-.4 6H12.4z" fill="#fff"/><circle cx="29" cy="12" r="7" fill="#d9e021"/><circle cx="29" cy="12" r="4.5" fill="#f7fbb0"/>',
  wein: '<path d="M11 5h18c2 12-3 17-9 17S9 17 11 5z" fill="#eef1f6"/><path d="M11 12h18c0 7-4 10-9 10s-9-3-9-10z" fill="#c2183c"/><path d="M20 22v12M13 35h14" stroke="#eef1f6" stroke-width="3" stroke-linecap="round"/>',
  sekt: '<path d="M15 4h10l-1 17c0 3-8 3-8 0z" fill="#fff3c4"/><path d="M15.3 9h9.4l-.7 12c0 3-8 3-8 0z" fill="#f5cf5b"/><path d="M20 23v11M14 35h12" stroke="#eef1f6" stroke-width="3" stroke-linecap="round"/><circle cx="19" cy="13" r="1.2" fill="#fff"/><circle cx="21.5" cy="17" r="1.2" fill="#fff"/>',
  shot: '<path d="M10 10h20l-3 24H13z" fill="#eef1f6"/><path d="M11.2 17h17.6l-2 13H13.2z" fill="#3fae6a"/>',
  longdrink: '<path d="M11 8h17l-1 28H12z" fill="#cfeaf2"/><path d="M11.4 14h16.2L27 36H12z" fill="#e8743b"/><path d="M15 18h6v6h-6zM19 26h6v6h-6z" fill="#ffd9c2"/><path d="M23 24 28 2" stroke="#ff5c7a" stroke-width="3"/>',
  cocktail: '<path d="M5 9h30L20 24z" fill="#eef1f6"/><path d="M9 13h22L20 24z" fill="#ff6f91"/><path d="M20 24v10M13 35h14" stroke="#eef1f6" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="9" r="4" fill="#d3172e"/>',
  anderes: '<path d="M16 3h8v9l4 5v19H12V17l4-5z" fill="#4f9d76"/><path d="M12 21h16v9H12z" fill="#eef1f6"/><path d="M16 3h8v4h-8z" fill="#ffd93b"/>',
  wasser: '<path d="M11 7h18l-2 29H13z" fill="#eef1f6"/><path d="M11.6 15h16.8L27 36H13z" fill="#8a4a2b"/>',
};
const icon = k => `<svg viewBox="0 0 40 40" aria-hidden="true">${I[k] || I[extra(k)?.icon] || I.anderes}</svg>`;
const av = {};                           // geladene Profilbilder: Spieler -> { v: Version, src }
let gid = 0;
const grad = ([a, b]) => { const id = `g${++gid}`; return [id, `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`]; };
const color = id => COLORS[[...S.players].sort((a, b) => a.id < b.id ? -1 : 1).findIndex(p => p.id === id) % COLORS.length] || COLORS[0];
// Streaks: Tage hintereinander mit mindestens einem Getränk, Alkoholfreies (intern „wasser“) zählt nicht. Der Tag wechselt um 6 Uhr.
// Zählt der Server (update-streak.sql). Kennt er das noch nicht, rechnet die App aus den letzten 200 Einträgen.
// Wird beim Zeichnen für jeden Eintrag gebraucht: je Stunde nur einmal rechnen, denn einen Tag auszuschreiben ist für Handys teuer
const TAG = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }), tagVon = new Map();
const dayNo = t => {
  const h = Math.floor((new Date(t) - 216e5) / 36e5); if (h !== h) return NaN;
  let d = tagVon.get(h); if (d === undefined) tagVon.set(h, d = Date.parse(TAG.format(h * 36e5)) / 864e5); return d;
};
const runOf = days => {
  let best = 0, run = 0, last = null;
  for (const d of [...new Set(days)].sort((a, b) => a - b)) { run = d - 1 === last ? run + 1 : 1; last = d; best = Math.max(best, run); }
  return { best, run, last };
};
let runsFor = null, runsBy = {};
function streak(id) {
  if (!S || !id) return { now: 0, best: 0 };
  if (runsFor !== S) {
    runsFor = S; runsBy = {};
    for (const p of S.players) runsBy[p.id] = p.streak ? { ...p.streak, last: p.streak.last && Date.parse(p.streak.last) / 864e5 }
      : runOf(S.feed.filter(d => d.player === p.id && d.kind !== 'wasser').map(d => dayNo(d.at)));
  }
  const { best = 0, run = 0, last } = runsBy[id] || {}, ago = dayNo(Date.now()) - last;
  return { best: best || 0, now: last && ago < 2 ? run : 0, open: !!last && ago === 1 };   // gestern zählt noch, der Tag ist ja nicht vorbei
}
const FLAME = '<kopf-flamme class="flamme" aria-hidden="true">🔥</kopf-flamme>';     // das Emoji, sieht auf jedem Handy aus wie auf seiner Tastatur
// Profilbild, rechts unten am Rand die Streak ('now' oder 'best'), in den Spielen blendet style.css sie aus. Eigene Elementnamen, damit Regeln für span, b und i in den Listen nicht greifen.
const kopf = (p, which, blank) => {
  let pic;
  if (p.pic && av[p.id]?.v === p.pic) pic = `<img class="bild" alt="" src="${av[p.id].src}">`;
  else { const [id, g] = grad(p.tone || color(p.id)); pic = `<svg class="bild" viewBox="0 0 100 100" aria-hidden="true"><defs>${g}</defs><circle cx="50" cy="50" r="50" fill="url(#${id})"/><text x="50" y="66" text-anchor="middle" font-size="46" font-weight="700" fill="#000">${esc([...p.name][0]?.toUpperCase())}</text></svg>`; }
  const n = streak(p.id)[which];
  return `<kopf-bild class="disc">${pic}${chef(p.id)}${blank ? '' : deko(p.id)}${n ? `<kopf-streak aria-hidden="true">${FLAME}${n}</kopf-streak>` : ''}</kopf-bild>`;
};
// Admin-Look, nur für Tom (deko.css): Rahmen mit Blitzen, roter Name, Titel ADMIN. Tom schaltet jedes Teil für alle Handys (update-adminlook.sql).
// Der Rahmen ersetzt gekaufte Rahmen, Hut und Flammen aus dem Casino bleiben. Roter Name und ADMIN ersetzen goldenen Namen und gekauften Titel.
const LOOK = [['rahmen', 'Rahmen'], ['rotname', 'Roter Name'], ['admintitel', 'Titel ADMIN']];
const look = (id, k) => !!S && S[k] !== false && !!S.players.find(x => x.id === id)?.admin;
const chef = id => look(id, 'rahmen') ? `<kopf-macht aria-hidden="true"><kopf-kreis></kopf-kreis><kopf-welle></kopf-welle></kopf-macht><kopf-rahmen class="admin" aria-hidden="true"></kopf-rahmen><kopf-funken aria-hidden="true">${'<kopf-funke></kopf-funke>'.repeat(9)}</kopf-funken>` : '';
// Aus dem Casino (Abschnitt Casino): Hut, Rahmen und Tomate am Bild, goldener oder fremder Name, Titel
const deko = id => { const t = casLeute(id), g = t?.t || {}; return !t ? '' : `${g.rahmen && (g.rahmen === 'feuer' || !chef(id)) ? GBK.ring(g.rahmen) : ''}${g.kopf ? `<kopf-hut class="${esc(g.kopf)}" aria-hidden="true"></kopf-hut>` : ''}${t.f > Date.now() ? '<kopf-fleck aria-hidden="true"></kopf-fleck>' : ''}`; };
const hatEr = (id, k) => casLeute(id)?.t?.[k];
const nam = p => look(p?.id, 'rotname') ? `<kopf-name class="adminname">${esc(p.name)}</kopf-name>` : hatEr(p?.id, 'goldname') ? `<kopf-name class="goldname">${esc(p.name)}</kopf-name>` : esc(p?.name);
const titel = id => { if (look(id, 'admintitel')) return '<kopf-titel class="admin">ADMIN</kopf-titel>'; const t = hatEr(id, 'titel'); return t ? `<kopf-titel>${esc(t)}</kopf-titel>` : ''; };
const echt = p => p.echt || p.name;       // der eigene Name, auch wenn gerade ein gekaufter Spitzname gilt
const disc = p => kopf(p, 'now');         // überall die laufende Streak, nur im Profil die beste
function ring(c, middle, label) {
  const [id, g] = grad(c), glow = `g${++gid}`;
  return `<svg class="ring ${fresh ? 'in' : ''}" viewBox="0 0 200 200" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><defs>${g}<radialGradient id="${glow}"><stop offset=".55" stop-color="${c[1]}" stop-opacity="0"/><stop offset="1" stop-color="${c[1]}" stop-opacity=".2"/></radialGradient></defs>
    <circle cx="100" cy="100" r="92" fill="url(#${glow})"/><circle class="arc" cx="100" cy="100" r="95" fill="none" stroke="url(#${id})" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 100 100)"/>${middle}</svg>`;
}
let fresh = true;
// Punkte mit Tausenderpunkten. Lange Zahlen bekommen eine Klasse, die sie kleiner macht (style.css, Lange Zahlen).
const ZAHL = new Intl.NumberFormat('de-DE'), zahl = n => ZAHL.format(n);
const lang = n => { const l = zahl(n).length; return l < 5 ? '' : l < 8 ? 'l7' : l < 10 ? 'l9' : l < 12 ? 'l11' : 'l14'; };
const MASS = '<svg class="glass" viewBox="480 446 640 724" aria-hidden="true"><path d="M970 678c95-12 124 45 124 105 0 110-10 232-119 232" fill="none" stroke="#a9cde2" stroke-width="58"/><path d="M970 670c84-10 108 40 108 105 0 110-10 232-103 232" fill="none" stroke="#d5ebf6" stroke-width="30"/><path d="M625 600h350l6 520H619z" fill="#f6ab1d"/><path d="M868 600h107l6 520H868z" fill="#d98612"/><g fill="#ffc84e"><rect x="646" y="690" width="89" height="184" rx="44.500"/><rect x="755" y="690" width="89" height="184" rx="44.500"/><rect x="646" y="900" width="89" height="184" rx="44.500"/><rect x="755" y="900" width="89" height="184" rx="44.500"/></g><g fill="#ee9b22"><rect x="866" y="690" width="88" height="184" rx="44"/><rect x="866" y="900" width="88" height="184" rx="44"/></g><path d="M664 809v-72q0-24 20-27M773 809v-72q0-24 21-27M664 1019v-72q0-24 20-27M773 1019v-72q0-24 21-27" fill="none" stroke="#ffebb4" stroke-width="12" stroke-linecap="round"/><path d="M619 1117h249v53H652q-33 0-33-33z" fill="#d5ebf6"/><path d="M868 1117h113v20q0 33-33 33h-80z" fill="#a9cde2"/><path d="M900 520c50-34 98-2 98 47 0 14-3 22-5 28-2 45-45 62-69 39-20 34-60 30-76 6z" fill="#ecdcb9"/><path d="M604 592c-20-50 17-99 72-89 14-60 94-72 127-27 38-42 112-20 121 30 22 70-4 126-74 134-17 21-49 18-64 0-13 11-33 10-46 0-7 36-11 70-11 110 0 33-50 33-50 0 0-40-2-78-12-104-36 9-63-18-63-54z" fill="#fff8e6"/></svg>';
// Die ersten drei auf dem Treppchen, die 3D-Bilder dazu stehen in style.css. Bei Gleichstand teilen sie sich Stufe und Glas.
const podium = (top, ps = S.players, one = 'Punkt', more = 'Punkte', key = 'data-pts') => `<ol class="podium ${fresh ? 'in' : ''}">${top.map(p => `<li class="r${rank(p, ps)}"><button data-do="person" data-v="${esc(p.id)}" aria-label="Platz ${rank(p, ps)}: ${esc(p.name)}, ${zahl(p.points)} ${p.points === 1 ? one : more}. Profil ansehen">
    <span class="stufe"></span>${disc(p)}<span class="plinth"><b class="${p.id === S.me ? 'mine' : ''}">${nam(p)}</b>${titel(p.id)}<span class="num pts ${lang(p.points)}" ${key}="${esc(p.id)}">${zahl(p.points)}</span><small>${p.points === 1 ? one : more}</small></span></button></li>`).join('')}</ol>`;
// Alle ab Platz 4, für Getränke und Spiele gleich
const reihen = (rest, ps, count, one, more, key) => `<ol class="board ${fresh ? 'in' : ''}">${rest.map(p => `<li class="${p.id === S.me ? 'me' : ''} ${p.points ? '' : 'null'}"><button class="open" data-do="person" data-v="${esc(p.id)}" aria-label="Profil von ${esc(p.name)} ansehen"></button><span class="rank">${rank(p, ps)}</span>${disc(p)}<span class="wer"><b>${nam(p)}</b>${titel(p.id)}
      <span class="small dim">${count(p)}</span></span>
      <span class="wert"><span class="num pts ${lang(p.points)}" ${key}="${esc(p.id)}">${zahl(p.points)}</span><small>${p.points === 1 ? one : more}</small></span></li>`).join('')}</ol>`;
const line = d => `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CAMERA = line('<path d="M4 9.5A2.5 2.5 0 0 1 6.500 7H9l1.600-2.500h6.800L19 7h2.500A2.500 2.500 0 0 1 24 9.500v11a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 4 20.500z"/><circle cx="14" cy="14.500" r="4.500"/>');
const RANK = line('<path d="M5 23v-8M14 23V5M23 23V11" stroke-width="5"/>');
const PICS = line('<rect x="4" y="4" width="20" height="20" rx="5.500"/><circle cx="10.500" cy="10.500" r="2"/><path d="M4.500 20l6-5 4 3.500 4-4.500 5 5"/>');
const FACE = line('<circle cx="14" cy="9.500" r="5"/><path d="M4.500 24c.8-5 4.700-7.500 9.500-7.500s8.700 2.500 9.500 7.500"/>');
const BUBBLE = line('<path d="M14 5c5.800 0 10 3.700 10 8.500S19.800 22 14 22c-1.200 0-2.400-.2-3.500-.5L5.500 24l1.200-4.300C5 18.100 4 16 4 13.500 4 8.700 8.200 5 14 5z"/>');
const DICE = line('<rect x="4" y="4" width="20" height="20" rx="5.500"/><path d="M9.500 9.500h.01M18.500 9.500h.01M14 14h.01M9.500 18.500h.01M18.500 18.500h.01" stroke-width="3.400"/>');
const PLUSFACE = line('<circle cx="11.500" cy="9.500" r="4.500"/><path d="M3.500 23c.7-4.500 3.900-6.500 8-6.500s7.300 2 8 6.500M22 7v7M18.500 10.500h7"/>');
const GEAR = line('<path d="M4 8.500h11M21 8.500h3M4 19.500h3M13 19.500h11"/><circle cx="18" cy="8.500" r="3"/><circle cx="10" cy="19.500" r="3"/>');
const MUGLINE = line('<path d="M7 10v13h11V10M18 13h2.500A2.500 2.500 0 0 1 23 15.500v2a2.500 2.500 0 0 1-2.500 2.500H18M11 14v5M14.500 14v5"/><path d="M6 10a3 3 0 0 1 1.500-5.500A4 4 0 0 1 15 4.500a3 3 0 0 1 4 2.800A2.800 2.800 0 0 1 17 10z"/>');
const PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4.500L16 4.500l3.500 3.500L9.500 18z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#fff" opacity=".16"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7" stroke="#d8d8e0" stroke-width="2" stroke-linecap="round"/></svg>';

// ---------- Ansichten ----------
// ---------- Ältere Fotos ----------
// Die Runde liefert nur die letzten 200 Einträge. Was davor war, holt die Fotowand beim Herunterscrollen nach (update-verbesserungen.sql)
// und hängt es hinten an S.feed. Kommt ein neuer Stand, bleibt das Nachgeladene dran und wird höchstens einmal pro Minute aufgefrischt.
const mehr = { t: '', v: 0, am: 0, fertig: false, laeuft: false, fehler: false };
const mehrNeu = () => { if (mehr.t !== token()) Object.assign(mehr, { t: token(), v: S?.version, am: Date.now(), fertig: false, fehler: false }); };
const mehrDa = () => { mehrNeu(); return !mehr.fertig && S.feed.length >= 200; };
function anhang(alt, d) {
  if (!alt || mehr.t !== token() || d.feed.length < 200) return;
  const ab = Date.parse(d.feed.at(-1).at), da = new Set(d.feed.map(x => x.id));
  d.feed.push(...alt.feed.filter(x => Date.parse(x.at) <= ab && !da.has(x.id)));
}
async function mehrLaden(frisch) {
  if (!S || mehr.laeuft || (!frisch && !mehrDa())) return;
  const t = token(), n = S.feed.length - 200, v = S.version, vor = S.feed[frisch ? 199 : S.feed.length - 1].at, ab = Date.parse(vor); mehr.laeuft = true;
  try {
    const d = await api('mehr', { p_token: t, p_before: vor, p_limit: frisch ? n + 1 : 200 }); if (t !== token() || !S) return;
    const l = frisch ? S.feed.filter((x, i) => i < 200 || Date.parse(x.at) > ab) : S.feed, da = new Set(l.map(x => x.id));
    S.feed = [...l, ...d.feed.filter(x => !da.has(x.id))]; mehr.fehler = false; if (!frisch) mehr.fertig = !d.more; if (frisch || n < 1) { mehr.v = v; mehr.am = Date.now(); }
  } catch (e) { if (t !== token()) return; if (e.message === 'fehlt') mehr.fertig = true; else if (!frisch) mehr.fehler = true; }
  finally { mehr.laeuft = false; }
  if (fotosOffen()) render();
}
const fotosOffen = () => !who && tab === 'fotos' || !!who && album === true;
const mehrFrisch = () => { if (S.feed.length > 200 && mehr.t === token() && mehr.v !== S.version && Date.now() - mehr.am > 60000 && fotosOffen()) mehrLaden(true); };
const mehrZeile = () => !mehrDa() ? '' : mehr.fehler ? '<button class="alt" data-do="mehr">Keine Verbindung. Ältere Fotos laden</button>' : '<p class="dim center mehr">Ältere Fotos werden geladen …</p>';
const mehrAuge = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) mehrLaden(); }, { rootMargin: '1200px' });

const GERUEST = app.innerHTML;            // das Ladebild aus index.html, auch beim Wechsel der Runde
// Der Name der Runde wird kleiner, bis er passt, statt mitten im Wort umzubrechen
let titelWie = ['', ''];
function titelPasst() {
  const h = $('header h1'), key = `${h.textContent}|${innerWidth}`;
  if (titelWie[0] !== key) { let n = parseFloat(getComputedStyle(h).fontSize); h.style.overflowWrap = 'normal'; while (h.scrollWidth > h.clientWidth && n > 19) h.style.fontSize = `${--n}px`; titelWie = [key, h.style.fontSize, h.scrollWidth > h.clientWidth ? 'anywhere' : 'normal']; }
  h.style.fontSize = titelWie[1]; h.style.overflowWrap = titelWie[2];
}
addEventListener('resize', () => $('header h1') && titelPasst());
function render() {
  if (halt) { again = true; return; }    // sync() zeichnet gleich selbst
  if (adding) return;                    // Formular nicht durch neue Daten überschreiben
  if (!token()) return start();
  if (!S) { app.innerHTML = offline ? `<div class="empty stack"><h1>${esc(runs[0].name)}</h1><p>Keine Verbindung.</p><p class="dim">Sobald du wieder Netz hast, geht es hier von selbst weiter.</p></div>` : GERUEST; return; }
  const aktiv = document.activeElement, taste = app.contains(aktiv) && aktiv.dataset.do && `[data-do="${aktiv.dataset.do}"]${aktiv.dataset.v ? `[data-v="${CSS.escape(aktiv.dataset.v)}"]` : ''}`;
  app.dataset.ort = who ? album ? album === 'statistik' || album === 'stufen' || album === 'news' || album === 'feedback' ? 'seite' : 'fotos' : 'profil' : tab;
  const y = scrollY, da = new Map([...app.querySelectorAll('img[data-id][src]')].map(i => [i.dataset.id, i]));
  app.innerHTML = `<header><h1>${esc(S.name)}</h1>${S.admin && 'happys' in S ? `<button class="pill glocke" data-do="happy" aria-label="Happy Hour">${BELL}${S.happys.length ? '<i class="dot" aria-label="aktiv"></i>' : ''}</button>` : ''}<button class="pill rundk" data-do="invite" aria-label="Freunde einladen">${PLUSFACE}</button><button class="pill rundk" data-do="group" aria-label="Einstellungen">${GEAR}</button></header>
    ${offline ? '<p class="err">Keine Verbindung, der Stand kann alt sein.</p>' : ''}
    ${who ? album === 'news' ? NEUES.seite() : album === 'feedback' ? FEEDBACK.seite() : album === 'stufen' ? stages() : album === 'statistik' ? PLUS.statistik(who) : album ? person() : profile(who) : tab === 'rang' ? warteCard() + kastenCard() + lichtCard() + happyCard() + board() : tab === 'spiele' ? games() : tab === 'profil' ? profile(S.me) : warteCard() + feed(S.feed, true)}
    <nav><div>${[['rang', RANK, 'Rangliste'], ['spiele', DICE, 'Spiele'], 0, ['fotos', PICS, 'Fotos'], ['profil', FACE, 'Profil']].map(b => b
      ? `<button data-do="tab" data-v="${b[0]}" ${tab === b[0] ? 'aria-current="page"' : ''}>${b[1]}${b[2]}${b[0] === 'spiele' && (busOn() || lgOn() || cdOn() || hzOn() || dzOn() || pyOn() || dtOn() || casOn()) ? '<i class="dot" aria-label="Spiel läuft"></i>' : b[0] === 'profil' && (NEUES.punkt() || FEEDBACK.punkt()) ? '<i class="dot" aria-label="Neuigkeiten"></i>' : ''}</button>`
      : `<button class="shoot" data-do="shoot" aria-label="Getränk eintragen">${CAMERA}</button>`).join('')}</div></nav>`;
  // Schon geladene Fotos behalten ihr Element, dann muss das Handy sie nicht jedes Mal neu laden und entpacken
  app.querySelectorAll('img[data-id]').forEach(i => { const alt = pics[i.dataset.id] && da.get(i.dataset.id); if (!alt) return eye.observe(i); da.delete(i.dataset.id); alt.className = i.className; alt.alt = i.alt; i.replaceWith(alt); });
  mehrAuge.disconnect(); app.querySelectorAll('.mehr').forEach(i => mehrAuge.observe(i)); PLUS.nach(); FEEDBACK.laden(); titelPasst(); scrollTo(0, y); fresh = false; measure(); happyUhr();
  if (taste) $(taste, app)?.focus({ preventScroll: true });      // wer mit der Tastatur unterwegs ist, bleibt auf seinem Knopf
}
const SPANS = { heute: 'Heute', woche: 'Woche', monat: 'Monat', alles: 'Gesamt' };
const seg = () => `<div class="seg">${Object.entries(SPANS).map(([v, t]) => `<button data-do="span" data-v="${v}" aria-pressed="${span === v}">${t}</button>`).join('')}</div>`;
const rank = (p, ps = S.players) => p.points > 0 ? 1 + ps.filter(q => q.points > p.points).length : '–';
const stale = () => lastSince !== since() ? 'stale' : '';     // Zeitraum gewechselt, neue Zahlen kommen gleich
function board() {
  if (boardOf === 'spiele' && !resOff) return wahl() + TEAM.card() + gameBoard() + TEAM.knopf();
  const ps = S.players, top = ps.filter(p => p.points > 0).slice(0, 3), rest = ps.filter(p => !top.includes(p));
  return wahl() + TEAM.card() + PLUS.nachtKarte() + weekCard() + SILVESTER.karte() + `<div class="tafel2 ${stale()}">` + (top.length ? podium(top) : `<div class="empty stack"><h2>Bereit für die erste Runde</h2><p class="dim">Fotografiere dein erstes Getränk und hol dir die ersten Punkte.</p></div>`) +
    (top.length ? PLUS.abstand() : '') + (rest.length ? reihen(rest, ps, p => (p.drinks === 1 ? '1 Getränk' : `${p.drinks} Getränke`) + (span === 'heute' ? '' : PLUS.plusHeute(p.id)), 'Punkt', 'Punkte', 'data-pts') : '') +
    (ps.length < 2 ? '<button class="alt" data-do="invite">Freunde einladen</button>' : '') + '</div>' + TEAM.knopf();
}

// ---------- Kasten Bier ----------
// Jedes neue Bild gewinnt mit 1 zu 100.000 einen Kasten Bier, das Los zieht der Server.
// S.kasten: die Gewinne der letzten sieben Tage, neueste zuerst: { id, player, at }. Ohne update-kasten.sql fehlt das Feld.
const kaesten = () => [...(S?.kasten || []), ...casKasten()].sort((a, b) => new Date(b.at) - new Date(a.at)).filter(w => Date.now() - new Date(w.at) < 7 * 864e5 && S.players.some(p => p.id === w.player));
// Jeder kann die Nachricht für sich wegtippen, gemerkt wird das auf dem Handy
const kastenCard = () => kaesten().filter(w => !(memo('deckel-kasten-weg') || []).includes(w.id)).map(w => `<section class="kasten-karte"><button data-do="kasten" data-v="${esc(w.id)}"><img alt="" src="kasten.webp?v=78"><span><b>${w.player === S.me ? 'Du hast' : `${esc(S.players.find(p => p.id === w.player).name)} hat`} ${w.casino ? 'im Casino einen Kasten Bier erspielt' : 'einen Kasten Bier gewonnen'}!</b><small>${when(w.at)}</small></span></button><button class="weg" data-do="kastenweg" data-v="${esc(w.id)}" aria-label="Nachricht ausblenden">${line('<path d="M8 8l12 12M20 8L8 20"/>')}</button></section>`).join('');
const kastenWeg = id => { memo('deckel-kasten-weg', [...(memo('deckel-kasten-weg') || []), id].slice(-20)); render(); };
// Das große Fenster geht beim Gewinner einmal von selbst auf, sobald nichts anderes offen ist
function kastenTick() {
  if (!S || sheet.open || adding || document.hidden) return;
  const seen = memo('deckel-kasten') || [], w = kaesten().find(w => w.player === S.me && !w.casino && !seen.includes(w.id)); if (!w) return;
  memo('deckel-kasten', [...seen, w.id].slice(-20)); kastenShow(w.id);
}
function kastenShow(id) {
  const w = kaesten().find(w => w.id === id), mine = w?.player === S.me; if (!w) return;
  open(`<div class="strahlen" aria-hidden="true"></div><h2>${mine ? 'Du hast gewonnen!' : `${esc(S.players.find(p => p.id === w.player).name)} hat gewonnen!`}</h2>
    <img class="kiste" alt="Ein voller Kasten Bier" src="kasten.webp?v=78"><p><b>Ein Kasten Bier, gratis</b>${w.casino ? 'Im Casino erspielt, für 5.000 Chips.' : 'Die Chance war 1 zu 100.000.'}</p><button class="go" data-do="close">${mine ? 'Prost!' : 'Schließen'}</button>`, 'gewinn');
  TON.play('fanfare'); if (mine) navigator.vibrate?.([90, 60, 90, 60, 220]);
  if (calm()) return;
  confetti(sheet); if (mine) for (const t of [1500, 3000]) setTimeout(() => { if (sheet.open && sheet.classList.contains('gewinn')) { confetti(sheet); TON.play('flipprost'); } }, t);
}

// ---------- Happy Hour ----------
// Nur Tom schaltet sie ein. Eine Stunde lang zählt ein Getränk doppelt, Start und Punkte bestimmt der Server. Es können mehrere zugleich laufen.
// S.happys: { id, kind, from, left } für jede laufende (für alle), { id, plan, kind, von, bis } für jede geplante (nur für Tom, ohne die genaue Zeit).
const BELL = line('<path d="M6 19.500c1.600-1.600 2-3.500 2-7a6 6 0 0 1 12 0c0 3.500.4 5.400 2 7z"/><path d="M12 23.300c1 1 3 1 4 0"/>');
const happyOn = () => (S?.happys || []).filter(h => h.end > Date.now() && h.kind in S.points);
const mal = k => happyOn().some(h => h.kind === k) ? 2 : 1;
const clock = h => { const s = Math.max(0, Math.ceil((h.end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const hhmm = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const drinksOf = hs => { const n = hs.map(h => kindName(h.kind)); return n.length < 2 ? n[0] : `${n.slice(0, -1).join(', ')} und ${n.at(-1)}`; };
const zaehlt = hs => hs.length > 1 ? 'zählen' : 'zählt';
const happyRest = h => `<span class="h-rest"><i data-rest="${esc(h.id)}"></i></span>`;
const happyCard = () => {
  const hs = happyOn(), uhr = h => `<b class="num" data-uhr="${esc(h.id)}" role="timer">${clock(h)}</b>`; if (!hs.length) return '';
  if (hs.length === 1) return `<section class="happy"><span class="glas">${icon(hs[0].kind)}<i>×2</i></span><div><h2>Happy Hour</h2><p>${esc(kindName(hs[0].kind))} zählt doppelt</p></div>${uhr(hs[0])}${happyRest(hs[0])}</section>`;
  return `<section class="happy viele"><h2>Happy Hour<i>×2</i></h2><ul>${hs.map(h => `<li>${icon(h.kind)}<span>${esc(kindName(h.kind))}</span>${uhr(h)}${happyRest(h)}</li>`).join('')}</ul></section>`;
};
function happyUhr() {
  for (const h of happyOn()) {
    document.querySelectorAll(`[data-uhr="${CSS.escape(h.id)}"]`).forEach(x => { x.textContent = clock(h); });
    document.querySelectorAll(`[data-rest="${CSS.escape(h.id)}"]`).forEach(x => { x.style.width = `${(h.end - Date.now()) / 36e3}%`; });
  }
}
let happyWas = [];                       // die laufenden beim letzten Blick
function happyTick() {
  if (!S) return;
  const hs = happyOn(), key = h => `${S.code}|${S.me}|${h.from}|${h.kind}`;
  happyUhr();
  const seen = [memo('deckel-happy')].flat().filter(Boolean), fresh = hs.filter(h => !seen.includes(key(h)) && !seen.includes(`${S.code}|${S.me}|${h.from}`));
  const over = happyWas.filter(h => h.key.startsWith(`${S.code}|${S.me}|`) && !hs.some(x => x.id === h.id)), other = over.length || hs.some(h => !happyWas.some(x => x.id === h.id));
  if (fresh.length) memo('deckel-happy', [...seen, ...fresh.map(key)].slice(-40));
  happyWas = hs.map(h => ({ id: h.id, kind: h.kind, key: key(h) }));
  if (other) {
    if (tab === 'rang' && !who) render();
    if (draft && $('#d-go')) { sheet.querySelectorAll('.kinds button').forEach(x => { x.innerHTML = kindTile(x.dataset.v); }); ready(); }
    if (sheet.open && $('#h-liste')) S.happys.some(h => h.plan || h.end > Date.now()) ? happy() : sheet.close();
  }
  if (over.length) toast(`Happy Hour vorbei: ${drinksOf(over)} ${zaehlt(over)} wieder normal`);
  if (fresh.length) happyHello(fresh);
}
setInterval(happyTick, 1000);
// Benachrichtigung aufs Handy, nur beim Start einer Happy Hour (sw.js zeigt sie, update-push.sql verschickt sie). Jedes Handy schaltet sie selbst ein.
const PUSH = window.DECKEL.push, pushKann = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushAn = () => pushKann() && Notification.permission === 'granted' && !!memo('deckel-push');
const pushStand = () => runs.map(r => r.token).join() + dayNo(Date.now());
async function pushAbo() {
  const reg = await navigator.serviceWorker.ready, key = Uint8Array.from(atob(PUSH.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const a = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), { endpoint, keys } = a.toJSON();
  const stand = pushStand();
  for (const [i, r] of [...runs].entries()) try { await api('push', { p_token: r.token, p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth }); } catch (e) { if (!i || e.message === 'netz') throw e; }
  memo('deckel-push', stand);
}
// Einmal am Tag und bei jeder neuen Runde neu anmelden: Die Adresse eines Handys kann sich ändern
let pushLauf = false;
async function pushTreu() {
  if (!PUSH || pushLauf || document.hidden || !token() || !pushAn() || memo('deckel-push') === pushStand()) return;
  pushLauf = true; try { await pushAbo(); } catch {} pushLauf = false;
}
setInterval(pushTreu, 20000);
async function pushWeg(tokens) {
  try {
    const a = pushKann() && await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (!a) return;
    await Promise.all(tokens.map(t => api('push_weg', { p_token: t, p_endpoint: a.endpoint }, 6000).catch(() => {})));
  } catch {}
}
const meldenGeht = t => open(`<div class="top"><h2>Geht gerade nicht</h2><button data-do="close">Fertig</button></div><p>${t}</p>`);
async function melden(b) {
  const schalter = b.getAttribute('role') === 'switch';
  if (pushAn()) { memo('deckel-push', null); b.setAttribute('aria-checked', false); pushWeg(runs.map(r => r.token)); return toast('Benachrichtigung ist aus'); }
  if (!pushKann()) {
    if (navigator.standalone === false) { home(); return toast('Am iPhone geht das nur in der App vom Home-Bildschirm'); }
    return meldenGeht(navigator.standalone ? 'Dafür braucht dein iPhone iOS 16.4 oder neuer. Das Update findest du in den Einstellungen unter „Allgemein“.' : 'Dieser Browser kann keine Benachrichtigungen. Öffne Deckel in Chrome oder leg es auf den Home-Bildschirm.');
  }
  // Die Frage muss direkt nach dem Tippen kommen, sonst zeigt das iPhone sie nicht
  if (await Notification.requestPermission() !== 'granted') return meldenGeht('Dein Handy lässt für Deckel keine Benachrichtigungen zu. Erlaube sie in den Einstellungen vom Handy unter „Mitteilungen“ bei Deckel, in Chrome über das Zeichen links neben der Adresse. Schalte sie danach hier wieder ein.');
  b.disabled = true;
  try { await pushAbo(); if (schalter) b.setAttribute('aria-checked', true); else b.remove(); toast('Klappt, du bekommst Bescheid'); }
  catch (e) { toast(e.message === 'netz' ? ERR.netz : 'Das hat nicht geklappt. Versuch es später nochmal.'); }
  b.disabled = false;
}
function happyHello(hs) {
  TON.play('fanfare');
  if (sheet.open || adding) return toast(`Happy Hour! ${drinksOf(hs)} ${zaehlt(hs)} doppelt`);
  const h = hs[0], bis = hs.every(x => Math.abs(x.end - h.end) < 60000);
  open(`<div class="hello">${hs.length === 1 ? `<span class="glas">${icon(h.kind)}<i>×2</i></span>` : `<div class="glaeser">${hs.map(x => `<span class="glas">${icon(x.kind)}</span>`).join('')}<i>×2</i></div>`}<h2>Happy Hour!</h2><p>${esc(drinksOf(hs))} ${zaehlt(hs)} ${bis ? `bis ${hhmm(h.end)} Uhr` : 'gerade'} doppelt.</p><p class="small dim">${hs.length === 1 ? `${pt(S.points[h.kind] * 2)} statt ${S.points[h.kind]}, für alle in der Runde` : 'Für alle in der Runde'}</p></div><button class="go" data-do="close">Los geht’s</button>${PUSH && !pushAn() ? '<button class="link" data-do="melden">Nächstes Mal aufs Handy melden</button>' : ''}`);
  if (!calm()) confetti(sheet);
}
const happyLive = () => (S.happys || []).filter(h => h.plan || h.end > Date.now());
function happy() {
  const hs = happyLive(); if (!hs.length) return happyNew();
  open(`<div class="top"><h2>Happy Hour</h2><button data-do="close">Fertig</button></div>
    <div class="list" id="h-liste">${hs.map(h => `<div class="row fav"><span>${h.kind ? icon(h.kind) : DICE}<span>${h.kind ? esc(kindName(h.kind)) : 'Wird ausgelost'}<small class="dim">${h.plan ? `kommt zwischen ${hhmm(h.von)} und ${hhmm(h.bis)} Uhr` : `läuft noch <b class="num" data-uhr="${esc(h.id)}">${clock(h)}</b>`}</small></span></span><button class="dim" data-do="happystop" data-v="${esc(h.id)}">${h.plan ? 'Absagen' : 'Beenden'}</button></div>`).join('')}</div>
    ${hs.some(h => h.plan) ? '<p class="small dim">Geplante siehst nur du. Den genauen Zeitpunkt kennt niemand, auch du nicht.</p>' : ''}
    <button class="go" data-do="happynew">Weitere Happy Hour einschalten</button>`);
}
function happyNew() {
  const used = k => happyLive().find(h => h.kind === k);
  open(`<div class="top"><h2>${happyLive().length ? 'Weitere Happy Hour' : 'Happy Hour'}</h2><button data-do="close">Abbrechen</button></div><p class="dim">Eine Stunde lang zählt ein Getränk für alle doppelt. Du kannst auch mehrere zugleich antippen.</p>
    <h3>Welche Getränke?</h3><div class="kinds" id="h-kind"><button data-do="happykind" data-v="" aria-pressed="true">${DICE}<span>Zufall</span><small>wird ausgelost</small></button>${kinds().filter(k => S.points[k] > 0).map(k => { const u = used(k); return `<button data-do="happykind" data-v="${esc(k)}" aria-pressed="false" ${u ? 'disabled' : ''}>${icon(k)}<span>${esc(kindName(k))}</span><small>${u ? u.plan ? 'schon geplant' : 'läuft schon' : `${S.points[k]} → ${pt(S.points[k] * 2)}`}</small></button>`; }).join('')}</div>
    <h3>Wann?</h3><div class="seg two" id="h-wann"><button data-do="happypick" data-v="abend" aria-pressed="true">Überraschung</button><button data-do="happypick" data-v="jetzt" aria-pressed="false">Sofort</button></div>
    <p class="small dim" id="h-text"></p><p class="err" id="h-err" role="alert"></p><button class="go" data-do="happygo">Happy Hour einschalten</button>`);
  happyText();
}
const happyPick = id => $(`${id} [aria-pressed=true]`).dataset.v;
// Zufall steht für sich, sonst lassen sich mehrere Getränke zugleich wählen
function happyKind(v, b) {
  const all = [...$('#h-kind').children], zufall = all[0], set = (x, on) => x.setAttribute('aria-pressed', on);
  if (b === zufall) all.forEach(x => set(x, x === b)); else { set(b, b.getAttribute('aria-pressed') !== 'true'); set(zufall, !all.some(x => x !== zufall && x.getAttribute('aria-pressed') === 'true')); }
}
const happyText = () => { $('#h-text').textContent = happyPick('#h-wann') === 'jetzt' ? 'Sie beginnt bei allen in dem Moment, in dem du sie einschaltest.' : 'Sie beginnt zu einer zufälligen Zeit zwischen 20 und 24 Uhr. Schaltest du sie erst nach 23:30 Uhr ein, kommt sie innerhalb der nächsten halben Stunde.'; };
async function happygo(v, b) {
  b.disabled = true; const now = happyPick('#h-wann') === 'jetzt', list = [...document.querySelectorAll('#h-kind [aria-pressed=true]')].map(x => x.dataset.v).filter(Boolean);
  try { await api('happy', { p_token: token(), p_kinds: list, p_now: now }); sheet.close(); await sync(true); if (!now) toast('Die Happy Hour kommt heute Abend'); }
  catch (e) { const m = $('#h-err'); if (m) { m.textContent = say(e); b.disabled = false; } }
}
const happystop = v => {
  const h = S.happys.find(h => h.id === v), n = h?.kind ? kindName(h.kind) : ''; if (!h) return happy();
  ask(h.plan ? 'Happy Hour absagen?' : `Happy Hour für ${n} beenden?`, h.plan ? 'Niemand erfährt, dass eine geplant war.' : `Ab dann zählt ${n} wieder normal. Schon verdoppelte Punkte bleiben.`, h.plan ? 'Absagen' : 'Beenden', async () => { await api('happy_stop', { p_token: token(), p_id: v }); await sync(true); });
};

// ---------- Spiele-Rangliste ----------
// Siege und Titel zählt der Server (update-siege.sql), getrennt von den Punkten für Getränke.
let boardOf = 'drinks', res = null, resKey = '', resAt = 0, resBusy = false, resOff = true;
try { resOff = localStorage['deckel-siege'] !== 'da'; } catch {}      // Umschalter erst zeigen, wenn die Datenbank ihn kennt
const which = () => resOff ? '' : `<div class="seg two">${[['drinks', 'Getränke', MUGLINE], ['spiele', 'Spiele', DICE]].map(([v, t, i]) => `<button data-do="boardof" data-v="${v}" aria-label="Rangliste ${t}" aria-pressed="${boardOf === v}">${i}</button>`).join('')}</div>`;
const wahl = () => `<div class="wahl">${which()}${seg()}</div>`;      // was gezählt wird und über welche Zeit, in einer Zeile
async function resLoad(force) {
  const t = token(), s = since(), key = `${t}|${s}`;
  if (!t || !S || document.hidden || resBusy || (!force && resKey === key && Date.now() - resAt < 20000)) return;
  resBusy = true;
  try {
    const d = await api('results', { p_token: t, p_since: s }), news = resOff || resKey !== key || JSON.stringify(d) !== JSON.stringify(res);
    if (t !== token() || !S) return;
    res = d; resKey = key; resAt = Date.now(); resOff = false; try { localStorage['deckel-siege'] = 'da'; } catch {}
    if (news && tab === 'rang' && !who) render();
  } catch (e) { if (e.message === 'fehlt') { resOff = true; resKey = key; resAt = Date.now() + 40000; } }
  finally { resBusy = false; if (S && token() && `${token()}|${since()}` !== key) setTimeout(resLoad); }
}
// Rekorde der Solo-Spiele und Siege beim Dart (update-verbesserungen.sql): je Spiel [{ id, best }], der beste zuerst. Gelten immer, egal welcher Zeitraum gewählt ist.
const REKORDE = [['flipper', 'Flipper', n => `${zahl(n)} Punkte`], ['bierturm', 'Bierturm', n => n === 1 ? '1 Kasten' : `${zahl(n)} Kästen`], ['barkeeper', 'Barkeeper', n => `${zahl(n)} € Trinkgeld`], ['zapf', 'Perfekt gezapft', n => `${zahl(n)} Punkte`], ['heimweg', 'Betrunken nach Hause', n => `${zahl(n)} m`]];
let rk = null, rkFor = '', rkAt = 0, rkBusy = false;
const rkVon = (k, id) => rkFor === token() && rk?.[k]?.find(x => x.id === id)?.best || 0;
async function rkLoad(force) {
  const t = token(); if (!t || !S || document.hidden || rkBusy || (!force && rkFor === t && Date.now() - rkAt < 20000)) return; rkBusy = true;
  try { const d = await api('rekorde', { p_token: t }); if (t !== token() || !S) return; const neu = rkFor !== t || JSON.stringify(d) !== JSON.stringify(rk); rk = d; rkFor = t; rkAt = Date.now(); if (neu && (msShown() || tab === 'rang')) render(); }
  catch (e) { if (e.message === 'fehlt') { rk = null; rkFor = t; rkAt = Date.now() + 40000; } }
  finally { rkBusy = false; }
}
const rekorde = () => rkFor !== token() || !rk ? '' : `<h3 class="titel-kopf">Rekorde</h3><ul class="titel rekorde">${REKORDE.map(([k, name, wert]) => {
  const l = (rk[k] || []).filter(x => S.players.some(p => p.id === x.id)), best = l[0], i = l.findIndex(x => x.id === S.me), p = best && S.players.find(p => p.id === best.id);
  return `<li><button data-do="${k}" data-v="" aria-label="${name} spielen"><img alt="" src="plakat-${k}.webp"><span><b>${name}</b><span class="wer">${best ? `${disc(p)}<em>${nam(p)}</em>` : 'Noch kein Rekord'}</span>${best ? `<small>${wert(best.best)}</small>${i > 0 ? `<small>Du: ${zahl(l[i].best)}, Platz ${i + 1}</small>` : ''}` : ''}</span><i aria-hidden="true">›</i></button></li>`; }).join('')}</ul>`;
const TITLES = [
  ['luege', 'Bester Lügner', 'Am häufigsten gelogen, ohne erwischt zu werden', MASK], ['spuer', 'Spürnase', 'Am häufigsten den Lügner erkannt', '🔍'],
  ['bus', 'Schwarzfahrer', 'Die meisten Siege bei Busfahrer', '🎫'], ['fahrer', 'Stammfahrer', 'Am häufigsten Bus gefahren', '🚌'], ['pferde', 'Pferdeflüsterer', 'Am häufigsten auf das richtige Pferd gesetzt', '🏇'], ['strafe', 'Pechvogel', 'Die meisten Höchststrafen bei Picolo', '🌧️']];
function gameBoard() {
  const now = resKey === `${token()}|${since()}`, of = p => res?.[p.id] || {};
  if (!res || resKey.split('|')[0] !== token()) return `<div class="empty${offline ? '' : ' laedt'}"><p class="dim">${offline ? ERR.netz : 'Wird geladen …'}</p></div>`;
  const ps = S.players.map(p => ({ ...p, points: of(p).wins || 0, games: of(p).games || 0 })).sort((a, b) => b.points - a.points || a.games - b.games || a.name.localeCompare(b.name, 'de'));
  const top = ps.filter(p => p.points > 0).slice(0, 3), rest = ps.filter(p => !top.includes(p) && p.games);
  const best = TITLES.map(([k, ...t]) => { const n = Math.max(0, ...S.players.map(p => of(p)[k] || 0)); return [...t, n, n ? S.players.filter(p => of(p)[k] === n) : []]; });
  return `<div class="${now ? '' : 'stale'}">${top.length ? podium(top, ps, 'Sieg', 'Siege', 'data-wins') : `<div class="empty stack"><h2>Noch keine Siege</h2><p class="dim">Spielt „Finde den Lügner“, Busfahrer oder Pferderennen, dann füllt sich das Treppchen.</p></div>`}
    ${rest.length ? reihen(rest, ps, p => p.games === 1 ? '1 Partie' : `${p.games} Partien`, 'Sieg', 'Siege', 'data-wins') : ''}
    ${rekorde()}<h3 class="titel-kopf">Titel</h3><ul class="titel">${best.map(([name, why, art, n, who]) => `<li class="${n ? '' : 'frei'}"><i aria-hidden="true">${art}</i><span><b>${name}</b><small>${why}</small><span class="wer">${n ? `${who.slice(0, 3).map(disc).join('')}<em>${names((who.length > 3 ? who.slice(0, 2) : who).map(p => esc(p.name)).concat(who.length > 3 ? [`${who.length - 2} andere`] : []))}</em>` : 'Noch frei'}</span></span>${n ? `<strong class="num">${n}×</strong>` : ''}</li>`).join('')}</ul>
    <details class="regeln"><summary>So wird gezählt</summary><p><b>Finde den Lügner:</b> Ein Lügner gewinnt, wenn er nicht erwischt wird. Werden alle Lügner erwischt, gewinnen alle Ehrlichen.</p><p><b>Busfahrer:</b> Es gewinnt, wer nach der Pyramide die wenigsten Karten hat, bei Gleichstand mehrere. Wer fährt, gewinnt nie.</p><p><b>Pferderennen:</b> Es gewinnen alle, die auf das richtige Pferd gesetzt haben.</p><p><b>Picolo:</b> Hier gibt es keine Siege, nur den Titel Pechvogel.</p><p><b>Rekorde:</b> Es zählt dein bestes Spiel überhaupt, egal welcher Zeitraum oben gewählt ist. Dart hat im Spiel eine eigene Rangliste.</p><p>Leute ohne die App zählen nicht mit. Die Getränke-Punkte bleiben davon unberührt.</p></details></div>`;
}
// Ergebnisse vom Spiel an einem Handy. Ohne Netz bleiben sie liegen und gehen beim nächsten Mal raus.
function report(kind, rows, id = uuid()) {
  if (resOff) return;
  memo('deckel-melden', [...(memo('deckel-melden') || []), { code: S.code, p_id: id, p_game: kind, p_rows: rows }].slice(-40)); reports();
}
let reporting = false;
async function reports() {
  if (reporting || !S || resOff) return;
  const list = memo('deckel-melden') || [], next = list.find(x => x.code === S.code); if (!next) return;
  reporting = true; let done = false;
  const { code, ...x } = next;
  try { await api('result', { p_token: token(), ...x }); done = true; } catch (e) { done = e.message === 'bus_zug'; }      // Unbrauchbares nicht ewig wiederholen
  if (done) memo('deckel-melden', (memo('deckel-melden') || []).filter(y => y.p_id !== next.p_id));
  reporting = false;
  if (done) { resAt = 0; reports(); }
}

// ---------- Feiern nach dem Eintragen ----------
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
async function celebrate(kind, before) {
  const el = $(`[data-pts="${S.me}"]`), me = S.players.find(p => p.id === S.me); if (!el || !me) return;
  const from = before?.points ?? me.points, took = me.points > 0 && rank(me) === 1 && before && before.rank !== 1;
  if (calm()) return;
  el.scrollIntoView({ block: 'center' });
  const goal = el.getBoundingClientRect(), fly = document.createElement('div'), x = goal.left + goal.width / 2 - innerWidth / 2, y = goal.top + goal.height / 2 - innerHeight * .45;
  fly.className = 'fly'; fly.innerHTML = icon(kind); document.body.append(fly); el.textContent = zahl(from);
  const a = fly.animate([
    { transform: 'translate(-50%,-50%) scale(0) rotate(-25deg)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.15) rotate(8deg)', opacity: 1, offset: .28, easing: 'ease-in-out' },
    { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: .5, easing: 'cubic-bezier(.5,0,.8,.5)' },
    { transform: `translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(.16) rotate(200deg)`, opacity: .9 }], { duration: 1250, easing: 'ease-out' });
  await a.finished.catch(() => {}); fly.remove();
  const live = () => $(`[data-pts="${S?.me}"]`), t0 = performance.now(), to = me.points;
  live()?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 650, easing: 'ease-out' });
  if (took) confetti();
  (function count() {
    const e = live(), k = Math.min(1, (performance.now() - t0) / 700); if (!e) return;
    e.textContent = zahl(k < 1 ? Math.round(from + (to - from) * k) : S.players.find(p => p.id === S.me).points);
    if (k < 1) requestAnimationFrame(count);
  })();
}
function confetti(host = document.body) {
  const c = document.createElement('canvas'), w = c.width = innerWidth, h = c.height = innerHeight, x = c.getContext('2d'), t0 = performance.now();
  c.className = 'confetti'; host.append(c);
  const bits = Array.from({ length: 130 }, (_, i) => ({ x: i % 2 ? 0 : w, y: h * .55, vx: (i % 2 ? 1 : -1) * (.1 + Math.random() * .75) * w, vy: -(.5 + Math.random() * .9) * h, r: Math.random() * 6, s: 5 + Math.random() * 6, c: COLORS[i % COLORS.length][i % 3 ? 0 : 1] }));
  (function draw() {
    const t = (performance.now() - t0) / 1000; x.clearRect(0, 0, w, h);
    if (t > 3) return c.remove();
    x.globalAlpha = Math.min(1, (3 - t) * 2);
    for (const b of bits) {
      x.save(); x.translate(b.x + b.vx * (1 - Math.exp(-1.6 * t)) / 1.6 * 1.3, b.y + b.vy * t + .75 * h * t * t); x.rotate(b.r + t * 5); x.scale(1, Math.cos(b.r + t * 7));
      x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s, b.s, b.s * 1.6); x.restore();
    }
    requestAnimationFrame(draw);
  })();
}
const UHR = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }), DATUM = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric' });
const when = iso => { const d = new Date(iso), t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `${t} Uhr` : `${d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })}, ${t} Uhr`; };
const shortWhen = iso => { const d = new Date(iso); return (Date.now() - d < 864e5 ? UHR : DATUM).format(d); };
const expired = d => Date.now() - new Date(d.at) > 30 * 864e5;
const gone = back => `${back}<div class="empty"><p class="dim">Diese Person ist nicht mehr in der Runde.</p></div>`;
// Anzahl je Getränk im gewählten Zeitraum
function counts(p) {
  if (p.kinds) return p.kinds;
  const from = since(), n = {};
  for (const d of S.feed) if (d.player === p.id && (!from || new Date(d.at) >= new Date(from))) n[d.kind] = (n[d.kind] || 0) + 1;
  return n;
}
// Der Server schätzt den Wert. Gewicht und Geschlecht kommen so nie auf ein anderes Handy.
let level = { key: '', id: '', v: null, at: 0 };
const permil = v => v === null ? '…' : `ca. ${v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ‰`;
async function measure() {
  const id = $('#permil')?.dataset.id, key = `${id}|${S?.version}`;
  if (!id || document.hidden || (level.key === key && Date.now() - level.at < 25000)) return;
  level = { key, id, v: level.id === id ? level.v : null, at: Date.now() };
  try {
    const v = await api('promille', { p_token: token(), p_player: id });
    if (level.key !== key) return;
    level.v = v; const e = $('#permil'); if (e?.dataset.id === id) { e.textContent = permil(v); $('#pause')?.toggleAttribute('hidden', !(v >= 1)); }
  } catch { if (level.key === key) level.key = ''; }
}
setInterval(measure, 30000);
async function body() {
  let b; try { b = await api('body', { p_token: token() }); } catch (e) { return toast(say(e)); }
  open(`<div class="top"><h2>Promille genauer</h2><button data-do="close">Abbrechen</button></div>
    <p class="dim">Alles ist freiwillig. In der App sieht deine Angaben niemand außer dir, auch Tom nicht. Die anderen sehen nur den geschätzten Promillewert.</p>
    ${b.hidden ? '<p>Du hast schon etwas angegeben. Zu deinem Schutz steht es nur auf dem Handy, auf dem du es eingetragen hast. Du kannst es hier neu eintragen oder löschen.</p>' : ''}
    <label>Gewicht in kg<input type="text" id="b-kg" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="Keine Angabe" value="${b.kg || ''}"></label>
    <label>Größe in cm<input type="text" id="b-cm" inputmode="decimal" maxlength="4" autocomplete="off" placeholder="Keine Angabe" value="${b.cm || ''}"></label>
    <div class="stack tight"><span id="b-l">Geschlecht</span><div class="seg three" id="b-sex" role="group" aria-labelledby="b-l">${[['', 'Keine Angabe'], ['w', 'Frau'], ['m', 'Mann']].map(([v, t]) => `<button data-do="sex" data-v="${v}" aria-pressed="${(b.sex || '') === v}">${t}</button>`).join('')}</div></div>
    <div class="stack tight"><span id="b-f">Wie viel hast du heute gegessen?</span><div class="seg three food" id="b-food" role="group" aria-labelledby="b-f">${[[1, 'Kaum was'], [2, 'Normal'], [3, 'Viel']].map(([v, t]) => `<button data-do="sex" data-v="${v}" aria-pressed="${(b.food || 2) === v}"><b>${v}</b>${t}</button>`).join('')}</div>
    <p class="small dim">Gilt nur für heute. Morgen ab 6 Uhr steht es wieder auf 2.</p></div>
    <p class="err" id="b-err" role="alert"></p><button class="go" data-do="bodysave">Speichern</button>${b.set ? '<button class="link" data-do="bodydel">Meine Angaben löschen</button>' : ''}`);
}
async function bodysave(v, msg) {
  try { await api('body_set', { p_token: token(), p_kg: null, p_sex: null, p_cm: null, p_food: null, ...v }); level.key = ''; sheet.close(); measure(); toast(msg); }
  catch (e) { $('#b-err').textContent = say(e); }
}

function streakCard(id) {
  const { now, best, open } = streak(id), part = (t, n) => `<div class="${n ? '' : 'aus'}"><dt>${t}</dt><dd><span class="num">${FLAME}${n}</span> ${n === 1 ? 'Tag' : 'Tage'}</dd></div>`;
  return `<div class="streak"><dl>${part('Streak jetzt', now)}${part('Beste Streak', best)}</dl>${now && open ? '<p>Heute ist noch nichts eingetragen.</p>' : ''}</div>`;
}
function profile(id) {
  const own = id === S.me, p = S.players.find(p => p.id === id), me = S.players.find(p => p.id === S.me);
  const back = who ? `<button class="pill back" data-do="tab" data-v="rang">‹ Rangliste</button>` : '';
  if (!p) return gone(back);
  const n = counts(p), mine = own ? {} : counts(me), count = S.feed.filter(d => d.player === id).length;
  const list = [...new Set([...Object.keys(n), ...Object.keys(mine)])].sort((a, b) => (n[b] || 0) - (n[a] || 0) || (mine[b] || 0) - (mine[a] || 0));
  return `${back}<div class="spalten"><div><div class="person">${own ? `<button class="face" data-do="face" aria-label="Profilbild ändern">${kopf(p, 'best')}<span>${CAMERA}</span></button>` : kopf(p, 'best')}<div><h2>${nam(p)}</h2>${titel(id)}${p.echt && p.echt !== p.name ? `<p class="small dim">heißt eigentlich ${esc(p.echt)}</p>` : ''}
      ${own ? `<button class="text" data-do="face">${p.pic ? 'Profilbild ändern' : 'Profilbild hinzufügen'}</button>${S.admin ? '' : '<button class="text" data-do="name">Namen ändern</button>'}` : S.admin && p.pic ? `<button class="text" data-do="unface" data-v="${esc(id)}">Profilbild entfernen</button>` : ''}</div></div>
    ${seg()}<div class="${stale()}"><dl class="sums">${[['Punkte', p.points], ['Getränke', p.drinks], ['Platz', rank(p)]].map(([t, v]) => `<div><dt>${t}</dt><dd class="num ${v > 0 ? lang(v) : ''}">${v > 0 ? zahl(v) : v}</dd></div>`).join('')}</dl>
    ${span === 'heute' ? `<div class="permil"><span>Promille jetzt</span><b class="num" id="permil" data-id="${esc(id)}">${permil(level.id === id ? level.v : null)}</b>${own ? `<p id="pause" ${level.id === id && level.v >= 1 ? '' : 'hidden'}>Zeit für eine Pause.</p>` : ''}${own ? '<button class="pill" data-do="body">Heute viel oder wenig gegessen?</button>' : ''}<small>Grob geschätzt, Restalkohol zählt mit. Sagt nicht, ob man noch fahren darf.</small></div>` : ''}
    </div>${streakCard(id)}</div><div>${PLUS.statKnopf(id)}${stageLink(p)}${own ? NEUES.knopf() + FEEDBACK.knopf() : ''}<h3 class="titel-kopf">Getränke <span class="dim">${SPANS[span]}</span></h3><div class="${stale()}">
    ${list.length ? `<ul class="tiles">${list.map(k => `<li class="${n[k] ? '' : 'zero'}">${icon(k)}<span class="num">${n[k] || 0}×</span><b>${esc(kindName(k))}</b>${own ? '' : `<small>du ${mine[k] || 0}×</small>`}</li>`).join('')}</ul>`
      : `<div class="empty"><p class="dim">In diesem Zeitraum gibt es noch keine Getränke.</p></div>`}</div>
    ${count || p.drinks && mehrDa() ? `<button class="alt" data-do="album" data-v="${esc(id)}">${own ? 'Meine Fotos' : `Fotos von ${esc(p.name)}`} ansehen</button>` : ''}
    ${!S.admin || own ? '' : `<button class="link remove" data-do="kick" data-v="${esc(id)}">${esc(p.name)} aus der Runde löschen</button>`}</div></div>`;
}
// ---------- Meilensteine und Abzeichen ----------
// Zählt der Server (update-meilensteine.sql) über die ganze Zeit. Stufen und Zeichnungen stehen in abzeichen.js.
let ms = null, msFor = '', msAt = 0, msBusy = false, msOff = true;
try { msOff = localStorage['deckel-stufen'] !== 'da'; } catch {}      // erst zeigen, wenn die Datenbank es kennt
const msShown = () => !!who || tab === 'profil';
async function msLoad() {
  const t = token();
  if (!t || !S || document.hidden || msBusy || (msFor === t && Date.now() - msAt < 15000)) return;
  msBusy = true;
  try {
    const d = await api('milestones', { p_token: t });
    if (t !== token() || !S) return;
    const news = msOff || msFor !== t || JSON.stringify(d) !== JSON.stringify(ms);
    ms = d; msFor = t; msAt = Date.now(); msOff = false; try { localStorage['deckel-stufen'] = 'da'; } catch {}
    if (news && msShown()) render();
  } catch (e) { if (e.message === 'fehlt') { msOff = true; msFor = t; msAt = Date.now() + 45000; } }
  finally { msBusy = false; }
}
// Das Silvester-Abzeichen erkennt die App in der Nacht selbst, danach zählt es der Server (update-silvester.sql).
const imFest = id => S.feed.some(d => d.player === id && SILVESTER.drin(d));
const msOf = id => { if (msFor !== token() || !ms) return null; const n = { ...ms[id], ...Object.fromEntries([...REKORDE.map(r => r[0]), 'dart'].map(k => [k, rkVon(k, id)])), solo: REKORDE.filter(r => rkVon(r[0], id)).length }; return n.silvester || !imFest(id) ? n : { ...n, silvester: 1 }; };
const marken = n => BADGES.filter(b => b[0] !== 'silvester' || SILVESTER.nacht() || n?.silvester);      // danach sieht es nur noch, wer es hat
function stageLink(p) {
  if (msOff) return '';
  const n = msOf(p.id), got = n ? [...STONES.map(([k, , sign, steps]) => [levelOf(n[k] || 0, steps), sign]).filter(x => x[0]).map(([l, sign]) => stoneCap(sign, l)),
    ...marken(n).filter(b => n[b[0]] >= b[4]).map(b => badgeCap(b[3], b[5], true, b[6]))] : [];
  return `<button class="korken" data-do="stufen" data-v="${esc(p.id)}"><span class="reihe">${got.length ? got.slice(-3).join('') : stoneCap('krug', 0)}</span><span><b>Meilensteine und Abzeichen</b><small>${n ? `${got.length} von ${STONES.length + marken(n).length} gesammelt` : 'Wird geladen …'}</small></span><i aria-hidden="true">›</i></button>`;
}
function stages() {
  const p = S.players.find(p => p.id === who), back = '<button class="pill back" data-do="unalbum">‹ Profil</button>';
  if (!p) return gone(back);
  const n = msOf(who), head = `${back}<div class="person klein">${kopf(p, 'best')}<h2>${who === S.me ? 'Deine Sammlung' : `Sammlung von ${esc(p.name)}`}</h2></div>`;
  if (!n) return `${head}<div class="empty${offline ? '' : ' laedt'}"><p class="dim">${offline ? ERR.netz : 'Wird geladen …'}</p></div>`;
  return `${head}<h3 class="titel-kopf">Meilensteine</h3><ul class="steine">${STONES.map(([k, name, sign, steps]) => {
    const v = n[k] || 0, l = levelOf(v, steps), next = steps[l];
    return `<li>${stoneCap(sign, l)}<div><b>${name}</b><small>${next ? `${l ? `${LEVELS[l][0]}, noch` : 'Noch'} ${next - v} bis ${LEVELS[l + 1][0]}` : 'Diamant, höchste Stufe'}</small></div><span class="num">${v}</span>
      <ol class="stufen" aria-hidden="true">${steps.map((s, i) => { const from = steps[i - 1] || 0; return `<li class="s${i + 1} ${v >= s ? 'da' : ''}"><progress max="${s - from}" value="${Math.min(s - from, Math.max(0, v - from))}"></progress>${s}</li>`; }).join('')}</ol></li>`;
  }).join('')}</ul>
    <h3 class="titel-kopf">Abzeichen</h3><ul class="marken">${marken(n).map(([k, name, why, sign, goal, face, gold]) => { const v = n[k] || 0, got = v >= goal;
    return `<li class="${got ? 'da' : ''}">${badgeCap(sign, face, got, gold)}<b>${name}</b><small>${why}</small><em>${got ? 'Geschafft' : goal > 1 ? `${zahl(v)} von ${zahl(goal)}` : 'Noch offen'}</em></li>`; }).join('')}</ul>
    <details class="regeln"><summary>So wird gezählt</summary><p><b>Bilder:</b> Jeder Eintrag hat ein Foto und zählt. Er zählt weiter, wenn das Foto nach 30 Tagen gelöscht wird.</p><p><b>Getränke gesamt:</b> Alle Einträge, ältere alkoholfreie ausgenommen.</p><p><b>Spiele:</b> Jede gespielte Partie zählt, egal wer gewinnt. „Finde den Lügner“ zählt nach dem Auflösen, Busfahrer nach der Pyramide, Picolo ab der zehnten Karte und Pferderennen nach jedem Rennen.</p><p><b>Abzeichen der Solo-Spiele:</b> Es zählt dein Rekord, auch von früher.</p><p>Spiele zählen erst seit dem 25. Dezember 2026.</p>${marken(n).some(b => b[0] === 'silvester') ? '<p><b>Silvester 2026:</b> Ein Foto vom 31. Dezember ab 18 Uhr bis 1. Januar um 6 Uhr.</p>' : ''}</details>`;
}
function person() {
  const p = S.players.find(p => p.id === who), list = S.feed.filter(d => d.player === who);
  const back = '<button class="pill back" data-do="unalbum">‹ Profil</button>';
  if (!p) return gone(back);
  return back + (list.length || !mehrDa() ? feed(list) : '') + mehrZeile();
}
function feed(list, chips) {
  if (!list.length) return '<div class="empty stack"><h2>Noch keine Fotos</h2><p class="dim">Hier landet jedes Getränk der Runde.</p></div>';
  return PLUS.wand(list, chips) + (chips ? mehrZeile() : '');
}
// Ein Polaroid: klein an der Fotowand (antippen macht es groß) oder groß in der Einzelansicht
function polaroid(d, big) {
  const name = nameOf(d.player), kind = kindName(d.kind), what = d.label || kind, all = d.label ? `${d.label} (${kind})` : kind;
  const n = Object.keys(d.react).length, top = EMOJI.map(e => [e, Object.values(d.react).filter(x => x === e).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join('');
  const inner = `${expired(d) ? `<span class="photo faded">${icon(d.kind)}${big ? '<span>Foto nach 30 Tagen gelöscht</span>' : ''}</span>` : `<img class="photo${pics[d.id] ? ' da' : ''}" data-id="${esc(d.id)}" alt="Foto: ${esc(all)} von ${esc(name)}" ${pics[d.id] ? `src="${pics[d.id]}"` : ''}>`}<i class="fix"></i>
    <span class="cap"><b>${nam(S.players.find(p => p.id === d.player) || { name })}</b><em class="${lang(d.points)}">${d.mal > 1 ? '<i>×2</i>' : ''}+${zahl(d.points)}</em><small>${esc(big ? all : what)}</small><small>${big ? when(d.at) : shortWhen(d.at)}</small></span>`;
  const gold = hatEr(d.player, 'foto') ? ' vergoldet' : ''; if (big) return `<div class="pol big${gold}">${inner}</div>`;
  const auf = rasch === d.id, ich = d.react[S.me];
  return `<div class="pol klein${gold}${auf ? ' auf' : ''}"><button class="ganz" data-do="comments" data-v="${esc(d.id)}" aria-label="${esc(`${all} von ${name} groß ansehen`)}"></button>${inner}<button class="tag ${ich ? 'meins' : ''}" data-do="rasch" data-v="${esc(d.id)}" aria-expanded="${auf}" aria-label="Reagieren${n ? `, schon ${n}` : ''}${d.comments ? `, ${d.comments === 1 ? '1 Kommentar' : `${d.comments} Kommentare`}` : ''}">${n ? `<span>${top} ${n}</span>` : SMILE}${d.comments ? `<span>${BUBBLE}${d.comments}</span>` : ''}</button>${auf ? `<div class="rasch" role="group" aria-label="Reaktion wählen">${EMOJI.map(e => `<button data-do="react" data-v="${esc(d.id)}" data-e="${e}" aria-pressed="${ich === e}">${e}</button>`).join('')}</div>` : ''}</div>`;
}
const reactions = d => EMOJI.map(e => { const n = Object.values(d.react).filter(x => x === e).length; return `<button data-do="react" data-v="${esc(d.id)}" data-e="${e}" aria-pressed="${d.react[S.me] === e}">${e}${n ? `<b>${n}</b>` : ''}</button>`; }).join('');

let rasch = '';                            // an der Fotowand: bei diesem Foto stehen die Reaktionen gerade offen
const SMILE = line('<circle cx="12" cy="15.500" r="8.500"/><path d="M8.500 18c1.800 2.400 5.200 2.400 7 0M9.300 13.500h.01M14.700 13.500h.01M23 3v7M19.500 6.500h7"/>');
document.addEventListener('click', e => { if (rasch && !e.target.closest('.rasch,.tag')) { rasch = ''; render(); } }, true);
const EMOJI = ['🍻', '🔥', '😂', '😍', '😮'];
const echtOf = id => echt(S.players.find(p => p.id === id) || { name: 'Jemand' });
const nameOf = id => S.players.find(p => p.id === id)?.name || 'Jemand';

// ---------- Foto groß mit Reaktionen und Kommentaren ----------
let under = { id: '', n: -1 };
function comments(id, woher) {
  const d = S.feed.find(d => d.id === id); if (!d) return toast(ERR.weg);
  under = { id, n: -1 };
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${PLUS.zaehler(id)}${polaroid(d, true)}<div class="react" id="c-react" role="group" aria-label="Reaktionen">${reactions(d)}</div><p class="small dim" id="c-who"></p><div id="c-list" class="notes" aria-live="polite"><p class="dim">Wird geladen …</p></div>
    ${S.admin || fixable(d) ? `<div class="acts">${fixable(d) ? `<button data-do="fix" data-v="${esc(id)}">Sorte ändern</button>` : ''}${S.admin ? `<button data-do="points" data-v="${esc(id)}">Punkte ändern</button>` : ''}<button class="del" data-do="del" data-v="${esc(id)}">Löschen</button></div>` : ''}
    ${!S.admin && fixable(d) ? `<p class="small dim fixtime">Bis ${new Date(landed(d) + FIX).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr kannst du das noch selbst korrigieren.</p>` : ''}
    <form id="c-form" autocomplete="off"><input type="text" id="c-text" maxlength="300" placeholder="Kommentar" aria-label="Kommentar" enterkeyhint="send"><button aria-label="Senden">${UP}</button></form>`, woher ? 'single weiter' : 'single'); PLUS.wisch(id, woher);
  const i = sheet.querySelector('img[data-id]'); if (i) photo(i);
  talkUnder();
}
const UP = line('<path d="M14 22V6M7 13l7-7 7 7" stroke-width="3"/>');
async function talkUnder(force) {
  const box = $('#c-list'), id = under.id, d = S?.feed.find(d => d.id === id);
  if (!box || !sheet.open) return;
  if (!d) { sheet.querySelectorAll('.pol,.react,.acts,.fixtime,#c-form').forEach(x => x.remove()); $('#c-who').textContent = ''; box.innerHTML = `<p class="dim">${ERR.weg}</p>`; return; }
  $('#c-react').innerHTML = reactions(d); const em = sheet.querySelector('.cap em'); em.textContent = `+${zahl(d.points)}`; em.className = lang(d.points);
  $('#c-who').textContent = Object.entries(d.react).map(([p, e]) => `${e} ${nameOf(p)}`).join('   ');
  if (under.n === d.comments && !force) return;
  try {
    const list = await api('comments', { p_token: token(), p_drink: id });
    if (under.id !== id || !$('#c-list')) return;
    under.n = list.length; under.list = list;
    $('#c-list').innerHTML = list.map(c => `<div class="note"><b>${esc(nameOf(c.player))}</b><span class="small dim">${when(c.at)}</span>${S.admin ? `<button class="kick" data-do="uncomment" data-v="${esc(c.id)}" aria-label="Kommentar löschen">${CROSS}</button>` : ''}<p>${esc(c.text)}</p></div>`).join('') || '<p class="dim">Noch keine Kommentare.</p>';
    if (force) sheet.scrollTop = 1e9;
  } catch (e) { if ($('#c-list') && under.n < 0) $('#c-list').innerHTML = `<p class="err">${say(e)}</p>`; }
}
async function comment() {
  const f = $('#c-text'), text = f.value.trim(), b = $('#c-form button'); if (!text || b.disabled) return;
  const id = under.id;
  if (under.text !== text) { under.text = text; under.key = uuid(); }        // beim Wiederholen nicht doppelt
  b.disabled = true;
  try { await api('comment', { p_token: token(), p_id: under.key, p_drink: id, p_text: text }); mehr.am = 0; under.text = ''; f.value = ''; await talkUnder(true); sync(true); }
  catch (e) { toast(say(e)); } finally { b.disabled = false; }
}

// ---------- Wochenrückblick ----------
let week = { key: '', d: null }, weekWait = 0;
const weekKey = () => { const d = new Date(); d.setHours(d.getHours() - 6); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return `${token()}|${d.toDateString()}`; };
async function review(force) {
  const key = weekKey(); if (!S || (!force && (week.key === key || Date.now() < weekWait))) return;
  weekWait = Date.now() + 60000;
  try { const d = await api('week', { p_token: token() }); if (key !== weekKey() || !S) return; week = { key, d }; if (d && !force) render(); } catch {}
}
const weekSeen = () => { try { return localStorage[`rueckblick-${S.code}`] === week.d.from; } catch { return true; } };
const span7 = () => { const f = s => new Date(`${s}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }); return `${f(week.d.from)} bis ${f(week.d.to)}`; };
function weekCard() {
  if (week.key !== weekKey() || !week.d) return '';
  return !weekSeen() ? `<button class="week" data-do="week"><span><b>Euer Wochenrückblick ist da</b><small>${span7()}</small></span><i aria-hidden="true">›</i></button>` : span === 'woche' ? '<button class="alt weekly" data-do="week">Rückblick auf letzte Woche</button>' : '';
}
async function showWeek() {
  await review(true); if (!week.d) return;
  try { localStorage[`rueckblick-${S.code}`] = week.d.from; } catch {}
  const w = week.d, top = w.top.filter(t => S.players.some(p => p.id === t.player)), wins = top.filter(t => t.rank === 1), P = id => S.players.find(p => p.id === id);
  open(`<div class="top"><h2>Wochenrückblick</h2><button data-do="close">Fertig</button></div><p class="dim">${span7()}, zusammen ${w.drinks === 1 ? '1 Getränk' : `${w.drinks} Getränke`}</p>
    ${wins.length ? `<div class="winner">${wins.slice(0, 3).map(t => disc(P(t.player))).join('')}<p>${wins.length > 1 ? 'Wochensieger, gleichauf' : 'Wochensieger'}</p><h2>${esc(wins.map(t => nameOf(t.player)).join(' und '))}</h2><b class="num">${pt(wins[0].points)}</b></div>` : ''}
    ${top.length > wins.length ? `<div class="list">${top.filter(t => t.rank > 1).map(t => `<div class="row"><span>${t.rank}. ${esc(nameOf(t.player))}</span><b>${pt(t.points)}</b></div>`).join('')}</div>` : ''}
    ${w.kinds.length ? `<h3>Beliebtestes Getränk</h3><div class="list">${w.kinds.map(k => `<div class="row fav"><span>${icon(k.kind)}${esc(kindName(k.kind))}</span><b>${k.n}×</b></div>`).join('')}</div>` : ''}
    <h3>Foto der Woche</h3>${w.photo ? `<img class="pic" data-id="${esc(w.photo.id)}" alt="Foto der Woche von ${esc(nameOf(w.photo.player))}" ${pics[w.photo.id] ? `src="${pics[w.photo.id]}"` : ''}><p class="dim">${esc(nameOf(w.photo.player))} mit ${esc(w.photo.label || kindName(w.photo.kind))}, ${w.photo.n === 1 ? '1 Reaktion' : `${w.photo.n} Reaktionen`}</p>` : '<p class="dim">Diesmal keins, denn kein Foto hat eine Reaktion bekommen.</p>'}`);
  const i = sheet.querySelector('img[data-id]'); if (i) photo(i);
  render();
}

// Fotos erst laden, wenn man hinscrollt, und auf dem Handy behalten: als Bild, nicht als Text, das spart dort ein Viertel Platz.
// pics: Foto -> kurze Adresse (blob:). Mit dem ganzen Bild als Text im HTML dauerte das Neuzeichnen der Fotowand zu lange.
const pics = {}, loading = new Set();
const alsBild = t => { const b = atob(t.slice(t.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); };
const fotoBox = () => self.caches?.open('fotos').catch(() => null);
// Eben eingetragenes Foto: gleich behalten, sonst lädt dieses Handy das eigene Bild später noch einmal herunter
async function meins(id, t) {
  if (pics[id]) return;
  const b = alsBild(t); pics[id] = URL.createObjectURL(b);
  try { await (await fotoBox())?.put(`foto-${id}`, new Response(b)); } catch {}
}
async function tidy() {                  // abgelaufene und gelöschte Fotos auch vom Handy entfernen
  try {
    const box = await caches.open('fotos'), keep = new Set(S.feed.filter(d => !expired(d)).map(d => `foto-${d.id}`).concat(S.players.filter(p => p.pic).map(p => `av-${p.id}-${p.pic}`)));
    for (const q of await box.keys()) if (!keep.has(q.url.split('/').pop())) await box.delete(q);
    for (const id in pics) if (!keep.has(`foto-${id}`)) { URL.revokeObjectURL(pics[id]); delete pics[id]; }      // sonst bleibt das Bild bis zum Schließen im Arbeitsspeicher
  } catch {}
}
let facing = false;
async function faces() {
  if (facing) return;
  facing = true; let neu = false;
  try {
    const box = await self.caches?.open('fotos').catch(() => null);
    await Promise.all(S.players.filter(p => p.pic && av[p.id]?.v !== p.pic).map(async p => { try {
      const key = `av-${p.id}-${p.pic}`;
      let data = await (await box?.match(key))?.text();
      if (!data) { data = await api('avatar', { p_token: token(), p_player: p.id }); if (data) box?.put(key, new Response(data)).catch(() => {}); }
      if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)) { av[p.id] = { v: p.pic, src: data }; neu = true; }
    } catch {} }));                      // eins, das nicht lädt, hält die anderen nicht auf
  } catch {} finally { facing = false; }
  if (neu && S) { render(); if (sheet.open && sheet.className === 'game' && !pressed && !$('#g-name')?.value) showGame(false); }
}
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const eye = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { eye.unobserve(e.target); photo(e.target); } }), { rootMargin: '400px' });
async function photo(img) {
  const id = img.dataset.id;
  if (pics[id] || loading.has(id)) return;
  img.src = EMPTY; loading.add(id);
  try {
    const box = await fotoBox(), key = `foto-${id}`;
    let b = await (await box?.match(key))?.blob();
    if (b?.type !== 'image/jpeg') {        // noch nicht da, oder von früher als Text gespeichert
      let t = await b?.text(); if (!t?.startsWith('data:')) t = await api('photo', { p_token: token(), p_drink: id });
      if (!t?.startsWith('data:image/jpeg;base64,')) { document.querySelectorAll('img[data-id]').forEach(i => i.dataset.id === id && i.classList.add('ohne', 'da')); return; }      // der Server hat es nicht mehr
      b = alsBild(t); box?.put(key, new Response(b)).catch(() => {});
    }
    pics[id] ||= URL.createObjectURL(b);
    document.querySelectorAll('img[data-id]').forEach(i => { if (i.dataset.id === id) { i.src = pics[id]; i.classList.add('da'); } });
  } catch { setTimeout(() => document.querySelectorAll('img[data-id]').forEach(i => { if (i.dataset.id === id) eye.observe(i); }), 5000); }
  finally { loading.delete(id); }
}

function start(code = pending || lastCode()) {
  const demo = ring(COLORS[0], `<g transform="translate(66 64) scale(1.7)">${I.cocktail}</g>`);
  app.innerHTML = `<div class="hero">${demo}</div><div id="start" class="stack">
    <div><h1>Wer führt heute Abend?</h1><p class="dim">Getränk fotografieren, Punkte kassieren, Rangliste anführen.</p></div>
    <form id="f" class="stack" autocomplete="off">
      <label ${code ? 'hidden' : ''}>Code oder Einladungslink<input type="text" id="f-code" value="${esc(code)}" autocapitalize="characters" autocorrect="off" spellcheck="false" required></label>
      <label>Dein Name<input type="text" id="f-name" maxlength="16" autocomplete="nickname" required></label>
      <p class="small dim">Warst du schon dabei? Gib denselben Namen ein, dann bist du wieder in deinem Konto.</p>
      <label id="l-pin" hidden>PIN<input type="text" id="f-pin" maxlength="8" inputmode="numeric" autocomplete="off"></label>
      <label class="check"><input type="checkbox" id="f-age" required>Ich bin mindestens 18 Jahre alt.</label>
      <p class="err" id="f-err" role="alert"></p>
      <button class="go">Mitspielen</button></form>
    ${code ? '<button class="link" data-do="code">Anderen Code eingeben</button>' : ''}
    ${runs.length ? '<button class="link" data-do="back">Zurück zu meiner Runde</button>' : ''}</div>`;
}
let pending = '', adding = false;
const lastCode = () => { try { return adding ? '' : localStorage.deckelCode || ''; } catch { return ''; } };

const LINK = /#(ich=)?([A-Za-z0-9]+)\s*$/;
const PIN = { noetig: 'Dieses Konto ist mit einer PIN geschützt.', falsch: 'Die PIN stimmt nicht.', gesperrt: 'Zu viele falsche PINs. Versuch es in 10 Minuten wieder.' };
async function submit(ev) {
  ev.preventDefault();
  const btn = $('.go', ev.target), err = $('#f-err'); btn.disabled = true; err.textContent = '';
  try {
    const v = $('#f-code').value.trim(), code = v.match(LINK)?.[2] || v, pin = $('#f-pin').value.trim();
    const r = await api('join', { p_code: code, p_name: $('#f-name').value, ...(pin && { p_pin: pin }) });
    if (r.pin) { $('#l-pin').hidden = false; err.textContent = PIN[r.pin]; btn.disabled = false; $('#f-pin').focus(); return; }
    enter(r.token, r.group, code.toUpperCase()); pending = ''; adding = false; tab = 'rang'; fresh = true;
    try { localStorage.deckelCode = code; } catch {}
    history.replaceState(null, '', location.pathname);
    render(); scrollTo(0, 0); await sync(true);
    if (r.back) toast(`Willkommen zurück, ${r.name}!`); else if (S && !memo('deckel-willkommen')) PLUS.willkommen();
  } catch (e) { err.textContent = say(e); btn.disabled = false; }
}

// ---------- Spiele: Finde den Lügner ----------
// Läuft nur auf diesem Handy, das reihum geht. Der Stand liegt im Speicher, damit ein gesperrtes Handy das Spiel nicht beendet.
const ROUNDS = 2;
const memo = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage[k] || 'null'); localStorage[k] = JSON.stringify(v); } catch { return null; } };
let game = memo('deckel-spiel'), setup = null, locked = 0;
const keep = () => memo('deckel-spiel', game && { ...game, pick: [] });
const maxLiars = n => Math.max(1, Math.floor((n - 1) / 2));      // die Ehrlichen bleiben in der Mehrheit
// Hat jemand seinen Namen geändert, ziehen die Spiele an diesem Handy mit: Sie merken sich Leute mit Namen, weil Gäste keine Kennung haben.
function umbenannt(alt, d) {
  if (!alt || alt.code !== d.code) return;
  const neu = new Map(); for (const p of d.players) { const a = alt.players.find(a => a.id === p.id); if (a && echt(a) !== p.name) neu.set(echt(a), p.name); }
  if (!neu.size) return;
  const um = l => { const x = l.map(n => neu.get(n) ?? n); return new Set(x).size === x.length ? x : l; };      // heißt ein Gast schon so, bleibt alles beim Alten
  const keys = o => Object.fromEntries(Object.entries(o).map(([n, v]) => [neu.get(n) ?? n, v]));
  if (game) { game.names = um(game.names); keep(); }
  if (rd) { rd.names = um(rd.names); rdKeep(); }
  if (ds) { ds.names = um(ds.names); dsKeep(); }
  if (solo) { const x = um(solo.names); if (x !== solo.names) { solo.names = x; solo.who = um(solo.who); solo.turns = keys(solo.turns); solo.hits = keys(solo.hits); soloKeep(); } }
  if (setup?.picked) setup.picked = um(setup.picked);
  const l = memo(`deckel-leute-${d.code}`); if (l?.picked) memo(`deckel-leute-${d.code}`, { ...l, picked: um(l.picked) });
  const m = memo('deckel-melden'); if (m?.length) memo('deckel-melden', m.map(x => x.code === d.code ? { ...x, p_rows: x.p_rows.map(r => ({ ...r, name: neu.get(r.name) ?? r.name })) } : x));
}
const liarsText = n => n === 1 ? '1 Lügner' : `${n} Lügner`;
const running = () => game && game.phase !== 'end';
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Profilbild zum Namen. Wer die App nicht hat, bekommt den Anfangsbuchstaben in einer festen Farbe.
const mug = name => disc(S?.players.find(p => p.name === name || p.echt === name) || { name, tone: COLORS[[...name].reduce((n, c) => n + c.codePointAt(0), 0) % COLORS.length] });
const mugs = (name, mark, admin) => `<span class="mug">${mug(name)}${mark ? `<i>${mark}</i>` : ''}</span><span>${nam(S?.players.find(p => p.name === name || p.echt === name) || { name })}${chief(admin)}</span>`;

// Ein Plakat je Spiel. Ein Tipp irgendwo darauf drückt den weißen Knopf.
const poster = (cls, bild, title, facts, live, buttons) => `<section class="gamecard stack ${cls}"><div class="art"><img src="plakat-${bild}.webp" alt="" decoding="async"></div><h2>${title}</h2><p class="${live ? 'live' : 'facts'}">${live || facts}</p>${buttons}</section>`;
const doing = (host, n, lobby) => lobby ? `${esc(host)} wartet auf Mitspieler, ${n} ${n === 1 ? 'ist' : 'sind'} dabei` : `Es läuft gerade ein Spiel mit ${n} Leuten`;
const KREISEL = line('<path d="M4 9h3.500c6 0 7 10 13 10H24M4 19h3.500c2.200 0 3.700-1.300 5-3M15 12c1.300-1.700 3-3 5.500-3H24M21 6l3 3-3 3M21 16l3 3-3 3"/>');
let leute = 0;                             // Filter: 0 alle, sonst wie viele mitspielen (3 heißt ab drei)
const SPIELE = [['casino', 1, 'Casino', () => casCard(), () => casOn()], ['luegner', 3, 'Finde den Lügner', () => lgCard(), () => lgOn()], ['picolo', 3, 'Picolo', () => cdCard(), () => cdOn()], ['bus', 3, 'Busfahrer', () => busCard(), () => busOn()], ['rad', 2, 'Glücksrad', () => poster('p-rad', 'rad', 'Glücks&shy;rad', 'Ab 2 Leuten, an einem Handy', '', '<button class="go" data-do="rad" data-v="neu">Spielen</button>')],
  ['bieramide', 3, 'Bieramide', () => pyCard(), () => pyOn()], ['pferd', 2, 'Pferderennen', () => hzCard(), () => hzOn()], ['wuerfel', 2, 'Würfelspiel', () => dzCard(), () => dzOn()], ['flipper', 1, 'Flipper', () => poster('p-flip', 'flipper', 'Flipper', 'Allein am eigenen Handy', '', '<button class="go" data-do="flipper" data-v="">Spielen</button>')],
  ['bierturm', 1, 'Bierturm', () => poster('p-turm', 'bierturm', 'Bierturm', 'Allein am eigenen Handy', '', '<button class="go" data-do="bierturm" data-v="">Spielen</button>')],
  ['barkeeper', 1, 'Barkeeper', () => poster('p-bar', 'barkeeper', 'Barkeeper', 'Allein am eigenen Handy', '', '<button class="go" data-do="barkeeper" data-v="">Spielen</button>')],
  ['zapf', 1, 'Perfekt gezapft', () => poster('p-zapf', 'zapf', 'Perfekt gezapft', 'Allein am eigenen Handy', '', '<button class="go" data-do="zapf" data-v="">Spielen</button>')],
  ['heimweg', 1, 'Betrunken nach Hause', () => poster('p-heim', 'heimweg', 'Betrunken nach Hause', 'Allein am eigenen Handy', '', '<button class="go" data-do="heimweg" data-v="">Spielen</button>')],
  ['dart', 1, 'Dart', () => dtCard(), () => dtOn()]];
const KURZ = { casino: 'Allein oder zusammen', dart: 'Allein oder zu zweit' };
// Wer ein Spiel öffnet, findet es beim nächsten Mal weiter oben
document.addEventListener('click', e => { const g = e.target.closest('[data-spiel] .go,[data-spiel] .link')?.closest('[data-spiel]').dataset.spiel; if (g) memo('deckel-zuletzt', [g, ...(memo('deckel-zuletzt') || []).filter(x => x !== g)]); }, true);
const passt = g => !leute || g[0] === 'dart' || g[0] === 'casino' || (leute === 1 ? g[1] === 1 : g[1] > 1 && g[1] <= leute);
// Läuft gerade etwas, steht es ganz oben
function games() {
  // Läuft eins oder ist eins angefangen (dann hat die Karte zwei Knöpfe), steht es groß über den anderen
  const neu = memo('deckel-zuletzt') || [], platz = g => { const i = neu.indexOf(g[0]); return i < 0 ? 99 : i; };
  const l = SPIELE.filter(g => passt(g) || g[4]?.()).map(g => { const h = g[3](); return { g, h, gross: !!g[4]?.() || /class="(live|link)"/.test(h) }; }).sort((a, b) => b.gross - a.gross || platz(a.g) - platz(b.g));
  return `<div class="wahl spielwahl"><div class="seg">${[[0, 'Alle'], [1, 'Allein'], [2, 'Zu zweit'], [3, 'Ab 3']].map(([v, t]) => `<button data-do="leute" data-v="${v}" aria-pressed="${leute === v}">${t}</button>`).join('')}</div>${l.length > 1 ? `<button class="pill rundk" data-do="los" aria-label="Spiel auslosen">${KREISEL}</button>` : ''}</div><div class="spiele">${l.map(({ g, h, gross }) => `<div class="spiel ${gross ? '' : 'klein'}" data-spiel="${g[0]}">${gross ? h : h.replace(/<p class="facts">.*?<\/p>/, `<p class="facts">${KURZ[g[0]] || (g[1] === 1 ? 'Allein' : `Ab ${g[1]} Leuten`)}</p>`)}</div>`).join('')}</div>`;
}
// Kann sich keiner entscheiden, lost die App ein Spiel aus
function losen() {
  const l = SPIELE.filter(passt); let i = 0, n = calm() ? 1 : 14 + Math.floor(Math.random() * l.length); const ziel = l[Math.floor(Math.random() * l.length)];
  open(`<h2>Was spielen wir?</h2><div class="losbild"><img alt="" src="plakat-${ziel[0]}.webp"></div><h3 class="losname" aria-live="polite">&nbsp;</h3><button class="go" data-do="losgeht" data-v="${ziel[0]}" disabled>Spielen</button><button class="alt" data-do="los">Noch mal losen</button>`, 'los');
  const img = $('.losbild img', sheet), name = $('.losname', sheet); for (const g of l) new Image().src = `plakat-${g[0]}.webp`;
  (function weiter() {
    if (!img.isConnected) return; const g = --n > 0 ? l[i++ % l.length] : ziel; img.src = `plakat-${g[0]}.webp`; name.textContent = g[2]; TON.play('radtick');
    if (n > 0) return setTimeout(weiter, 60 + 260 * (1 - Math.min(1, n / 12)) ** 2); $('.go', sheet).disabled = false; $('.losbild', sheet).classList.add('fest'); TON.play('gong');
  })();
}
function lgCard() {
  const on = lgOn(), mine = on && lgMe(), n = on ? lgIn().length : 0, lobby = on && lg.phase === 'lobby', B = (cls, act, v, t) => `<button class="${cls}" data-do="${act}" data-v="${v}">${t}</button>`;
  return poster('p-liar', 'luegner', 'Finde den Lügner', 'Ab 3 Leuten', on && doing(nameOf(lg.host), n, lobby),
    on ? B('go', 'liar', mine || !lobby ? 'show' : 'join', mine ? 'Weiterspielen' : lobby ? 'Mitspielen' : 'Zuschauen') + B('link', 'game', running() ? 'resume' : 'setup', running() ? 'An diesem Handy weiterspielen' : 'An einem Handy spielen')
      : running() ? B('go', 'game', 'resume', 'Weiterspielen') + B('link', 'liar', 'choose', 'Neues Spiel') : B('go', 'liar', 'choose', 'Spielen'));
}
function pickWord() {
  let used = memo('deckel-woerter') || [], free = WOERTER.filter(w => !used.includes(w[0]));
  if (!free.length) { used = []; free = WOERTER; }
  const w = free[Math.floor(Math.random() * free.length)];
  memo('deckel-woerter', [...used, w[0]]);
  return w;
}
function deal(names, count) {
  const [word, hint] = pickWord(), ids = names.map((_, i) => i);
  game = { phase: 'reveal', names, liars: shuffle([...ids]).slice(0, count), word, hint, first: Math.floor(Math.random() * names.length), i: 0, round: 1, votes: [], pick: [], seen: false };
}
// Verurteilt ist, wer bei den Stimmen eindeutig unter den ersten steht. Bei Gleichstand um den letzten Platz kommt man davon.
// list: [{ name, n: Stimmen, liar, gone: ausgestiegen }], k: Zahl der Lügner
const isCaught = (x, list, k) => x.n > 0 && !x.gone && list.filter(y => !y.gone && y.n >= x.n).length <= k;
const allCaught = (list, k) => list.filter(x => x.liar && isCaught(x, list, k)).length === k;
const gameList = () => game.names.map((name, i) => ({ name, n: game.votes.flat().filter(v => v === i).length, liar: game.liars.includes(i) }));
function endView(list, k, word, hint, broken) {
  const liars = list.filter(x => x.liar), c = liars.filter(x => isCaught(x, list, k)).length;
  const all = list.filter(x => !x.gone).reduce((a, x) => a + x.n, 0);
  return `<h2 class="huge stempel">${broken ? 'Vorzeitig zu Ende' : c === k ? 'Erwischt!' : c ? `${c} von ${k} erwischt` : k === 1 ? 'Der Lügner gewinnt!' : 'Die Lügner gewinnen!'}</h2>
    ${broken ? '<p class="dim">Es sind zu viele Leute ausgestiegen oder kein Lügner ist mehr dabei.</p>' : ''}
    <div class="fahndung ${liars.length > 1 ? 'viele' : ''}">${liars.map(x => `<figure><div class="zelle">${mug(x.name)}${!broken && !x.gone && isCaught(x, list, k) ? GITTER : ''}</div><figcaption><b>${esc(x.name)}</b><span>hat gelogen</span>${broken || x.gone ? '' : `<span>${x.n} von ${all} Stimmen</span>`}${broken && !x.gone ? '' : `<em class="${!x.gone && isCaught(x, list, k) ? 'zu' : ''}">${x.gone ? 'ausgestiegen' : isCaught(x, list, k) ? 'erwischt' : 'entkommen'}</em>`}</figcaption></figure>`).join('')}</div>
    <div class="beweise"><p><span>Geheimes Wort</span><b>${esc(word)}</b></p><p><span>Hinweis</span><b>${esc(hint)}</b></p></div>
    ${broken ? '' : `<h3>Stimmen</h3><div class="list">${list.filter(x => !x.gone).sort((x, y) => y.n - x.n).map(x => `<div class="row"><span class="pers">${mugs(x.name)}</span><span class="zahl">${strokes(x.n)}<b class="num">${x.n}</b></span></div>`).join('')}</div>
    <p class="small dim">Bei Gleichstand kommt der Lügner davon.</p>`}`;
}
// Was eine Person über das Wort erfährt
// Beide Zettel haben dieselbe Farbe, damit niemand von weitem sieht, wer lügt.
const secret = (liar, word, hint, k) => `${liar ? MASKE : LUPE}<h2>${liar ? 'Du lügst!' : 'Du weißt es!'}</h2><div class="zettel"><span>${liar ? 'Dein einziger Hinweis:' : 'Das geheime Wort:'}</span><b class="${(liar ? hint : word).length > 11 ? 'lang' : ''}">${esc(liar ? hint : word)}</b></div><p>${liar
  ? `Tu so, als kennst du das Wort.${k > 1 ? ` Außer dir ${k === 2 ? 'lügt noch jemand' : `lügen noch ${k - 1}`}.` : ' Alle anderen wissen Bescheid.'}`
  : `Verrate es nicht. ${k === 1 ? 'Eine Person kennt' : `${k} Leute kennen`} es nicht.`}</p><p class="small">Loslassen klappt die Akte zu.</p>`;
// Die geschlossene Akte einer Person. Der Zettel ist nur zu sehen, solange der Finger auf dem Knopf liegt.
const folder = (name, act, facts) => (vorladen(), `<div class="akte">${FOLDER}<span class="polaroid">${mug(name)}<b>${esc(name)}</b></span>${CLIP}<p class="tippen">${facts}</p>
  <button class="finger" data-hold="${act}" aria-label="Akte öffnen, gedrückt halten">${FINGER}</button></div><p class="halten"><b id="halt">Gedrückt halten zum Öffnen</b><span class="dim">Alle anderen schauen weg.</span></p>`);
// Bilder für das Öffnen schon holen, solange die Akte zu ist. Immer beide, damit das Laden nichts verrät.
let geladen;
const vorladen = () => { geladen ||= ['vorhang', 'zettel', 'maske', 'lupe'].map(n => { const i = new Image(); i.src = `luegner-${n}.webp`; return i; }); };
let liftAt = 0, dropAt = 0;
function lift(b) {
  cover(); const mine = b.dataset.hold === 'game', e = document.createElement('div');
  if (mine ? game?.phase !== 'reveal' : !lg || !lgMe()) return;
  e.className = 'offen'; e.setAttribute('role', 'status');
  e.innerHTML = mine ? secret(game.liars.includes(game.i), game.word, game.hint, game.liars.length) : secret(lg.liar, lg.word, lg.hint, lg.k);
  sheet.append(e); liftAt = Date.now();
}
function cover() {
  const e = $('.offen', sheet); if (!e) return;
  e.remove(); dropAt = Date.now();
  const next = $('[data-seen]', sheet), t = $('#halt'), ok = dropAt - liftAt > 350;      // nur kurz getippt: noch nichts gelesen
  if (t) t.textContent = ok ? 'Noch mal ansehen? Wieder halten' : 'Etwas länger gedrückt halten';
  if (!ok || !next) return;
  next.disabled = false; next.textContent = next.dataset.seen;
  if (sheet.className === 'game') { game.seen = true; keep(); } else lgSeen = true;
}
document.addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-hold]'); if (b && e.isPrimary && !e.button) lift(b); });
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, cover);
document.addEventListener('touchstart', e => { if (e.target.closest?.('[data-hold]') && e.cancelable) e.preventDefault(); }, { passive: false });      // sonst öffnet iOS beim Halten die Textlupe
document.addEventListener('contextmenu', e => { if (e.target.closest?.('[data-hold]')) e.preventDefault(); });
// Tastatur und Vorlesefunktion können nicht halten: einmal auslösen öffnet, noch einmal schließt
document.addEventListener('click', e => { const b = e.target.closest('[data-hold]'); if (b && !e.detail && Date.now() - dropAt > 300) $('.offen', sheet) ? cover() : lift(b); });
addEventListener('blur', cover);
// Roter Faden zwischen den Fotos an der Pinnwand
function threads() {
  const box = $('.pinnwand', sheet); if (!box) return;
  const at = [...box.querySelectorAll('button')].map(b => [b.offsetLeft + b.offsetWidth / 2, b.offsetTop + 5]);
  const d = at.map(([x, y], i) => i ? `Q${(x + at[i - 1][0]) / 2} ${Math.max(y, at[i - 1][1]) + 14 - Math.abs(y - at[i - 1][1]) / 2} ${x} ${y}` : `M${x} ${y}`).join('');
  box.insertAdjacentHTML('beforeend', `<svg class="faden" aria-hidden="true"><path d="${d}"/><path d="${d}"/><path d="${d}"/>${at.map(([x, y]) => `<image href="luegner-nadel.webp" x="${x - 14}" y="${y - 15}" width="28" height="28"/>`).join('')}</svg>`);
}
addEventListener('resize', () => { const f = $('.faden', sheet); if (f) { f.remove(); threads(); } });
const suspects = (list, act, picked) => `<div class="who-list pinnwand ${list.length > 8 ? 'viele' : ''}">${list.map(([id, name]) => { const on = picked.includes(id); return `<button data-do="${act}" data-v="pick" data-n="${esc(id)}" aria-pressed="${on}"><span class="polaroid">${mug(name)}<b>${esc(name)}</b></span>${on ? `${RINGS.replace('kringel', picked.at(-1) === id ? 'kringel neu' : 'kringel')}<i>verdächtig!</i>` : ''}</button>`; }).join('')}</div>`;
const accuse = (left, name) => left ? `Noch ${left} auswählen` : name ? `${esc(name)} anklagen` : 'Anklage erheben';

function setupView() {
  const all = [...S.players.map(echt), ...setup.guests], n = setup.picked.length, max = maxLiars(n), min = setup.horse ? 2 : 3;
  setup.liars = Math.min(Math.max(1, setup.liars), max);
  return `<h2>Wer spielt mit?</h2><p class="dim">${setup.cards ? 'Tippt alle an, die mitspielen. Eine Person behält das Handy und liest vor.' : setup.rad ? 'Tippt alle an, die aufs Rad kommen.' : setup.dice ? 'Tippt euch in der Reihenfolge an, in der ihr sitzt. So würfelt ihr nachher reihum.' : setup.horse ? 'Tippt alle an, die mitspielen. In dieser Reihenfolge setzt ihr gleich.' : 'Tippt euch in der Reihenfolge an, in der ihr sitzt. So geht nachher das Handy herum.'}</p>
    <div class="who-list">${all.map((name, i) => { const at = setup.picked.indexOf(name); return `<button data-do="game" data-v="toggle" data-n="${i}" aria-pressed="${at >= 0}">${mugs(name, at >= 0 && (setup.cards || setup.rad ? '✓' : at + 1))}</button>`; }).join('')}</div>
    <form id="g-form" autocomplete="off"><input type="text" id="g-name" maxlength="16" placeholder="Jemand ohne die App" aria-label="Name von jemandem ohne die App" enterkeyhint="done"><button aria-label="Hinzufügen">+</button></form>
    ${setup.keep || setup.horse ? '' : setup.cards ? cdLengths('solo') : `<div class="list"><div class="row"><span>Wie viele Lügner?</span><span class="step"><button data-do="game" data-v="liars" data-n="-1" aria-label="Weniger Lügner" ${setup.liars <= 1 ? 'disabled' : ''}>−</button><b>${setup.liars}</b><button data-do="game" data-v="liars" data-n="1" aria-label="Mehr Lügner" ${setup.liars >= max ? 'disabled' : ''}>+</button></span></div></div>
    <p class="small dim">${liarsText(max + 1)} gehen ab ${2 * max + 3} Leuten.</p>`}
    <button class="go" data-do="game" data-v="start" ${n < min ? 'disabled' : ''}>${n < min ? `Noch ${min - n} ${min - n === 1 ? 'Person' : 'Leute'} auswählen` : setup.keep ? `Mit ${n} Leuten weiterspielen` : `Mit ${n} Leuten starten`}</button>`;
}
const VIEW = {
  reveal() {
    const n = game.names.length, name = game.names[game.i], after = game.names[game.i + 1], next = after ? `Gemerkt, weiter an ${esc(after)}` : 'Gemerkt, los geht’s';
    return `<p class="dim">Akte ${game.i + 1} von ${n}</p><h2 class="center">Gib die Akte an ${esc(name)}</h2>${folder(name, 'game', `Verdächtige: ${n}<br>Lügner: ${game.liars.length}`)}
      <button class="go" data-do="game" data-v="hide" data-seen="${next}" ${game.seen ? '' : 'disabled'}>${game.seen ? next : 'Erst die Akte öffnen'}</button>`;
  },
  talk() {
    const n = game.names.length, last = game.round === ROUNDS;
    return `<p class="dim">Verhör, Runde ${game.round} von ${ROUNDS}</p><h2>Jeder sagt ein Wort</h2><p class="dim">Es muss zum Thema passen. Zu genau hilft den Lügnern, zu ungenau macht verdächtig.</p>
      <ol class="turns">${game.names.map((_, k) => `<li>${mugs(game.names[(game.first + k) % n])}</li>`).join('')}</ol>
      <button class="go" data-do="game" data-v="round">${last ? 'Zur Abstimmung' : 'Alle waren dran, nächste Runde'}</button>`;
  },
  vote() {
    const k = game.liars.length, left = k - game.pick.length, name = game.names[game.i];
    return `<div class="voter">${mug(name)}<div><h2>${esc(name)}, wer lügt?</h2><p>Stimme ${game.i + 1} von ${game.names.length}. ${k === 1 ? 'Tippe ein Foto an.' : `Tippe ${k} Fotos an.`}</p></div></div>
      ${suspects(game.names.map((n, i) => [i, n]).filter(([i]) => i !== game.i), 'game', game.pick)}<p class="geheimnis">Die anderen schauen weg. Aufgelöst wird erst, wenn alle abgestimmt haben.</p>
      <button class="go rot" data-do="game" data-v="cast" ${left ? 'disabled' : ''}>${accuse(left, k === 1 && game.names[game.pick[0]])}</button>`;
  },
  tally: () => `<div class="mid">${MASKE}<h2 class="huge">Alle haben abgestimmt</h2><p class="dim">Legt das Handy in die Mitte.</p></div><button class="go" data-do="game" data-v="solve">Auflösen</button>`,
  end: () => `${endView(gameList(), game.liars.length, game.word, game.hint)}
      <button class="go" data-do="game" data-v="again">Noch mal mit denselben Leuten</button><button class="alt" data-do="game" data-v="setup">Leute oder Lügner ändern</button>`,
};
function showGame(top = true) {
  const y = sheet.scrollTop;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${setup ? setupView() : VIEW[game.phase]()}`, 'game', setup ? setup.cards ? 'deckel' : setup.rad ? 'rad' : setup.dice ? 'filz' : setup.horse ? 'rennbahn' : 'akte' : { talk: 'verhoer', vote: 'pinnwand', end: 'wand' }[game.phase] || 'akte');
  if (!top) sheet.scrollTop = y;
  threads();
}
function play(what, b, extras) {
  if (Date.now() < locked) return;                 // ein Doppeltipp darf nicht das Wort der nächsten Person zeigen
  const n = +b?.dataset.n;
  if (what === 'toggle' || what === 'guest' || what === 'liars') {
    const all = [...S.players.map(echt), ...setup.guests];
    if (what === 'liars') setup.liars += n;
    else if (what === 'toggle') { const name = all[n]; setup.picked = setup.picked.includes(name) ? setup.picked.filter(x => x !== name) : [...setup.picked, name]; }
    else {
      const v = $('#g-name').value.trim(); if (!v) return;
      const name = all.find(x => x.toLowerCase() === v.toLowerCase()) || v;
      if (!all.includes(name)) setup.guests.push(name);
      if (!setup.picked.includes(name)) setup.picked.push(name);
    }
    memo(`deckel-leute-${S.code}`, setup); return showGame(false);
  }
  if (what === 'pick') {
    const k = game.liars.length;
    game.pick = game.pick.includes(n) ? game.pick.filter(x => x !== n) : k === 1 ? [n] : game.pick.length < k ? [...game.pick, n] : game.pick;
    return showGame(false);
  }
  if (what === 'setup') {
    const old = memo(`deckel-leute-${S.code}`), names = S.players.map(echt), guests = (old?.guests || []).filter(x => !names.includes(x));
    setup = { guests, picked: old ? old.picked.filter(x => names.includes(x) || guests.includes(x)) : extras?.rad ? [...new Set([S.me, ...S.feed.filter(d => Date.now() - Date.parse(d.at) < 6 * 36e5).map(d => d.player)])].map(echtOf) : [echtOf(S.me)], liars: old?.liars || 1, ...extras };
    if (setup.keep) { setup.guests = [...new Set([...guests, ...solo.names.filter(x => !names.includes(x))])]; setup.picked = [...solo.names]; }
  } else setup = what === 'start' ? setup : null;
  if (what === 'start') { const { picked, liars } = setup; if (picked.length < (setup.horse ? 2 : 3)) return; if (setup.horse) { locked = Date.now() + 500; return (setup.rad ? n => { setup = null; RAD.start(n); } : setup.dice ? dsStart : rdStart)([...picked]); } if (setup.cards) { locked = Date.now() + 500; return soloStart([...picked]); } setup = null; deal([...picked], liars); }
  if (what === 'again') deal(game.names, game.liars.length);
  if (what === 'hide') { if (!game.seen) return; game.seen = false; if (++game.i === game.names.length) game.phase = 'talk'; }
  if (what === 'round') { if (game.round < ROUNDS) game.round++; else { game.phase = 'vote'; game.i = 0; game.pick = []; } }
  if (what === 'cast') { if (game.pick.length !== game.liars.length) return; game.votes.push(game.pick); game.pick = []; if (++game.i === game.names.length) game.phase = 'tally'; }
  if (what === 'solve') {
    if (game.phase === 'end') return;
    game.phase = 'end'; TON.play('stempel');
    const list = gameList(), k = game.liars.length, all = allCaught(list, k);
    report('luegner', list.map((x, i) => { const free = x.liar && !isCaught(x, list, k); return { name: x.name, win: x.liar ? free : all, mark: free ? 'luege' : !x.liar && game.votes[i].some(v => game.liars.includes(v)) ? 'spuer' : null }; }));
  }
  locked = Date.now() + 500; keep(); showGame();
  if (what === 'solve' && allCaught(gameList(), game.liars.length) && !calm()) confetti(sheet);
}
document.addEventListener('visibilitychange', () => document.hidden && cover());
sheet.addEventListener('close', () => { if (sheet.className !== 'game') return; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele: Busfahrer ----------
// Jeder am eigenen Handy. Der Server mischt, prüft und merkt sich alles, die Handys fragen nur nach dem Stand.
const SUIT = [
  ['Kreuz', '<circle cx="12" cy="7" r="4.800"/><circle cx="6.500" cy="14" r="4.800"/><circle cx="17.500" cy="14" r="4.800"/><path d="M12 10l3 12H9z"/>'],
  ['Pik', '<path d="M12 2c2 4 9 7 9 12a4.600 4.600 0 0 1-7.800 3.300L15 22H9l1.800-4.700A4.600 4.600 0 0 1 3 14c0-5 7-8 9-12z"/>'],
  ['Herz', '<path d="M12 21C5 15.500 2.500 12 2.500 8.300A5 5 0 0 1 12 6.200a5 5 0 0 1 9.500 2.100C21.500 12 19 15.500 12 21z"/>'],
  ['Karo', '<path d="M12 2l7.500 10L12 22 4.500 12z"/>']];
const VALUE = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'], VALUES = ['7', '8', '9', '10', 'Bube', 'Dame', 'König', 'Ass'];
const suitOf = c => Math.floor(c / 8) % 4, suit = s => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${SUIT[s][1]}</svg>`;
const card = (c, cls = '') => c == null ? `<span class="card back ${cls}" role="img" aria-label="verdeckte Karte"></span>` : `<span class="card ${suitOf(c) > 1 ? 'red' : ''} ${cls}" role="img" aria-label="${SUIT[suitOf(c)][0]} ${VALUES[c % 8]}"><b>${VALUE[c % 8]}</b>${suit(suitOf(c))}</span>`;
const sips = n => n === 1 ? '1 Schluck' : `${n} Schlucke`;
const PATIENCE = 20;                      // so lange wartet das Spiel auf jemanden, siehe update-bus.sql
// Admin eines Spiels ist, wer als Erstes in der Lobby war (steigt er aus, der Nächste). Nur er startet, geht weiter und überspringt Leute.
// Meldet sich der Admin 3 Minuten nicht, dürfen die anderen aushelfen, damit niemand festsitzt.
const AWAY = 180, late = (age, wait) => age > Math.max(AWAY, wait) ? 2 : age > wait ? 1 : 0;
const chief = on => on ? '<small class="chef">Admin</small>' : '';
const chiefNote = on => on ? '<p class="small dim center">Du bist Admin: Du startest, machst weiter und kannst das Spiel jederzeit beenden.</p>' : '';
// Schlucke je Karte der Pyramide, von unten nach oben. Jede zweite Karte einer Reihe liegt quer und zählt doppelt, siehe bus_row in update-bus.sql
const PYR = [[1, 2, 1, 2, 1], [2, 4, 2, 4], [3, 6, 3], [4, 8], [5]], pyrSips = n => PYR.flat()[n - 1];
let bus = null, busFor = '', busAt = 0, busOff = 0, busBusy = false, busOpen = false, busIdle = 0, busDrawn = '', busStepAt = 0;
const busAge = () => bus.age + (Date.now() - busAt) / 1000;
const busSlow = () => late(busAge(), PATIENCE), busLead = () => bus.host === S.me || busSlow() > 1;
const busMe = () => bus.players.find(p => p.id === S.me && !p.gone);
const busOn = () => bus && busFor === token() && !['aus', 'ende'].includes(bus.phase) && bus.players.some(p => !p.gone) && busAge() < 1800;
function busTake(d) {
  if (!d || (busFor === token() && bus && d.v < bus.v)) return;       // eine ältere Antwort kam später an
  const was = busOn(), old = bus && busFor === token() ? bus : null, at = old ? old.v : -1;
  bus = d; busFor = token(); busAt = Date.now();
  if (at === d.v) return;
  if (busOpen && old && old.step !== d.step) TON.play(d.crash ? 'quietschen' : d.phase === 'ende' && old.phase === 'bus' && d.line.length === 4 ? 'hupe' : d.phase === 'bus' && d.line.length ? 'gong' : '');
  if (busOpen) { busShow(); const n = l => l.log.filter(x => x.to === S.me && x.k === d.step).length; if (old && n(d) > (old.step === d.step ? n(old) : 0)) navigator.vibrate?.(120); }
  else if (S && !adding && (tab === 'spiele' || was !== busOn())) render();
}
// Neuer Stand mitten im Tippen: erst nach dem Loslassen zeichnen, sonst geht der Tipp verloren
let pressed = false, busLate = false;
const busShow = () => { if (pressed) busLate = true; else showBus(); };
document.addEventListener('pointerdown', () => { pressed = true; });
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, () => setTimeout(() => { pressed = false; if (busLate && busOpen) showBus(); busLate = false; }, 60));
async function busPoll() {
  const t = token(); if (!t || !S || document.hidden || busBusy || Date.now() < busOff) return;
  busBusy = true;
  try { const d = await api('bus', { p_token: t, p_v: bus && busFor === t ? bus.v : -1 }); if (t === token() && S) busTake(d); busLost(false); }
  catch (e) { if (e.message === 'fehlt') busOff = Date.now() + 60000; busLost(e.message === 'netz'); }
  finally { busBusy = false; }
  if (busOpen && bus && busIdle !== busSlow()) busShow();
}
const busLost = v => { const e = $('#bus-net'); if (e) e.hidden = !v; };
setInterval(() => busOpen && busPoll(), 1500); setInterval(() => busOpen || !einzeln || busPoll(), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (busOpen || einzeln)) busPoll(); });
async function busDo(what, arg) {
  sheet.querySelectorAll('.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
  const t = token(), v = bus?.v;
  try { const d = await api('bus_do', { p_token: t, p_do: what, p_arg: arg ?? null, p_step: bus?.step ?? null }); if (t === token() && S) busTake(d); }
  catch (e) { const m = say(e); if (busOpen) { showBus(); $('#bus-err').textContent = m; } else toast(m); return false; }
  if (busOpen && bus.v === v) showBus();
  return true;
}
function busCard() {
  const on = busOn(), mine = on && busMe(), n = on ? bus.players.filter(p => !p.gone).length : 0, lobby = on && bus.phase === 'lobby';
  return poster('p-bus', 'bus', 'Bus&shy;fahrer', '3 bis 12 Leute, jeder am eigenen Handy', on && doing(nameOf(bus.host), n, lobby),
    `<button class="go" data-do="bus" data-v="${on && (mine || !lobby) ? 'show' : on ? 'join' : 'open'}">${!on ? 'Spielen' : mine ? 'Weiterspielen' : lobby ? 'Mitspielen' : 'Zuschauen'}</button>`);
}
// Wer trinkt gerade? Nach dem Weiter bleibt der letzte Stand noch eine Runde stehen.
function busDrinks() {
  const mine = bus.log.filter(x => x.to === S.me), now = mine.filter(x => x.k === bus.step), old = mine.filter(x => x.k === bus.step - 1), list = now.length ? now : old;
  if (!list.length || !busMe() || !now.length && busMe().owes) return '';
  const why = {}; for (const x of list) { const k = x.from ? `von ${nameOf(x.from)}` : 'Unfall'; why[k] = (why[k] || 0) + x.s; }
  return `<div class="drink ${now.length ? '' : 'old'}" role="status"><b>${now.length ? 'Trink' : 'Eben für dich:'} ${sips(list.reduce((a, x) => a + x.s, 0))}</b><span>${Object.entries(why).map(([k, n]) => `${n} ${esc(k)}`).join(', ')}</span></div>`;
}
// Verteilen: Jeder Tipp auf eine Person gibt ihr einen Schluck, abgeschickt wird erst, wenn alle weg sind
let busSplit = { step: -1, n: {} };
const busShare = () => { if (busSplit.step !== bus.step) busSplit = { step: bus.step, n: {} }; for (const id in busSplit.n) if (!bus.players.some(p => p.id === id && !p.gone)) delete busSplit.n[id]; return busSplit.n; };
const busLeft = () => busMe().owes - Object.values(busShare()).reduce((a, x) => a + x, 0);
const busGive = () => { const n = busShare(), left = busLeft(), any = left < busMe().owes;
  return `<h3>${left ? `Wem gibst du ${!any ? sips(left) : left === 1 ? 'den letzten Schluck' : `die letzten ${left} Schlucke`}?` : 'Alles verteilt'}</h3><div class="who-list">${bus.players.filter(p => !p.gone && p.id !== S.me).map(p => `<button data-do="bus" data-v="add" data-n="${esc(p.id)}" aria-label="${esc(nameOf(p.id))}, ${sips(n[p.id] || 0)}">${disc(who1(p.id))}<span>${esc(nameOf(p.id))}</span>${n[p.id] ? `<em>${n[p.id]}</em>` : ''}</button>`).join('')}</div>
    <div class="teilen"><button class="alt" data-do="bus" data-v="undo" ${any ? '' : 'disabled'}>Zurück</button><button class="go" data-do="bus" data-v="give" ${left ? 'disabled' : ''}>Verteilen</button></div>`; };
// Die Fahrt hat vier Haltestellen, n davon sind geschafft
const STOPS = ['Farbe', 'Höher, tiefer', 'Innen, außen', 'Symbol'];
const route = n => `<ol class="route s${n}">${STOPS.map((t, i) => `<li class="${i < n ? 'da' : i === n ? 'hier' : ''}" ${i === n ? 'aria-current="step"' : ''}><i>H</i>${t}</li>`).join('')}</ol>`;
const HAVE = ['die 7', 'die 8', 'die 9', 'die 10', 'den Buben', 'die Dame', 'den König', 'das Ass'];
const riders = () => bus.players.filter(p => !p.gone && p.id !== bus.driver).map(p => disc(who1(p.id)));
const who1 = id => S.players.find(p => p.id === id) || { id, name: 'Jemand' };
const names = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} und ${a.at(-1)}`;
// Weiter geht es, wenn niemand mehr verteilt. Kurz nach dem Aufdecken ist der Knopf gesperrt, damit alle Zeit zum Legen haben.
// Wer eine passende Karte behält, wird nicht verraten: Darauf wartet das Spiel nie.
const THINK = 5000;
let busThink;
function busNext(text) {
  const open = bus.players.filter(p => !p.gone && p.owes > 0), idle = busSlow(), lead = busLead();
  if (!busMe()) return '';
  if (open.length) { const n = names((open.length > 3 ? open.slice(0, 2) : open).map(p => p.id === S.me ? 'du' : esc(nameOf(p.id))).concat(open.length > 3 ? [`${open.length - 2} andere`] : []));
    return `<p class="dim center">${open.length === 1 && open[0].id === S.me ? 'Die anderen warten auf dich' : `${n} ${open.length > 1 ? 'verteilen' : 'verteilt'} noch`}</p>${idle && lead && !open.some(p => p.id === S.me) ? `<button class="alt" data-do="bus" data-v="next">Ohne Warten weiter</button>` : ''}`; }
  const wait = THINK - (Date.now() - busStepAt); clearTimeout(busThink);
  if (lead && wait > 0) busThink = setTimeout(() => busOpen && bus?.phase === 'pyramide' && busShow(), wait + 30);
  return lead ? `<button class="go" data-do="bus" data-v="next" ${wait > 0 ? 'disabled' : ''}>${text}</button>` : `<p class="dim center">${esc(nameOf(bus.host))} macht gleich weiter.</p>`;
}
const busRules = `<details><summary>So geht’s</summary><ol>
  <li><b>Pyramide:</b> Jeder bekommt 4 zufällige Karten, dann werden 15 Karten aufgedeckt. Wer denselben Wert hat, darf ihn legen und Schlucke verteilen, auch auf mehrere Leute. Hochkant zählt je Reihe 1, 2, 3, 4 und ganz oben 5. Quer zählt doppelt: 2, 4, 6 und 8. Du kannst die Karte auch behalten und hoffen, dass der Wert weiter oben noch mal kommt.</li>
  <li><b>Busfahren:</b> Wer die meisten Karten übrig hat, fährt. Erst Rot oder Schwarz, dann höher oder tiefer, dann innerhalb oder außerhalb, zum Schluss das Symbol. Bei jedem Fehler 1 Schluck trinken und von vorne. Kommt der gleiche Wert, zählt jede Antwort als richtig.</li></ol>
  <p>Gespielt wird mit 7 bis Ass. Ab 5 Leuten kommen zwei Kartenspiele zusammen. Es geht auch ohne Alkohol.</p></details>`;
// Die vier Fragen: Überschrift und Knöpfe. h sind die offenen Karten.
function busAsk(r, h) {
  const v = i => VALUES[h[i] % 8], lo = r === 3 && h[0] % 8 > h[1] % 8 ? 1 : 0, B = (a, t, cls = '') => `<button class="${cls}" data-do="bus" data-v="drive" data-n="${a}">${t}</button>`;
  return r === 1 ? ['Rot oder Schwarz?', B('rot', 'Rot', 'red') + B('schwarz', 'Schwarz', 'black')]
    : r === 2 ? ['Höher oder tiefer?', B('hoch', `${ARROWS.hoch}Höher als ${v(0)}`) + B('tief', `${ARROWS.tief}Tiefer als ${v(0)}`)]
    : r === 3 ? ['Innerhalb oder außerhalb?', B('innen', ARROWS.innen + (v(0) === v(1) ? 'Innerhalb' : `Zwischen ${v(lo)} und ${v(1 - lo)}`)) + B('aussen', `${ARROWS.aussen}Außerhalb`)]
    : ['Welches Symbol?', SUIT.map((s, i) => B(i, suit(i) + s[0], i > 1 ? 'red' : 'black')).join('')];
}
const BUSVIEW = {
  lobby() {
    const ps = bus.players, me = busMe(), lead = busLead(), n = ps.length;
    return `<h2>Busfahrer</h2><p class="dim">Alle öffnen die App, gehen auf „Spiele“ und tippen bei Busfahrer auf „Mitspielen“.</p>
      <div class="who-list bank"><p class="led">Bitte einsteigen</p>${ps.map(p => `<div>${disc(who1(p.id))}<span>${esc(nameOf(p.id))}${chief(p.id === bus.host)}</span></div>`).join('')}</div>${busRules}
      ${!me ? n < 12 ? '<button class="go" data-do="bus" data-v="join">Mitspielen</button>' : '<p class="dim center">Alle 12 Plätze sind belegt.</p>'
        : n < 3 ? `<button class="go" disabled>Noch ${3 - n} ${n === 2 ? 'Person fehlt' : 'Leute fehlen'}</button>`
        : lead ? `<button class="go" data-do="bus" data-v="start">Mit ${n} Leuten starten</button>` : `<p class="dim center">${esc(nameOf(bus.host))} ist Admin und startet das Spiel.</p>`}${chiefNote(me && bus.host === S.me)}`;
  },
  pyramide() {
    const me = busMe(), c = bus.pyr[bus.shown - 1], worth = pyrSips(bus.shown), hit = x => x % 8 === c % 8, gave = bus.log.filter(x => x.k === bus.step && x.from);
    let i = 0;
    const rows = PYR.map(r => r.map((s, j) => { const x = bus.pyr[i], now = ++i === bus.shown; return `<span class="platz ${j % 2 ? 'quer' : ''}">${card(x, now ? 'now new' : '')}${x == null ? `<i aria-label="${sips(s)}">${s}</i>` : ''}</span>`; }).join('')).reverse();
    const fit = me ? bus.hand.filter(hit) : [], mine = fit[0];
    return `<p class="led">Karte ${bus.shown} von 15</p><div class="pyr">${rows.map(r => `<div>${r}</div>`).join('')}</div>
      <h2 class="schild">${card(mine ?? c, 'new')}<span>${mine != null ? `Du hast ${HAVE[c % 8]}!` : c % 8 < 4 ? `Die ${VALUES[c % 8]}` : VALUES[c % 8]}<small>${mine != null ? 'Legen oder behalten?' : `${sips(worth)} je passende Karte`}</small></span></h2>
      ${busDrinks()}${me?.owes ? busGive() : ''}
      ${fit.length ? `<button class="${me.owes ? 'alt' : 'go'} legen" data-do="bus" data-v="lay">${me.owes ? 'Noch eine' : 'Karte'} legen: ${sips(worth)}</button>` : ''}
      ${me ? bus.hand.length ? `<div class="meine"><h3>Deine Karten</h3><div class="hand">${bus.hand.map(x => card(x, hit(x) ? 'hit' : '')).join('')}</div></div>` : '<p class="dim center">Du hast alle Karten abgelegt!</p>' : '<p class="dim center">Du schaust zu.</p>'}
      <div class="weiter">${busNext(bus.shown < 15 ? 'Nächste Karte aufdecken' : 'Wer fährt Bus?')}</div>
      ${gave.length ? `<div class="list">${gave.map(x => `<div class="row"><span>${esc(nameOf(x.from))} gibt ${esc(nameOf(x.to))}</span><b>${sips(x.s)}</b></div>`).join('')}</div>` : ''}
      <h3>Karten übrig</h3><div class="list">${bus.players.filter(p => !p.gone).sort((a, b) => b.cards - a.cards).map(p => `<div class="row"><span>${esc(nameOf(p.id))}</span><b class="num">${p.cards}</b></div>`).join('')}</div>`;
  },
  bus() {
    const mine = bus.driver === S.me, name = esc(nameOf(bus.driver)), can = busMe() && (mine || busSlow() && busLead()), n = bus.line.length, c = bus.line[n - 1], q = bus.crash ? [] : busAsk(n + 1, bus.line), left = bus.players.find(p => p.id === bus.driver);
    const face = disc(who1(bus.driver)), quit = mine && bus.fails > 4 ? '<button class="alt" data-do="bus" data-v="leave">Genug gefahren, aufhören</button>' : '';
    if (bus.crash) return `<h2>Falsch<br>abgebogen!</h2><div class="unfall"><div class="hand">${bus.line.map((x, i) => card(x, i === n - 1 ? 'no new' : '')).join('')}</div><span class="warn"><b>1</b>Schluck</span></div>${busSide(face, riders())}
      <div class="drink" role="status"><b>${mine ? 'Trink' : `${name} trinkt`} ${sips(1)}</b><span>Falsch bei Karte ${n}, zurück an den Anfang</span></div>${route(0)}
      ${can ? `<button class="go" data-do="bus" data-v="next">${mine ? 'Getrunken, neue Fahrt' : `Neue Fahrt für ${name}`}</button>` : ''}${quit}`;
    const start = !bus.fails && !n;
    return `<p class="led">Fahrt ${bus.fails + 1}</p>${start ? `<h2 class="center">${mine ? 'Du fährst Bus!' : `${name} fährt Bus`}</h2><p class="dim center">${left?.cards ? `${left.cards} ${left.cards === 1 ? 'Karte' : 'Karten'} übrig, mehr hatte niemand.` : 'Niemand hatte Karten übrig, das Los hat entschieden.'}</p>${busFront(face, riders())}` : ROAD}
      ${route(n)}<div class="tafel">${n ? `<div class="hand">${bus.line.map((x, i) => card(x, i === n - 1 ? 'new' : '')).join('')}</div>` : ''}<h3>${q[0]}</h3></div>
      ${can ? `${mine ? '' : `<p class="dim center">${name} reagiert nicht. Du kannst aushelfen.</p>`}<div class="guess f${n + 1}">${q[1]}</div>` : `<p class="dim center">${name} überlegt …</p>`}
      ${start ? '' : `<div class="cockpit">${WHEEL}<span class="tacho"><b>${left?.drunk ?? 0}</b>${left?.drunk === 1 ? 'Schluck' : 'Schlucke'}</span><span class="spiegel">${face}</span></div>`}${quit}`;
  },
  ende() {
    const d = bus.players.find(p => p.id === bus.driver), mine = bus.driver === S.me, name = esc(nameOf(bus.driver)), n = bus.fails + 1;
    return `<div class="center stack ziel-da">${busFront(disc(who1(bus.driver)), riders(), d?.gone ? 'Betriebshof' : 'Endstation')}<h2 class="huge">${d?.gone ? `${name} ist ausgestiegen` : 'Angekommen!'}</h2><p class="dim">${d?.gone ? `Nach ${bus.fails === 1 ? '1 Unfall' : `${bus.fails} Unfällen`} war Schluss.` : `${mine ? 'Du hast' : `${name} hat`} ${n === 1 ? 'es gleich bei der ersten Fahrt' : `${n} Fahrten`} ${n === 1 ? 'geschafft' : 'gebraucht'}.`}</p></div>
      ${d?.gone ? '' : `<div class="hand">${bus.line.map(c => card(c)).join('')}</div>`}
      <h3>Schlucke insgesamt</h3><div class="list">${[...bus.players].sort((a, b) => b.drunk - a.drunk).map(p => `<div class="row"><span>${esc(nameOf(p.id))}</span><b class="num">${p.drunk}</b></div>`).join('')}</div>
      <p class="small dim center">Die Schlucke zählen nicht für die Rangliste.</p><button class="go" data-do="bus" data-v="open">Neues Spiel</button>`;
  },
  aus: () => `<h2>Busfahrer</h2><div class="mid">${busFront(disc(who1(S.me)), [], 'Pause')}<p>Gerade läuft kein Spiel.</p></div><button class="go" data-do="bus" data-v="open">Neues Spiel</button>`,
};
function showBus() {
  const y = sheet.scrollTop, key = `${bus.phase}|${bus.step}`, live = busMe() && !['aus', 'ende'].includes(bus.phase), stop = !['aus', 'ende'].includes(bus.phase) && (S.admin || bus.host === S.me);
  const same = busDrawn === `${key}|${bus.v}`, top = !busDrawn.startsWith(`${key}|`); busOpen = true; if (top) busStepAt = Date.now(); busIdle = busSlow(); busDrawn = `${key}|${bus.v}`;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${BUSVIEW[bus.phase]()}<p class="err" id="bus-err" role="alert"></p><p class="err" id="bus-net" hidden>Keine Verbindung. Das Spiel läuft weiter, sobald du wieder Netz hast.</p>
    ${live || stop ? `<div class="exit">${live ? '<button class="link" data-do="bus" data-v="askleave">Aussteigen</button>' : ''}${stop ? '<button class="link" data-do="bus" data-v="askstop">Für alle beenden</button>' : ''}</div>` : ''}`, `game bus${same ? ' still' : ''}`, bus.phase !== 'bus' ? 'stadt' : bus.crash ? 'panne' : bus.fails || bus.line.length ? 'strasse' : 'stadt');
  busOpen = true; if (!top) sheet.scrollTop = y;
}
async function busPlay(what, b) {
  const arg = b?.dataset.n;
  if (what === 'show') { busDrawn = ''; return showBus(); }
  if (what === 'askleave' || what === 'askstop') {
    const all = what === 'askstop'; busOpen = false;
    ask(all ? 'Spiel für alle beenden?' : 'Aussteigen?', all ? 'Danach kann ein neues Spiel gestartet werden.' : 'Die anderen spielen ohne dich weiter.', all ? 'Beenden' : 'Aussteigen', async () => {
      busTake(await api('bus_do', { p_token: token(), p_do: all ? 'stop' : 'leave' })); });
    return;
  }
  if ((what === 'open' || what === 'join') && !busOpen) { b.disabled = true; if (await busDo(what)) { busDrawn = ''; showBus(); } else { busOff = 0; busPoll(); render(); } return; }
  if ((what === 'next' || what === 'drive') && Date.now() - busStepAt < 500) return;      // ein Doppeltipp darf nicht gleich zwei Karten aufdecken
  if (what === 'add' || what === 'undo') {
    if (!busMe()?.owes) return;
    const n = busShare(); if (what === 'undo') busSplit.n = {}; else if (busLeft() > 0) n[arg] = (n[arg] || 0) + 1;
    return showBus();
  }
  const was = bus.phase;
  if (what === 'give') { if (await busDo(what, JSON.stringify(busShare()))) { busSplit.n = {}; if (busMe()?.owes) showBus(); } return; }
  if (await busDo(what, arg) && was === 'bus' && bus.phase === 'ende' && busMe() && !calm()) confetti(sheet);
}
sheet.addEventListener('close', () => { if (!busOpen && !sheet.classList.contains('bus')) return; busOpen = false; busDrawn = ''; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele: Finde den Lügner, jeder am eigenen Handy ----------
// Der Server verteilt Wort und Rollen (update-luegner.sql). Jedes Handy bekommt nur, was die eigene Person wissen darf.
const PHONES = line('<rect x="3" y="7" width="9" height="15" rx="2.500"/><rect x="16" y="7" width="9" height="15" rx="2.500"/>'), PHONE = line('<rect x="8.500" y="4" width="11" height="20" rx="3"/>');
let lg = null, lgFor = '', lgAt = 0, lgOff = 0, lgBusy = false, lgIdle = 0, lgLate = false, lgDrawn = '', lgStepAt = 0, lgSeen = false, lgPick = [];
const lgAge = () => lg.age + (Date.now() - lgAt) / 1000, lgSlow = () => late(lgAge(), lg.wait);
const lgMe = () => lg.players.find(p => p.id === S.me && !p.gone), lgIn = () => lg.players.filter(p => !p.gone);
const lgOn = () => lg && lgFor === token() && !['aus', 'ende'].includes(lg.phase) && lgIn().length > 0 && lgAge() < 1800;
const lgOpen = () => sheet.open && sheet.classList.contains('lg');
function lgTake(d) {
  if (!d || (lgFor === token() && lg && d.v < lg.v)) return;          // eine ältere Antwort kam später an
  const was = lgOn(), old = lg && lgFor === token() ? lg : null;
  lg = d; lgFor = token(); lgAt = Date.now();
  if (old?.v === d.v) return;
  if (old?.step !== d.step || old?.phase !== d.phase) { lgSeen = false; lgPick = []; }
  if (lgOpen() && old && old.phase !== d.phase && d.phase === 'ende') TON.play('stempel');
  if (lgOpen()) { lgDraw(); if (old && old.phase !== d.phase && d.phase === 'ende' && !d.broken && allCaught(lgList(), d.k) && !calm()) confetti(sheet); }
  else if (S && !adding && (tab === 'spiele' || was !== lgOn())) render();
}
const lgDraw = () => { if (pressed) lgLate = true; else showLg(); };
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, () => setTimeout(() => { if (lgLate && lgOpen()) showLg(); lgLate = false; }, 70));
async function lgPoll() {
  const t = token(); if (!t || !S || document.hidden || lgBusy || Date.now() < lgOff) return;
  lgBusy = true;
  try { const d = await api('liar', { p_token: t, p_v: lg && lgFor === t ? lg.v : -1 }); if (t === token() && S) lgTake(d); lgLost(false); }
  catch (e) { if (e.message === 'fehlt') lgOff = Date.now() + 60000; lgLost(e.message === 'netz'); }
  finally { lgBusy = false; }
  if (lgOpen() && lgIdle !== lgSlow()) lgDraw();
}
const lgLost = v => { const e = $('#lg-net'); if (e) e.hidden = !v; };
setInterval(() => lgOpen() && lgPoll(), 1500); setInterval(() => lgOpen() || !einzeln || lgPoll(), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (lgOpen() || einzeln)) lgPoll(); });
async function lgDo(what, arg) {
  sheet.querySelectorAll('.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
  const t = token(), v = lg?.v;
  try { const d = await api('liar_do', { p_token: t, p_do: what, p_arg: arg ?? null, p_step: lg?.step ?? null }); if (t === token() && S) lgTake(d); }
  catch (e) { const m = say(e); if (lgOpen()) { showLg(); $('#lg-err').textContent = m; } else if ($('#lg-choose')) { choose(); $('#lg-choose').textContent = m; } else toast(m); return false; }
  if (lgOpen() && lg.v === v) showLg();
  return true;
}
function choose() {
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><div class="auftakt">${MASKE}<h2>Finde den Lügner</h2></div><p class="dim center">Alle kennen das geheime Wort, nur die Lügner nicht. Sie bekommen bloß einen Hinweis und müssen so tun, als wüssten sie Bescheid.</p>
    <button class="mode" data-do="game" data-v="setup">${PHONE}<b>An einem Handy</b><span>Das Handy geht reihum. Es können auch Leute ohne die App mitspielen.</span></button>
    <button class="mode" data-do="liar" data-v="open">${PHONES}<b>Jeder an seinem Handy</b><span>Jeder sieht sein Wort in der eigenen App und stimmt dort ab.</span></button>
    <p class="err" id="lg-choose" role="alert"></p>`, 'game choose', 'akte');
}
const lgList = () => lg.players.map(p => ({ name: nameOf(p.id), n: p.n, liar: p.liar, gone: p.gone }));
const lgPeople = () => `<div class="who-list">${lgIn().map(p => `<div>${mugs(nameOf(p.id), p.ready && '✓', p.id === lg.host)}</div>`).join('')}</div>`;
// Hängt jemand, dürfen die anderen nach einer Weile ohne ihn weiter
function lgWaiting() {
  const open = lgIn().filter(p => !p.ready), who = open.length > 3 ? [...open.slice(0, 2).map(p => esc(nameOf(p.id))), `${open.length - 2} andere`] : open.map(p => esc(nameOf(p.id)));
  return `<p class="dim center">Wartet auf ${names(who)}</p>${lgMe()?.ready && lgSlow() && lgLead() ? '<button class="alt" data-do="liar" data-v="next">Ohne Warten weiter</button>' : ''}`;
}
const lgLead = () => lgMe() && (lg.host === S.me || lgSlow() > 1);
const LGVIEW = {
  lobby() {
    const n = lg.players.length, me = lgMe(), max = maxLiars(n), k = Math.min(lg.k, max), lead = lgLead();
    return `<h2>Finde den Lügner</h2><p class="dim">Alle öffnen die App, gehen auf „Spiele“ und tippen bei „Finde den Lügner“ auf „Mitspielen“.</p>${lgPeople()}
      <div class="list"><div class="row"><span>Wie viele Lügner?</span>${lead ? `<span class="step"><button data-do="liar" data-v="want" data-n="${k - 1}" aria-label="Weniger Lügner" ${k <= 1 ? 'disabled' : ''}>−</button><b>${k}</b><button data-do="liar" data-v="want" data-n="${k + 1}" aria-label="Mehr Lügner" ${k >= max || k >= 9 ? 'disabled' : ''}>+</button></span>` : `<b>${k}</b>`}</div></div>
      ${lead ? `<p class="small dim">${liarsText(max + 1)} gehen ab ${2 * max + 3} Leuten.</p>` : ''}
      ${!me ? n < 20 ? '<button class="go" data-do="liar" data-v="join">Mitspielen</button>' : `<p class="dim center">${ERR.liar_voll}</p>`
        : n < 3 ? `<button class="go" disabled>Noch ${3 - n} ${n === 2 ? 'Person fehlt' : 'Leute fehlen'}</button>`
        : lead ? `<button class="go" data-do="liar" data-v="start">Mit ${n} Leuten starten</button>` : `<p class="dim center">${esc(nameOf(lg.host))} ist Admin und startet das Spiel.</p>`}${chiefNote(me && lg.host === S.me)}`;
  },
  wort() {
    const me = lgMe();
    if (!me || me.ready) return `<h2>${me ? 'Gemerkt!' : 'Finde den Lügner'}</h2>${me ? '<p class="dim">Gleich geht es los.</p>' : '<p class="dim">Du schaust zu. Das Wort erfährst du am Ende.</p>'}${lgPeople()}${lgWaiting()}`;
    const next = 'Gemerkt, ich bin bereit';
    return `<p class="dim">Nur für dich</p><h2 class="center">Deine Akte, ${esc(nameOf(S.me))}</h2>${folder(nameOf(S.me), 'liar', `Verdächtige: ${lgIn().length}<br>Lügner: ${lg.k}`)}
      <button class="go" data-do="liar" data-v="ready" data-seen="${next}" ${lgSeen ? '' : 'disabled'}>${lgSeen ? next : 'Erst die Akte öffnen'}</button>`;
  },
  runde() {
    const ps = lg.players, n = ps.length, order = ps.map((_, i) => ps[(lg.first + i) % n]).filter(p => !p.gone);
    return `<p class="dim">Verhör, Runde ${lg.round} von ${ROUNDS}</p><h2>Jeder sagt ein Wort</h2><p class="dim">Es muss zum Thema passen. Zu genau hilft den Lügnern, zu ungenau macht verdächtig.</p>
      ${lgMe() ? `<button class="alt" data-hold="liar">Akte noch mal ansehen (halten)</button>` : '<p class="dim">Du schaust zu. Das Wort erfährst du am Ende.</p>'}
      <ol class="turns">${order.map(p => `<li>${mugs(nameOf(p.id))}</li>`).join('')}</ol>
      ${lgLead() ? `<button class="go" data-do="liar" data-v="next">${lg.round === ROUNDS ? 'Zur Abstimmung' : 'Alle waren dran, nächste Runde'}</button>` : `<p class="dim center">${esc(nameOf(lg.host))} macht weiter, wenn alle dran waren.</p>`}`;
  },
  wahl() {
    const me = lgMe(), others = lgIn().filter(p => p.id !== S.me), k = Math.min(lg.k, others.length), left = k - lgPick.length;
    if (!me || me.ready) return `<h2>${me ? 'Stimme abgegeben' : 'Die Abstimmung läuft'}</h2>${lgPeople()}${lgWaiting()}`;
    return `<div class="voter">${mug(nameOf(S.me))}<div><h2>${esc(nameOf(S.me))}, wer lügt?</h2><p>${k === 1 ? 'Tippe ein Foto an.' : `Tippe ${k} Fotos an.`}</p></div></div>
      ${suspects(others.map(p => [p.id, nameOf(p.id)]), 'liar', lgPick)}<p class="geheimnis">Niemand sieht, wen du wählst.</p>
      <button class="go rot" data-do="liar" data-v="vote" ${left ? 'disabled' : ''}>${accuse(left, k === 1 && nameOf(lgPick[0]))}</button>`;
  },
  ende() {
    const lead = lgLead(), enough = lgIn().length > 2;
    return `${endView(lgList(), lg.k, lg.word, lg.hint, lg.broken)}
      ${enough && lead ? '<button class="go" data-do="liar" data-v="again">Noch mal mit denselben Leuten</button>' : enough && lgMe() ? `<p class="dim center">${esc(nameOf(lg.host))} kann gleich die nächste Partie starten.</p>` : ''}
      ${lead || !lgMe() || !enough ? `<button class="${enough && lead ? 'alt' : 'go'}" data-do="liar" data-v="open">${lead ? 'Leute oder Lügner ändern' : 'Neues Spiel'}</button>` : ''}`;
  },
  aus: () => `<h2>Finde den Lügner</h2><div class="mid">${MASKE}<p>Gerade läuft kein Spiel.</p></div><button class="go" data-do="liar" data-v="open">Neues Spiel</button>`,
};
function showLg() {
  const y = sheet.scrollTop, key = `${lg.phase}|${lg.step}`, top = !lgOpen() || lgDrawn !== key, live = lgMe() && !['aus', 'ende'].includes(lg.phase), stop = !['aus', 'ende'].includes(lg.phase) && (S.admin || lg.host === S.me);
  lgIdle = lgSlow(); lgDrawn = key;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${LGVIEW[lg.phase]()}<div class="foot"><p class="err" id="lg-err" role="alert"></p><p class="err" id="lg-net" hidden>Keine Verbindung. Das Spiel läuft weiter, sobald du wieder Netz hast.</p>
    ${live || stop ? `<div class="exit">${live ? '<button class="link" data-do="liar" data-v="askleave">Aussteigen</button>' : ''}${stop ? '<button class="link" data-do="liar" data-v="askstop">Für alle beenden</button>' : ''}</div>` : ''}</div>`, 'game lg', lg.phase === 'wahl' && lgMe() && !lgMe().ready ? 'pinnwand' : lg.phase === 'ende' ? 'wand' : lg.phase === 'runde' ? 'verhoer' : 'akte');
  threads();
  if (top) lgStepAt = Date.now(); else sheet.scrollTop = y;
}
async function lgPlay(what, b) {
  const arg = b?.dataset.n;
  if (what === 'choose') return choose();
  if (what === 'show') return showLg();
  if (what === 'askleave' || what === 'askstop') {
    const all = what === 'askstop';
    return ask(all ? 'Spiel für alle beenden?' : 'Aussteigen?', all ? 'Danach kann ein neues Spiel gestartet werden.' : 'Die anderen spielen ohne dich weiter.', all ? 'Beenden' : 'Aussteigen', async () => {
      lgTake(await api('liar_do', { p_token: token(), p_do: all ? 'stop' : 'leave' })); });
  }
  if (what === 'pick') { const k = Math.min(lg.k, lgIn().length - 1); lgPick = lgPick.includes(arg) ? lgPick.filter(x => x !== arg) : k === 1 ? [arg] : lgPick.length < k ? [...lgPick, arg] : lgPick; return showLg(); }
  if (['ready', 'next', 'vote', 'start', 'again'].includes(what) && Date.now() - lgStepAt < 500) return;      // Doppeltipp
  if (what === 'ready' && !lgSeen) return;
  if ((what === 'open' || what === 'join') && !lgOpen()) { b.disabled = true; if (await lgDo(what)) showLg(); else { lgOff = 0; lgPoll(); render(); } return; }
  await lgDo(what, what === 'vote' ? lgPick.join() : arg);
}
sheet.addEventListener('close', () => { if (!sheet.classList.contains('lg')) return; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele: Picolo ----------
// Abstimmungen, Fragen und Aufgaben aus karten.js, ab und zu eine Höchststrafe. Eine Person liest vor (ohne Server, Stand im Speicher) oder jeder sieht die Karte am eigenen Handy.
const PROSTBILD = pbild('held', 340, 330, 'mask'), LEERBILD = pbild('ende', 340, 290, 'mask');
// Alle Bilder schon beim Öffnen holen, damit später kein Deckel leer erscheint
let cdGeladen;
const cdVorladen = () => { cdGeladen ||= ['deckel-wahl', 'deckel-frage', 'deckel-aufgabe', 'deckel-frage-o', 'deckel-aufgabe-o', 'deckel-rot', 'deckel-blau', 'kappe', 'bier', 'schaum', 'theke', 'krug-leer', 'krug-voll', 'krug-schaum', 'ende'].map(n => { const i = new Image(); i.src = `picolo-${n}.webp`; return i; }); };
const LENGTHS = [[20, 'Kurz'], [35, 'Normal'], [50, 'Lang']], MIX = { wahl: 5, lager: 2, quiz: 4, frage: 4, aufgabe: 6 };
const HARD = 'Getränk leer machen oder 10 Schlucke nehmen';
let cdLen = memo('deckel-karten-laenge') || 35;
if (!LENGTHS.some(l => l[0] === cdLen)) cdLen = 35;
// Stapel mischen: je 10 Karten höchstens eine Höchststrafe, nie unter den ersten drei. Zuletzt gespielte Karten kommen erst wieder, wenn alle dran waren.
function cdDeck(n) {
  const used = memo('deckel-karten-alt') || {}, deck = [];
  const take = k => {
    const id = c => k === 'lager' ? c.slice(0, 3).join('|') : c[0];          // bei zwei Möglichkeiten steht dieselbe Frage auf mehreren Karten
    let free = KARTEN[k].filter(c => !used[k]?.includes(id(c)));
    if (!free.length) { used[k] = []; free = KARTEN[k]; }
    const c = free[Math.floor(Math.random() * free.length)]; used[k] = [...(used[k] || []), id(c)];
    if (k === 'lager') return { k, t: c[0], o: [c[1], c[2]], s: c[3] };
    if (k === 'quiz') return { k: 'frage', t: `{A}, ${c[0]}`, a: c[1], s: c[2] };
    const [t, p] = c[0].split(' | '), tp = p ? { t, p } : { t };          // p: die Strafe, erst nach der Antwort zu sehen
    if (k === 'max') return c[1] === 'wahl' ? { k: 'wahl', t, m: 1 } : { k: 'aufgabe', ...tp, m: 1, ...(c[1] && { z: c[1] }) };
    return { k, ...tp, s: c[1], ...(c[2] && { z: c[2] }), ...(k === 'wahl' && Math.random() < .5 && { v: 1 }) };       // v: Wer gewählt wird, darf verteilen statt trinken
  };
  let bag = [];
  const hard = new Set(); for (let i = 0; i + 10 <= n; i += 10) hard.add(i + 3 + Math.floor(Math.random() * 7));
  for (let i = 0; i < n; i++) {
    if (hard.has(i)) { deck.push(take('max')); continue; }
    if (!bag.length) bag = shuffle(Object.entries(MIX).flatMap(([k, x]) => Array(x).fill(k)));
    deck.push(take(bag.pop()));
  }
  memo('deckel-karten-alt', used);
  return deck;
}
const cdText = (c, a, b) => esc(c.t).replace(/\{([ABS])\}/g, (_, x) => x === 'S' ? `<b>${sips(+c.s || 1)}</b>` : `<b>${esc(x === 'A' ? a : b)}</b>`);
// Wartet diese Karte erst auf eine Antwort, bevor sie die Strafe zeigt?
const cdWaits = c => !!(c.p || c.a || c.k === 'wahl' || c.k === 'lager');
const cdStake = c => c.m ? 'die Höchststrafe' : sips(+c.s || 1);
// Jede neue Karte zischt. Bei der Höchststrafe läuft das Glas leer, bei einer Abstimmung erst, wenn feststeht, wen es trifft.
const cdSound = (c, shown) => TON.play(c.m && (shown || !cdWaits(c)) ? 'leeren' : shown ? '' : 'zischen');
let cdAnswer = false, cdClock = 0;        // Strafe (und Antwort) aufgedeckt, Ende der laufenden Zeit
const clockText = z => { const s = Math.ceil((cdClock - Date.now()) / 1000); return !cdClock ? `${z} Sekunden starten` : s > 0 ? `Noch ${s}` : 'Zeit ist um!'; };
beiOffen(() => { const e = $('#clock'); if (!e || !cdClock) return; const t = clockText(+e.dataset.v); if (e.textContent !== t) { e.textContent = t; if (Date.now() >= cdClock) navigator.vibrate?.([200, 100, 200]); } }, 200);
// Die Karte selbst, erst ohne Strafe. done: Es wurde geantwortet, jetzt kommt die Strafe. solo: an einem Handy, dann wird mit Fingern und Daumen abgestimmt
function cdFace(c, a, b, solo, done) {
  const cast = [['{A}', a], ['{B}', b]].filter(([k]) => String(c.t).includes(k)), vote = c.k === 'wahl', camp = c.k === 'lager', hard = c.m && (done || !cdWaits(c));
  const how = done ? '' : vote ? solo ? 'Zählt bis drei und zeigt alle auf jemanden.' : 'Stimmt unten ab.'
    : camp ? solo ? `Bei drei Daumen hoch für „${esc(c.o[0])}“, Daumen runter für „${esc(c.o[1])}“.` : 'Stimmt unten ab.' : '';
  const fine = !done ? '' : c.p ? cdText({ ...c, t: c.p }, a, b) : vote ? `Wer die meisten Stimmen hat, ${c.m ? `bekommt ${cdStake(c)}` : c.v ? `darf ${cdStake(c)} verteilen` : `trinkt ${cdStake(c)}`}.`
    : camp ? `Die kleinere Gruppe trinkt ${cdStake(c)}, bei Gleichstand trinken alle.` : c.a ? `Richtig? Dann verteil ${cdStake(c)}. Falsch? Dann trink selbst.` : '';
  const plain = vote || camp ? 'wahl' : c.k === 'frage' ? 'frage' : 'aufgabe', kind = hard ? 'max' : plain, label = hard ? 'Höchststrafe' : { wahl: 'Abstimmung', frage: 'Frage', aufgabe: 'Aufgabe' }[plain];
  const len = c.t.replace('{A}', a).replace('{B}', b).replace('{S}', '3 Schlucke').length, inside = (vote || camp) && !solo, round = len <= (cast.length ? 34 : 48) ? 'kurz' : len <= 78 ? 'mittel' : 'lang';
  // Unter dem Deckel liegt der Rest vom Stapel
  const under = hard ? '' : { wahl: ['frage', 'aufgabe'], frage: ['aufgabe', 'wahl'], aufgabe: ['wahl', 'frage'] }[kind].map(coaster).join('');
  return `<div class="stoss">${under}<div class="pcard ${kind} ${round} ${cast.length ? 'mit' : ''}">${hard ? '' : coaster(kind + (cast.length && round !== 'kurz' ? '-o' : ''))}<span class="ctag">${label}</span>
    ${cast.length ? `<div class="cast">${cast.map(x => `<span class="mug">${mug(x[1])}</span>`).join('')}${/\bsing/i.test(c.t) && round === 'kurz' ? MIC : ''}</div>` : ''}<p class="q">${cdText(c, a, b)}</p>
    ${camp && solo ? `<p class="versus"><b>${esc(c.o[0])}</b> oder <b>${esc(c.o[1])}</b></p>` : ''}${inside && how ? `<p class="innen">${how}</p>` : ''}</div></div>
    ${how && !inside ? `<p class="rule">${how}</p>` : ''}${c.a && done ? `<p class="answer">${esc(c.a)}</p>` : ''}${fine ? `<p class="rule strafe" role="status">${fine}</p>` : ''}${hard ? HARDCARD : ''}
    ${c.z && !done ? `<button class="alt uhr" id="clock" data-do="clock" data-v="${+c.z}">${clockText(+c.z)}</button>` : ''}`;
}
const cdReveal = c => c.a ? 'Antwort und Strafe zeigen' : 'Strafe zeigen';
const HARDCARD = '<div class="hart"><span>Getränk<br>leer</span><i>oder</i><span><b>10</b>Schlucke</span></div><p class="small center">Du hast die Wahl. Gilt nicht für Schnaps. Wer nichts trinkt oder fährt, nimmt was Alkoholfreies.</p>';
const cdCount = (i, n) => `<p class="dim zaehler">${strokes(i)}<span>Karte ${i} von ${n}</span></p>`;
const cdLengths = act => `<h3>Wie viele Karten?</h3><div class="seg three">${LENGTHS.map(([n, t]) => `<button data-do="${act}" data-v="len" data-n="${n}" aria-pressed="${cdLen === n}">${t}, ${n}</button>`).join('')}</div>`;
const cdOver = '<h2 class="huge">Der Stapel ist leer!</h2><p class="dim">Macht kurz Pause, bevor es weitergeht.</p>';

// An einem Handy: Eine Person behält es und liest vor
let solo = memo('deckel-karten');
const soloOn = () => solo && solo.pos < solo.deck.length;
const soloKeep = () => memo('deckel-karten', solo);
function soloDraw() {                      // dran ist, wer bisher am seltensten dran war
  const c = solo.deck[solo.pos]; if (!c) return;
  const least = (o, list) => { const m = Math.min(...list.map(n => o[n] || 0)); return list.filter(n => (o[n] || 0) === m); };
  const [a] = shuffle(least(solo.turns, c.m ? least(solo.hits, solo.names) : [...solo.names])), [b] = shuffle(solo.names.filter(n => n !== a));
  if (c.t.includes('{A}')) { solo.turns[a] = (solo.turns[a] || 0) + 1; if (c.m) solo.hits[a] = (solo.hits[a] || 0) + 1; }
  solo.who = [a, b];
}
function soloStart(names) {
  if (setup?.keep && soloOn()) {           // Leute mitten im Spiel ändern. Neue steigen dort ein, wo die anderen stehen.
    for (const o of [solo.turns, solo.hits]) { const low = Math.min(...solo.names.map(n => o[n] || 0)); for (const n of names) if (!solo.names.includes(n)) o[n] = Math.max(low, o[n] || 0); }
    const gone = solo.who.some(n => !names.includes(n)); solo.names = names; if (gone) soloDraw();
  } else { solo = { names, deck: cdDeck(cdLen), pos: 0, turns: {}, hits: {}, who: [] }; soloDraw(); }
  if (!setup?.keep && solo.deck[solo.pos]) soloFresh(); setup = null; cdAnswer = false; cdClock = 0; soloKeep(); showSolo();
}
// Neue Karte: Ton, und eine Höchststrafe mit Namen zählt für den Titel Pechvogel
function soloFresh() { const c = solo.deck[solo.pos]; if (!c) return; cdSound(c, false); if (c.m && c.t.includes('{A}')) report('picolo', [{ name: solo.who[0] }]);
  if (solo.pos === 9 && !msOff) report('picolo', solo.names.map(name => ({ name, mark: 'spiel' }))); }      // ab der zehnten Karte gilt die Partie als gespielt
function showSolo(still = false) {
  cdVorladen();
  const c = solo.deck[solo.pos], shut = `<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>`;
  open(c ? `${shut}${cdCount(solo.pos + 1, solo.deck.length)}<div class="table">${cdFace(c, solo.who[0], solo.who[1], true, cdAnswer)}</div>
      <div class="foot">${cdWaits(c) && !cdAnswer ? `<button class="go" data-do="solo" data-v="answer">${cdReveal(c)}</button>` : `<button class="go" data-do="solo" data-v="next">${solo.pos + 1 < solo.deck.length ? 'Nächste Karte' : 'Fertig'}</button>`}<div class="exit"><button class="link" data-do="solo" data-v="people">Leute ändern</button><button class="link" data-do="solo" data-v="askstop">Spiel beenden</button></div></div>`
    : `${shut}<div class="mid">${LEERBILD}${cdOver}</div><div class="foot"><button class="go" data-do="solo" data-v="again">Noch ein Stapel</button><button class="alt" data-do="solo" data-v="setup">Leute oder Länge ändern</button></div>`, 'game cd', c?.m && (cdAnswer || !cdWaits(c)) ? 'bier' : 'deckel');
  sheet.classList.toggle('still', still);
}
let soloAt = 0;
function soloPlay(what, b) {
  if (what === 'len') { cdLen = +b.dataset.n; memo('deckel-karten-laenge', cdLen); return showGame(false); }
  if ((what === 'setup' || what === 'people') && Date.now() - soloAt < 500) return;       // Doppeltipp auf „Fertig“
  if (what === 'setup' || what === 'people') return play('setup', null, { cards: true, keep: what === 'people' });
  if (what === 'show') { cdAnswer = false; cdClock = 0; soloAt = Date.now(); return showSolo(); }
  if (what === 'askstop') return ask('Spiel beenden?', 'Der Rest vom Stapel verfällt.', 'Beenden', async () => { solo = null; soloKeep(); render(); });
  if (Date.now() - soloAt < 500) return;   // Doppeltipp
  soloAt = Date.now(); cdClock = 0;
  if (what === 'answer') { const c = solo.deck[solo.pos]; cdAnswer = true; if (c.m) cdSound(c, true); return showSolo(!c.m); }
  cdAnswer = false;
  if (what === 'again') return soloStart(solo.names);
  if (what === 'next') { solo.pos++; soloDraw(); soloFresh(); soloKeep(); showSolo(); }
}
sheet.addEventListener('close', () => { if (!sheet.classList.contains('cd')) return; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// Jeder am eigenen Handy: Der Server (update-karten.sql) verwahrt den Stapel, lost aus, wen es trifft, und zählt die Stimmen.
let cd = null, cdFor = '', cdAt = 0, cdOff = 0, cdBusy = false, cdIdle = 0, cdLate = false, cdDrawn = '', cdStepAt = 0;
const cdAge = () => cd.age + (Date.now() - cdAt) / 1000, cdSlow = () => late(cdAge(), cd.wait);
const cdMe = () => cd.players.find(p => p.id === S.me && !p.gone), cdIn = () => cd.players.filter(p => !p.gone);
const cdOn = () => cd && cdFor === token() && !['aus', 'ende'].includes(cd.phase) && cdIn().length > 0 && cdAge() < 1800;
const cdOpen = () => sheet.open && sheet.classList.contains('cn');
const cdHits = () => String(cd.card?.t).includes('{A}') && cd.who[0] === S.me;
function cdTake(d) {
  if (!d || (cdFor === token() && cd && d.v < cd.v)) return;          // eine ältere Antwort kam später an
  const was = cdOn(), old = cd && cdFor === token() ? cd : null;
  cd = d; cdFor = token(); cdAt = Date.now();
  if (old?.v === d.v) return;
  const turn = old?.step !== d.step || old?.phase !== d.phase, told = !turn && d.shown && !old.shown;       // told: Strafe aufgedeckt
  if (turn) { cdAnswer = false; cdClock = 0; }
  if (told && cdOpen() && d.card.m) cdSound(d.card, true);
  if (cdOpen() && turn && old && d.phase === 'karte') { if (d.shown) setTimeout(() => cdOpen() && cd.step === d.step && cdSound(d.card, true), 2200); else cdSound(d.card, false); }
  if (cdOpen()) { cdDraw(); if (turn && old && d.phase === 'karte' && cdMe() && (d.shown ? cdLosers().includes(S.me) : cdHits())) navigator.vibrate?.(120); }
  else if (S && !adding && (tab === 'spiele' || was !== cdOn())) render();
}
const cdDraw = () => { if (pressed) cdLate = true; else showCd(); };
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, () => setTimeout(() => { if (cdLate && cdOpen()) showCd(); cdLate = false; }, 70));
async function cdPoll() {
  const t = token(); if (!t || !S || document.hidden || cdBusy || Date.now() < cdOff) return;
  cdBusy = true;
  try { const d = await api('cards', { p_token: t, p_v: cd && cdFor === t ? cd.v : -1 }); if (t === token() && S) cdTake(d); cdLost(false); }
  catch (e) { if (e.message === 'fehlt') cdOff = Date.now() + 60000; cdLost(e.message === 'netz'); }
  finally { cdBusy = false; }
  if (cdOpen() && cdIdle !== cdSlow()) cdDraw();
}
const cdLost = v => { const e = $('#cd-net'); if (e) e.hidden = !v; };
setInterval(() => cdOpen() && cdPoll(), 1500); setInterval(() => cdOpen() || !einzeln || cdPoll(), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (cdOpen() || einzeln)) cdPoll(); });
async function cdDo(what, arg) {
  sheet.querySelectorAll('.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
  const t = token(), v = cd?.v;
  try { const d = await api('cards_do', { p_token: t, p_do: what, p_arg: arg ?? null, p_step: cd?.step ?? null }); if (t === token() && S) cdTake(d); }
  catch (e) { const m = say(e); if (cdOpen()) { showCd(); $('#cd-err').textContent = m; } else if ($('#cd-choose')) { cdChoose(); $('#cd-choose').textContent = m; } else toast(m); return false; }
  if (cdOpen() && cd.v === v) showCd();
  return true;
}
function cdChoose() {
  cdVorladen();
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><div class="auftakt">${PROSTBILD}<h2>Picolo</h2></div><p class="dim center">Abstimmungen, Fragen und Aufgaben mit euren Namen. Ab und zu trifft jemanden die Höchststrafe.</p>
    <button class="mode" data-do="solo" data-v="setup">${PHONE}<b>Eine Person liest vor</b><span>Das Handy bleibt bei ihr. Es können auch Leute ohne die App mitspielen.</span></button>
    <button class="mode" data-do="cards" data-v="open">${PHONES}<b>Jeder an seinem Handy</b><span>Alle sehen dieselbe Karte und stimmen in der App ab.</span></button>
    <p class="err" id="cd-choose" role="alert"></p>`, 'game choose', 'deckel');
}
function cdCard() {
  const on = cdOn(), mine = on && cdMe(), n = on ? cdIn().length : 0, lobby = on && cd.phase === 'lobby', B = (cls, act, v, t) => `<button class="${cls}" data-do="${act}" data-v="${v}">${t}</button>`;
  return poster('p-cards', 'picolo', 'Picolo', 'Ab 3 Leuten', on && doing(nameOf(cd.host), n, lobby),
    on ? B('go', 'cards', mine ? 'show' : 'join', mine ? 'Weiterspielen' : 'Mitspielen') + B('link', 'solo', soloOn() ? 'show' : 'setup', soloOn() ? 'An diesem Handy weiter vorlesen' : 'An einem Handy spielen')
      : soloOn() ? B('go', 'solo', 'show', 'Weiterspielen') + B('link', 'cards', 'choose', 'Neues Spiel') : B('go', 'cards', 'choose', 'Spielen'));
}
// Wen trifft das Ergebnis der Abstimmung?
function cdLosers() {
  const ps = cdIn();
  if (cd.card.k === 'wahl') { const top = Math.max(...ps.map(p => p.n)); return top > 0 ? ps.filter(p => p.n === top).map(p => p.id) : []; }
  if (cd.card.k !== 'lager') return [];
  const [x, y] = ['0', '1'].map(s => ps.filter(p => p.side === s).map(p => p.id));
  return !x.length || !y.length ? [] : x.length === y.length ? [...x, ...y] : x.length < y.length ? x : y;
}
// Erst stehen da die Stimmen mit den Bierkrügen, kurz danach, was das für die Gewählten heißt: trinken, verteilen oder Höchststrafe.
function cdResult() {
  const c = cd.card, ps = cdIn(), out = cdLosers(), who = out.map(nameOf), me = out.includes(S.me), one = out.length === 1, n = sips(+c.s || 1);
  const what = c.m ? me && out.length === 1 ? 'Du bekommst die Höchststrafe' : `${names(who.map(esc))} ${out.length === 1 ? 'bekommt' : 'bekommen'} die Höchststrafe` : !out.length ? 'Alle sind sich einig, keiner trinkt' : c.v ? me ? `Du darfst ${n} verteilen` : `${names(who.map(esc))} ${one ? 'darf' : 'dürfen je'} ${n} verteilen` : me ? `Trink ${n}` : `${names(who.map(esc))} ${out.length === 1 ? 'trinkt' : 'trinken je'} ${sips(+c.s || 1)}`;
  const also = me && !(c.m && out.length > 1) && out.length > 1 ? `${c.v ? out.length === 2 ? 'Verteilen darf auch' : 'Verteilen dürfen auch' : out.length === 2 ? 'Mit dir trinkt' : 'Mit dir trinken'} ${names(who.filter((_, i) => out[i] !== S.me).map(esc))}` : '';
  // Je mehr Stimmen, desto voller das Glas. Die ersten drei stehen an der Theke.
  const row = p => `<div class="row"><span class="pers">${mugs(nameOf(p.id))}</span><span class="zahl">${strokes(p.n)}<b class="num">${p.n}</b></span></div>`, voted = ps.filter(p => p.n).sort((a, b) => b.n - a.n), max = voted[0]?.n, rest = voted.slice(3);
  const list = c.k === 'wahl' ? `<div class="theke n${Math.min(3, voted.length)}">${voted.slice(0, 3).map(p => `<div class="${p.n === max ? 'viel' : ''}">${beer(p.n / max)}${mug(nameOf(p.id))}<b>${esc(nameOf(p.id))}</b><span>${p.n} ${p.n === 1 ? 'Stimme' : 'Stimmen'}</span></div>`).join('')}</div>${rest.length ? `<div class="list">${rest.map(row).join('')}</div>` : ''}`
    : `<div class="camps">${c.o.map((o, i) => { const g = ps.filter(p => p.side === String(i)); return `<div>${beer(g.length / Math.max(1, ps.filter(p => p.side != null).length))}<b>${esc(o)}</b>${g.map(p => `<span class="pers">${mugs(nameOf(p.id))}</span>`).join('') || '<span class="dim">niemand</span>'}</div>`; }).join('')}</div>`;
  const lead = c.k === 'wahl' && out.length ? `<h2 class="gewaehlt">${names(who.map(esc))} ${one ? 'hat' : 'haben'} die meisten Stimmen</h2>` : '';
  return `<p class="center">${cdText(c, '', '')}</p>${lead}${list}<div class="verdict spaet ${me ? 'me' : ''}" role="status"><b>${what}</b>${also ? `<span>${also}</span>` : ''}${c.m ? `<span>${HARD}. Gilt nicht für Schnaps, alkoholfrei geht auch.</span>` : ''}</div>`;
}
const cdLead = () => cdMe() && (cd.host === S.me || cdSlow() > 1);
const cdJoin = () => cdIn().length < 20 ? '<button class="go" data-do="cards" data-v="join">Mitspielen</button>' : `<p class="dim center">${ERR.liar_voll}</p>`;
const CDVIEW = {
  lobby() {
    const n = cdIn().length, lead = cdLead();
    return `<h2>Picolo</h2><p class="dim">Alle öffnen die App, gehen auf „Spiele“ und tippen bei „Picolo“ auf „Mitspielen“. Später einsteigen geht auch.</p>
      <div class="who-list">${cdIn().map(p => `<div>${mugs(nameOf(p.id), '', p.id === cd.host)}</div>`).join('')}</div>${lead ? cdLengths('cards') : ''}
      ${!cdMe() ? cdJoin() : n < 3 ? `<button class="go" disabled>Noch ${3 - n} ${n === 2 ? 'Person fehlt' : 'Leute fehlen'}</button>`
        : lead ? `<button class="go" data-do="cards" data-v="start">Mit ${n} Leuten starten</button>` : `<p class="dim center">${esc(nameOf(cd.host))} ist Admin und startet das Spiel.</p>`}${chiefNote(cd.host === S.me)}`;
  },
  karte() {
    const c = cd.card, me = cdMe(), vote = c.k === 'wahl' || c.k === 'lager', head = cdCount(cd.pos + 1, cd.n);
    const next = me && !cdLead() ? `<p class="dim center">${esc(nameOf(cd.host))} deckt die nächste Karte auf.</p>` : me ? `<button class="go" data-do="cards" data-v="next">${cd.pos + 1 < cd.n ? 'Nächste Karte für alle' : 'Fertig'}</button>` : cdJoin();
    if (vote && cd.shown) return `${head}<div class="table">${cdResult()}</div>${next}`;
    if (!vote) {
      // Ohne das Update der Datenbank (cd.reveal) deckt jeder für sich auf
      const done = cd.shown || cdAnswer, wait = cdWaits(c) && !done && me, tap = `<button class="go" data-do="cards" data-v="${cd.reveal ? 'reveal' : 'answer'}">${cdReveal(c)}${cd.reveal ? ' (für alle)' : ''}</button>`;
      return `${head}<div class="table">${me && cdHits() ? '<p class="turn">Du bist dran!</p>' : ''}${cdFace(c, nameOf(cd.who[0]), nameOf(cd.who[1]), false, done)}</div>${!wait ? next : !cd.reveal || cdLead() ? tap : `<p class="dim center">Erst antworten, dann deckt ${esc(nameOf(cd.host))} die Strafe auf.</p>`}`;
    }
    const open = cdIn().filter(p => !p.ready).map(p => esc(nameOf(p.id))), who = open.length > 3 ? [...open.slice(0, 2), `${open.length - 2} andere`] : open;
    const B = (v, html, cls = '') => `<button class="${cls}" data-do="cards" data-v="vote" data-n="${esc(v)}" aria-pressed="${cd.mine === v}">${html}</button>`;
    return `${head}<div class="table">${cdFace(c, '', '', false)}
      ${!me ? '' : c.k === 'lager' ? `<div class="duo">${c.o.map((o, i) => B(String(i), esc(o))).join('')}</div>` : `<div class="who-list">${cdIn().map(p => B(p.id, mugs(nameOf(p.id), cd.mine === p.id && '✓'))).join('')}</div>`}</div>
      <div class="foot">${!me ? cdJoin() : `<p class="dim center">${cd.mine == null ? 'Tippt an, wen oder was ihr wählt.' : `Wartet auf ${names(who)}`}</p>${cd.mine != null && cdSlow() && cdLead() ? '<button class="alt" data-do="cards" data-v="next">Ohne Warten auflösen</button>' : ''}`}</div>`;
  },
  ende() {
    const lead = cdLead(), enough = cdIn().length > 2;
    return `<div class="mid">${LEERBILD}${cd.broken ? '<h2 class="huge">Vorzeitig zu Ende</h2><p class="dim">Es sind weniger als 3 Leute übrig.</p>' : cdOver}</div><div class="foot">
      ${enough && lead ? '<button class="go" data-do="cards" data-v="start">Noch ein Stapel</button>' : enough && cdMe() ? `<p class="dim center">${esc(nameOf(cd.host))} kann gleich den nächsten Stapel starten.</p>` : ''}
      ${lead || !cdMe() || !enough ? `<button class="${enough && lead ? 'alt' : 'go'}" data-do="cards" data-v="open">${lead && enough ? 'Leute oder Länge ändern' : 'Neues Spiel'}</button>` : ''}</div>`;
  },
  aus: () => `<div class="mid">${PROSTBILD}<p>Gerade läuft kein Spiel.</p></div><button class="go" data-do="cards" data-v="open">Neues Spiel</button>`,
};
function showCd() {
  cdVorladen();
  const y = sheet.scrollTop, key = `${cd.phase}|${cd.step}|${cd.shown}`, top = !cdOpen() || cdDrawn !== key, on = !['aus', 'ende'].includes(cd.phase), live = on && cdMe(), stop = on && (S.admin || cd.host === S.me);
  cdIdle = cdSlow(); cdDrawn = key;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${CDVIEW[cd.phase]()}<div class="foot"><p class="err" id="cd-err" role="alert"></p><p class="err" id="cd-net" hidden>Keine Verbindung. Das Spiel läuft weiter, sobald du wieder Netz hast.</p>
    ${live || stop ? `<div class="exit">${live ? '<button class="link" data-do="cards" data-v="askleave">Aussteigen</button>' : ''}${stop ? '<button class="link" data-do="cards" data-v="askstop">Für alle beenden</button>' : ''}</div>` : ''}</div>`, `game cn${top ? '' : ' still'}`, cd.phase !== 'karte' ? 'deckel' : cd.shown && ['wahl', 'lager'].includes(cd.card.k) ? 'bar' : cd.card.m && (cd.shown || cdAnswer || !cdWaits(cd.card)) ? 'bier' : 'deckel');
  if (top) cdStepAt = Date.now(); else sheet.scrollTop = y;
}
async function cdPlay(what, b) {
  const arg = b?.dataset.n;
  if (what === 'choose') return cdChoose();
  if (what === 'show') return showCd();
  if (what === 'answer') { cdAnswer = true; cdStepAt = Date.now(); if (cd.card.m) cdSound(cd.card, true); return showCd(); }
  if (what === 'len') { cdLen = +arg; memo('deckel-karten-laenge', cdLen); return showCd(); }
  if (what === 'askleave' || what === 'askstop') {
    const all = what === 'askstop';
    return ask(all ? 'Spiel für alle beenden?' : 'Aussteigen?', all ? 'Danach kann ein neues Spiel gestartet werden.' : 'Die anderen spielen ohne dich weiter. Du kannst später wieder einsteigen.', all ? 'Beenden' : 'Aussteigen', async () => {
      cdTake(await api('cards_do', { p_token: token(), p_do: all ? 'stop' : 'leave' })); });
  }
  if ((what === 'open' || what === 'join') && !cdOpen()) { b.disabled = true; if (await cdDo(what)) showCd(); else { cdOff = 0; cdPoll(); render(); } return; }
  // Ein Doppeltipp überspringt keine Karte.
  if (['next', 'reveal', 'vote', 'start', 'open'].includes(what) && Date.now() - cdStepAt < (what === 'next' ? 1000 : 500)) return;
  await cdDo(what, what === 'start' ? JSON.stringify(cdDeck(cdLen)) : arg);
}
sheet.addEventListener('close', () => { if (!sheet.classList.contains('cn')) return; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele: Pferderennen ----------
// Die vier Asse sind die Pferde. Gezogen wird aus den übrigen 48 Karten: c / 13 ist die Farbe, c % 13 der Wert (0 = 2 bis 11 = König).
// Karten und Reihenfolge stehen beim Start fest, danach läuft das Rennen von selbst nach der Uhr, auf allen Handys gleichzeitig.
const HORSES = ['Schwarzbier', 'Promille', 'Kirschlikör', 'Goldschluck'], HVALUE = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'], GOAL = 7;
const hSuit = c => Math.floor(c / 13);
const hCard = (c, cls = '') => c == null ? card(null, cls) : `<span class="card ${hSuit(c) > 1 ? 'red' : ''} ${cls}" role="img" aria-label="${SUIT[hSuit(c)][0]} ${HVALUE[c % 13]}"><b>${HVALUE[c % 13]}</b>${suit(hSuit(c))}</span>`;
// Bilder schon beim Setzen laden, damit im Rennen nichts nachlädt
let hReady = false;
const hLoad = () => { if (hReady) return; hReady = true; for (const n of ['lauf0', 'lauf1', 'lauf2', 'lauf3', 'bahn', 'kranz']) new Image().src = `pferde-${n}.webp`; };
const hMark = (h, text = '') => `<span class="farbe ${h > 1 ? 'rot' : ''}">${suit(h)}${text}</span>`;
// Das Rennen als Liste von Ereignissen mit Zeitpunkt. Gleiche Regeln und Zeiten wie horse_race in update-pferde.sql.
function raceOf(track, deck) {
  const pos = [0, 0, 0, 0], ev = []; let t = 4000, open = 0;
  for (const c of deck) {
    const h = hSuit(c); pos[h]++; ev.push({ t, c, h, pos: [...pos], open }); t += 1500;
    if (pos[h] === GOAL) return { ev, win: h, end: t + 1800 };
    if (open < 6 && Math.min(...pos) > open) { const b = hSuit(track[open++]); pos[b]--; ev.push({ t, back: true, c: track[open - 1], h: b, pos: [...pos], open }); t += 2200; }
  }
}
const raceDeck = () => { const d = shuffle([...Array(52).keys()].filter(c => c % 13 < 12)); return { track: d.slice(0, 6), deck: d.slice(6) }; };
// Das Rennen, das gerade zu sehen ist: { id, track, ev, win, end, t0, bets: [{ name, h, s }], done }
let rc = null;
const rcAt = () => { const t = Date.now() - rc.t0; let i = -1; while (rc.ev[i + 1]?.t <= t) i++; return i < 0 ? -1 - Math.max(0, Math.ceil((4000 - t) / 1000)) : i; };
function rcLoad(id, track, deck, t0, bets, done) { if (rc?.id !== id) rc = { id, track, ...raceOf(track, deck) }; Object.assign(rc, { t0, bets, done }); return rc; }
const rcOver = () => Date.now() - rc.t0 >= rc.end;
function rcCall(i) {
  if (i < 0) return i < -1 ? `<b class="start">${-i - 1}</b><span><b>Gleich geht’s los</b><small>Die Wetten sind geschlossen</small></span>` : '';
  const e = rc.ev[i], name = SUIT[e.h][0];
  return `${hCard(e.c, 'new')}<span><b>${e.back ? `${name} muss zurück!` : e.pos[e.h] === GOAL ? `${name} gewinnt!` : `${name} rückt vor`}</b><small>${e.back ? `Alle sind an Karte ${e.open} vorbei` : e.pos[e.h] === GOAL ? HORSES[e.h] : e.pos[e.h] === GOAL - 1 ? 'Nur noch ein Feld!' : `Noch ${GOAL - e.pos[e.h]} Felder bis zum Ziel`}</small></span>`;
}
// Schritte bis ins Ziel, steht auf jeder Bahn vor der Ziellinie
const hRest = p => `noch<b>${GOAL - p}</b>`;
function raceView(mine) {
  const i = rc.i = rcAt(), e = rc.ev[i], pos = e?.pos || [0, 0, 0, 0];
  return `<div class="bahn"><p class="led">Rennen läuft</p><div class="strecke">${rc.track.map((c, k) => hCard(k < (e?.open || 0) ? c : null)).join('')}</div>
    ${pos.map((p, h) => { const b = rc.bets.filter(x => x.h === h); return `<div class="spur k${p}"><span class="wer">${hMark(h)}<span>${b.length ? names((b.length > 3 ? b.slice(0, 2) : b).map(x => esc(x.name)).concat(b.length > 3 ? [`${b.length - 2} andere`] : [])) : 'ohne Wette'}</span></span><span class="rest">${hRest(p)}</span><div class="pferd k${p}" data-h="${h}">${racer(h, b.length ? mug(b[0].name) : '')}</div></div>`; }).join('')}</div>
    <div class="ansage" aria-live="polite">${rcCall(i)}</div>${mine ? `<p class="center">Du hast ${sips(mine.s)} auf ${SUIT[mine.h][0]} gesetzt.</p>` : ''}`;
}
// Einmal je Karte: Pferd versetzen, Karte zeigen, Ton. Die Bewegung selbst macht spiele.css.
beiOffen(() => {
  if (!rc || !sheet.open || !$('.bahn', sheet)) return;
  if (rcOver()) { const f = rc.done; return f(); }
  const i = rcAt(); if (i === rc.i) return;
  rc.i = i; $('.ansage', sheet).innerHTML = rcCall(i);
  const e = rc.ev[i]; if (!e) return;
  sheet.querySelectorAll('.pferd').forEach(p => { const h = +p.dataset.h, k = `k${e.pos[h]}`, on = h === e.h; p.className = `pferd ${k}${on ? e.back ? ' scheut' : ' dran' : ''}`; p.parentNode.className = `spur ${k}${on && !e.back ? ' vor' : ''}`; $('.rest', p.parentNode).innerHTML = hRest(e.pos[h]); });
  $('.strecke .now', sheet)?.classList.remove('now');
  if (e.back) { const c = $('.strecke', sheet).children[e.open - 1]; c.outerHTML = hCard(e.c, 'new now'); }
  TON.play(i === 0 ? 'fanfare' : e.back ? 'wiehern' : e.pos[e.h] === GOAL ? 'jubel' : 'hufe');
}, 100);

// Wettschein: Pferd und Einsatz. act: „pferd“ (eigenes Handy) oder „ritt“ (ein Handy für alle)
const betView = (act, pick, taken) => hLoad() || `<div class="stall">${HORSES.map((n, h) => { const b = taken.filter(x => x.h === h); return `<button data-do="${act}" data-v="horse" data-n="${h}" class="h${h}" aria-pressed="${pick.h === h}">${steed(h)}<b>${hMark(h, SUIT[h][0])}</b><small>${n}</small>${b.length ? `<span class="fans">${b.slice(0, 4).map(x => mug(x.name)).join('')}${b.length > 4 ? `<i>+${b.length - 4}</i>` : ''}</span>` : ''}</button>`; }).join('')}</div>
  <h3>Wie viele Schlucke setzt du?</h3><div class="einsatz">${[1, 2, 3, 4, 5].map(s => `<button data-do="${act}" data-v="stake" data-n="${s}" aria-label="${sips(s)}" aria-pressed="${pick.s === s}">${s}</button>`).join('')}</div>`;
const hRules = `<details><summary>So geht’s</summary><ol><li><b>Setzen:</b> Jeder setzt 1 bis 5 Schlucke auf ein Pferd, also auf Kreuz, Pik, Herz oder Karo.</li>
  <li><b>Rennen:</b> Karte für Karte wird aufgedeckt. Das Pferd mit dieser Farbe rückt ein Feld vor.</li>
  <li><b>Zurück:</b> Sind alle Pferde an einer Streckenkarte vorbei, wird sie umgedreht. Das Pferd dieser Farbe muss ein Feld zurück.</li>
  <li><b>Ziel:</b> Wer auf den Sieger gesetzt hat, verteilt doppelt so viele Schlucke. Alle anderen trinken ihren Einsatz selbst.</li></ol><p>Es geht auch ohne Alkohol.</p></details>`;
const winView = (h, face) => `<div class="sieger"><div class="podest"><img class="kranz" alt="" src="pferde-kranz.webp">${steed(h, face)}</div><h2 class="huge">${SUIT[h][0]} gewinnt!</h2><p class="dim">${HORSES[h]} ist als Erster im Ziel.</p></div>`;
const betRows = bets => `<h3>Alle Wetten</h3><div class="list">${bets.map(b => `<div class="row"><span class="pers">${mugs(b.name)}</span><span class="wette">${hMark(b.h)}<b>${b.h === rc.win ? `verteilt ${2 * b.s}` : `trinkt ${b.s}`}</b></span></div>`).join('')}</div>`;

// An einem Handy: Alle setzen nacheinander, dann liegt es in der Mitte.
let rd = memo('deckel-pferde'), rdPick = {}, rdAt = 0;
const rdKeep = () => memo('deckel-pferde', rd);
const rdOn = () => rd && (rd.phase === 'wetten' || !rd.told);
function rdStart(list) { rd = { names: list, bets: [], phase: 'wetten' }; rdPick = {}; setup = null; rdKeep(); showRd(); }
const rdStop = (t, cls = 'link') => `<button class="${cls}" data-do="ritt" data-v="askstop">${t}</button>`;
function showRd(still = false) {
  const y = sheet.scrollTop, n = rd.names.length, i = rd.bets.length, shut = `<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>`;
  const bets = rd.bets.map(([h, s], k) => ({ name: rd.names[k], h, s })); let html, scene = 'rennbahn';
  if (rd.phase === 'wetten') {
    const name = rd.names[i];
    html = `<div class="voter">${mug(name)}<div><h2>${esc(name)}, auf wen setzt du?</h2><p>Wette ${i + 1} von ${n}</p></div></div>${betView('ritt', rdPick, bets)}
      <div class="foot"><button class="go" data-do="ritt" data-v="bet" ${rdPick.h == null || !rdPick.s ? 'disabled' : ''}>${rdPick.h == null ? 'Wähle ein Pferd' : !rdPick.s ? 'Wähle deinen Einsatz' : i + 1 < n ? `Gesetzt, weiter mit ${esc(rd.names[i + 1])}` : 'Gesetzt, Rennen starten'}</button>${i ? `<button class="link" data-do="ritt" data-v="undo">Wette von ${esc(rd.names[i - 1])} ändern</button>` : ''}<div class="exit">${rdStop('Spiel beenden')}</div>${i ? '' : hRules}</div>`;
  } else {
    rcLoad(`rd${rd.t0}`, rd.track, rd.deck, rd.t0, bets, () => rdDone());
    if (!rcOver()) { html = `${raceView()}<div class="foot"><div class="exit">${rdStop('Rennen beenden', 'alt')}</div></div>`; scene = 'rennen'; }
    else {
      scene = 'ziel';
      rdTell(); const won = bets.filter(b => b.h === rc.win), lost = bets.filter(b => b.h !== rc.win);
      html = `${winView(rc.win, won.length ? mug(won[0].name) : '')}${won.length ? `<div class="drink gut"><b>${names(won.map(b => esc(b.name)))} ${won.length === 1 ? `verteilt ${sips(2 * won[0].s)}` : 'verteilen Schlucke'}</b><span>Sucht euch aus, wer trinken muss.</span></div>` : '<div class="drink"><b>Niemand lag richtig</b><span>Alle trinken ihren Einsatz.</span></div>'}
        ${betRows([...won, ...lost])}<div class="foot"><button class="go" data-do="ritt" data-v="again">Nächstes Rennen</button><button class="alt" data-do="ritt" data-v="setup">Leute ändern</button></div>`;
    }
  }
  open(shut + html, `game ritt${still ? ' still' : ''}`, scene); if (still) sheet.scrollTop = y;
}
// Jede Partie wird genau einmal gemeldet, auch wenn das Handy während des Rennens gesperrt war
function rdTell() { if (rd.told) return; rd.told = true; rdKeep(); if (Date.now() >= hzOff) report('pferde', rd.names.map((name, k) => ({ name, win: rd.bets[k][0] === rc.win }))); }
function rdDone() { showRd(); rdAt = Date.now(); if (rd.bets.some(b => b[0] === rc.win) && !calm()) confetti(sheet); }
function rdPlay(what, b) {
  const n = +b?.dataset.n;
  if (what === 'setup') return play('setup', null, { horse: true });
  if (what === 'show') { rdPick = {}; return showRd(); }
  if (what === 'askstop') { const run = rd.phase === 'rennen'; return ask(run ? 'Rennen beenden?' : 'Spiel beenden?', run ? 'Das Rennen wird abgebrochen und niemand muss trinken.' : 'Alle Wetten verfallen.', 'Beenden', async () => { rd = null; rdKeep(); render(); }); }
  if (what === 'horse') { rdPick.h = n; return showRd(true); }
  if (what === 'stake') { rdPick.s = n; return showRd(true); }
  if (Date.now() - rdAt < 500) return;     // Doppeltipp
  rdAt = Date.now();
  if (what === 'again') return rdStart(rd.names);
  if (what === 'undo') { const [h, s] = rd.bets.pop(); rdPick = { h, s }; }
  if (what === 'bet') {
    if (rdPick.h == null || !rdPick.s) return;
    rd.bets.push([rdPick.h, rdPick.s]); rdPick = {};
    if (rd.bets.length === rd.names.length) Object.assign(rd, { phase: 'rennen', t0: Date.now(), told: false }, raceDeck());
  }
  rdKeep(); showRd();
}
sheet.addEventListener('close', () => { if (!sheet.classList.contains('ritt')) return; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// Jeder am eigenen Handy: Der Server (update-pferde.sql) sammelt die Wetten, mischt und gibt den Startzeitpunkt vor.
let hz = null, hzFor = '', hzAt = 0, hzOff = 0, hzBusy = false, hzIdle = 0, hzLate = false, hzDrawn = '', hzStepAt = 0, hzPick = {}, hzGive = {}, hzEdit = false;
const hzAge = () => hz.age + (Date.now() - hzAt) / 1000, hzSlow = () => late(hzAge(), PATIENCE);
const hzMe = () => hz.players.find(p => p.id === S.me && !p.gone), hzIn = () => hz.players.filter(p => !p.gone);
const hzOver = () => hz.phase === 'rennen' && (hzRace(), rcOver());
const hzOn = () => hz && hzFor === token() && hz.phase !== 'aus' && hzIn().length > 0 && hzAge() < (hz.phase === 'rennen' ? 180 : 1800);
const hzOpen = () => sheet.open && sheet.classList.contains('hz');
const hzBets = () => hz.players.filter(p => p.h != null).map(p => ({ id: p.id, name: nameOf(p.id), h: p.h, s: p.s }));
const hzRace = () => rcLoad(`hz${hzFor}${hz.step}`, hz.track, hz.deck, hzAt - hz.t, hzBets(), hzDone);
function hzTake(d) {
  if (!d || (hzFor === token() && hz && d.v < hz.v)) return;          // eine ältere Antwort kam später an
  const was = hzOn(), old = hz && hzFor === token() ? hz : null;
  hz = d; hzFor = token(); hzAt = Date.now(); hzOff = 0;
  if (old?.v === d.v) return;
  if (old?.step !== d.step) { hzPick = {}; hzGive = {}; hzEdit = false; }
  if (hzOpen()) { hzDraw(); if (old?.step === d.step && d.log.some((x, i) => i >= old.log.length && x.to === S.me)) navigator.vibrate?.(120); }
  else if (S && !adding && (tab === 'spiele' || was !== hzOn())) render();
}
const hzDraw = () => { if (pressed) hzLate = true; else showHz(); };
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, () => setTimeout(() => { if (hzLate && hzOpen()) showHz(); hzLate = false; }, 70));
async function hzPoll() {
  const t = token(); if (!t || !S || document.hidden || hzBusy || Date.now() < hzOff) return;
  hzBusy = true;
  try { const d = await api('horse', { p_token: t, p_v: hz && hzFor === t ? hz.v : -1 }); if (t === token() && S) hzTake(d); hzLost(false); }
  catch (e) { if (e.message === 'fehlt') hzOff = Date.now() + 60000; hzLost(e.message === 'netz'); }
  finally { hzBusy = false; }
  if (hzOpen() && hzIdle !== hzSlow()) hzDraw();
}
const hzLost = v => { const e = $('#hz-net'); if (e) e.hidden = !v; };
setInterval(() => hzOpen() && hzPoll(), 1500); setInterval(() => hzOpen() || !einzeln || hzPoll(), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (hzOpen() || einzeln)) hzPoll(); });
async function hzDo(what, arg) {
  sheet.querySelectorAll('.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
  const t = token(), v = hz?.v;
  try { const d = await api('horse_do', { p_token: t, p_do: what, p_arg: arg ?? null, p_step: hz?.step ?? null }); if (t === token() && S) hzTake(d); }
  catch (e) { const m = say(e); if (hzOpen()) { showHz(); $('#hz-err').textContent = m; } else if ($('#hz-choose')) { hzChoose(); $('#hz-choose').textContent = m; } else toast(m); return false; }
  if (hzOpen() && hz.v === v) showHz();
  return true;
}
function hzDone() {
  const me = hzMe(); showHz();
  if (me?.h != null) { if (me.h !== rc.win) navigator.vibrate?.(120); else if (!calm()) confetti(sheet); }
}
function hzChoose() {
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><h2>Pferderennen</h2><p class="dim">Setzt Schlucke auf ein Pferd und feuert es an. Wer richtig liegt, verteilt das Doppelte, alle anderen trinken.</p>
    <button class="mode" data-do="ritt" data-v="setup">${PHONE}<b>An einem Handy</b><span>Ihr setzt nacheinander, dann liegt es in der Mitte. Es können auch Leute ohne die App mitspielen.</span></button>
    <button class="mode" data-do="pferd" data-v="open">${PHONES}<b>Jeder an seinem Handy</b><span>Jeder setzt in der eigenen App, und alle sehen dasselbe Rennen live.</span></button>
    <p class="err" id="hz-choose" role="alert"></p>${hRules}`, 'game choose', 'rennbahn');
}
function hzCard() {
  const on = hzOn(), mine = on && hzMe(), n = on ? hzIn().length : 0, B = (cls, act, v, t) => `<button class="${cls}" data-do="${act}" data-v="${v}">${t}</button>`;
  return poster('p-pferd', 'pferd', 'Pferde&shy;rennen', 'Ab 2 Leuten', on && doing(nameOf(hz.host), n, hz.phase === 'wetten'),
    on ? B('go', 'pferd', mine ? 'show' : 'join', mine ? 'Weiterspielen' : 'Mitspielen') + B('link', 'ritt', rdOn() ? 'show' : 'setup', rdOn() ? 'An diesem Handy weiterspielen' : 'An einem Handy spielen')
      : rdOn() ? B('go', 'ritt', 'show', 'Weiterspielen') + B('link', 'pferd', 'choose', 'Neues Spiel') : B('go', 'pferd', 'choose', 'Spielen'));
}
const hzLead = () => hzMe() && (hz.host === S.me || hzSlow() > 1);
const hzJoin = () => hzIn().length < 20 ? '<button class="go" data-do="pferd" data-v="join">Mitspielen</button>' : `<p class="dim center">${ERR.liar_voll}</p>`;
const hzNames = ps => names((ps.length > 3 ? ps.slice(0, 2) : ps).map(p => p.id === S.me ? 'dich' : esc(nameOf(p.id))).concat(ps.length > 3 ? [`${ps.length - 2} andere`] : []));
const hzLeft = me => me.owes - Object.values(hzGive).reduce((a, n) => a + n, 0);
const HZVIEW = {
  wetten() {
    const me = hzMe(), ps = hzIn(), bets = hzBets(), open = ps.filter(p => p.h == null), betting = me && (me.h == null || hzEdit), pick = { h: hzPick.h ?? me?.h, s: hzPick.s ?? me?.s }, ready = pick.h != null && pick.s;
    const list = `<h3>Dabei</h3><div class="who-list">${ps.map(p => `<div>${mugs(nameOf(p.id), p.h != null && '✓', p.id === hz.host)}</div>`).join('')}</div>`;
    if (betting) return `<h2>Auf wen setzt du?</h2>${betView('pferd', pick, bets.filter(b => b.id !== S.me))}<div class="foot"><button class="go" data-do="pferd" data-v="bet" ${ready ? '' : 'disabled'}>${pick.h == null ? 'Wähle ein Pferd' : !pick.s ? 'Wähle deinen Einsatz' : `${sips(pick.s)} auf ${SUIT[pick.h][0]} setzen`}</button></div>${list}${hRules}`;
    const go = bets.length < 2 ? '<button class="go" disabled>Noch jemand muss setzen</button>' : !open.length || hzSlow() ? `<button class="go" data-do="pferd" data-v="start">${open.length ? 'Ohne Warten starten' : 'Rennen starten'}</button>` : '';
    return `<h2>Pferderennen</h2><p class="dim">Alle öffnen die App, gehen auf „Spiele“ und tippen bei „Pferderennen“ auf „Mitspielen“.</p>
      ${me ? `<div class="wettschein"><span>Wettschein</span>${steed(me.h, mug(nameOf(S.me)))}<b>${sips(me.s)} auf ${SUIT[me.h][0]}</b><button class="link" data-do="pferd" data-v="edit">Wette ändern</button></div>` : ''}${list}
      <div class="foot">${!me ? hzJoin() : `${open.length ? `<p class="dim center">Wartet auf ${hzNames(open)}</p>` : ''}${hzLead() ? go : open.length ? '' : `<p class="dim center">${bets.length < 2 ? 'Noch jemand muss setzen.' : `${esc(nameOf(hz.host))} ist Admin und startet das Rennen.`}</p>`}`}${chiefNote(me && hz.host === S.me)}</div>${hRules}`;
  },
  rennen() {
    const me = hzMe(), mine = me?.h != null ? me : null;
    hzRace(); if (!rcOver()) return `${raceView(mine)}${me && !mine ? '<p class="center">Beim nächsten Rennen setzt du mit.</p>' : me ? '' : hzJoin()}`;
    const bets = hzBets(), won = bets.filter(b => b.h === rc.win), got = hz.log.filter(x => x.to === S.me), own = mine && mine.h !== rc.win ? mine.s : 0, sum = own + got.reduce((a, x) => a + x.s, 0);
    const why = [own ? `${own} Einsatz` : '', ...got.map(x => `${x.s} von ${esc(nameOf(x.from))}`)].filter(Boolean).join(', '), others = hzIn().filter(p => p.id !== S.me), todo = hzIn().filter(p => p.owes);
    const left = me?.owes ? hzLeft(me) : 0;
    return `${winView(rc.win, won.length ? mug(won[0].name) : '')}
      ${sum && me ? `<div class="drink" role="status"><b>Trink ${sips(sum)}</b><span>${got.length ? why : `Dein Einsatz auf ${SUIT[mine.h][0]}`}</span></div>` : ''}
      ${me?.owes ? `<div class="drink gut"><b>Verteile ${sips(me.owes)}</b><span>${left ? `Tippe an, wer trinkt. Noch ${left} übrig.` : 'Alles verteilt. Passt das so?'}</span></div><div class="who-list geben">${others.map(p => `<button data-do="pferd" data-v="plus" data-n="${esc(p.id)}" ${left ? '' : 'disabled'}>${mugs(nameOf(p.id), hzGive[p.id])}</button>`).join('')}</div>
        <button class="go" data-do="pferd" data-v="give" ${left ? 'disabled' : ''}>${left ? `Noch ${sips(left)} verteilen` : 'Schlucke verteilen'}</button>${left < me.owes ? '<button class="link" data-do="pferd" data-v="reset">Noch mal neu verteilen</button>' : ''}`
        : mine && mine.h === rc.win ? '<div class="drink gut"><b>Richtig getippt!</b><span>Deine Schlucke sind verteilt.</span></div>' : ''}
      ${hz.log.length ? `<h3>Verteilt</h3><div class="list">${hz.log.map(x => `<div class="row"><span>${esc(nameOf(x.from))} gibt ${esc(nameOf(x.to))}</span><b>${sips(x.s)}</b></div>`).join('')}</div>` : ''}${betRows([...won, ...bets.filter(b => b.h !== rc.win)])}
      <div class="foot">${!me ? hzJoin() : todo.length && !hzSlow() ? (me.owes ? '' : `<p class="dim center">Wartet auf ${hzNames(todo)}</p>`) : me.owes ? '' : hzLead() ? `<button class="go" data-do="pferd" data-v="next">${todo.length ? 'Ohne Warten weiter' : 'Nächstes Rennen'}</button>` : `<p class="dim center">${esc(nameOf(hz.host))} startet gleich die nächste Runde.</p>`}</div>`;
  },
  aus: () => `<h2>Pferderennen</h2><div class="mid">${steed(2)}<p>Gerade läuft kein Rennen.</p></div><button class="go" data-do="pferd" data-v="open">Neues Spiel</button>`,
};
function showHz() {
  const y = sheet.scrollTop, over = hzOver(), key = `${hz.phase}|${hz.step}|${over}|${hzEdit}`, top = !hzOpen() || hzDrawn !== key, on = hz.phase !== 'aus', live = on && hzMe(), stop = on && (S.admin || hz.host === S.me);
  hzIdle = hzSlow(); hzDrawn = key;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${HZVIEW[hz.phase]()}<div class="foot"><p class="err" id="hz-err" role="alert"></p><p class="err" id="hz-net" hidden>Keine Verbindung. Das Spiel läuft weiter, sobald du wieder Netz hast.</p>
    ${live || stop ? `<div class="exit">${live ? '<button class="link" data-do="pferd" data-v="askleave">Aussteigen</button>' : ''}${stop ? `<button class="${hz.phase === 'rennen' && !over ? 'alt' : 'link'}" data-do="pferd" data-v="askstop">${hz.phase === 'rennen' && !over ? 'Rennen beenden' : 'Für alle beenden'}</button>` : ''}</div>` : ''}</div>`, `game hz${top ? '' : ' still'}`, hz.phase !== 'rennen' ? 'rennbahn' : over ? 'ziel' : 'rennen');
  if (top) hzStepAt = Date.now(); else sheet.scrollTop = y;
}
async function hzPlay(what, b) {
  const arg = b?.dataset.n;
  if (what === 'choose') return hzChoose();
  if (what === 'show') return showHz();
  if (what === 'horse') { hzPick.h = +arg; return showHz(); }
  if (what === 'stake') { hzPick.s = +arg; return showHz(); }
  if (what === 'edit') { hzEdit = true; hzPick = {}; return showHz(); }
  if (what === 'plus') { if (hzLeft(hzMe()) > 0) hzGive[arg] = (hzGive[arg] || 0) + 1; return showHz(); }
  if (what === 'reset') { hzGive = {}; return showHz(); }
  if (what === 'askleave' || what === 'askstop') {
    const all = what === 'askstop';
    const run = all && hz.phase === 'rennen' && !hzOver();
    return ask(run ? 'Rennen für alle beenden?' : all ? 'Spiel für alle beenden?' : 'Aussteigen?', run ? 'Das Rennen wird abgebrochen und niemand muss trinken.' : all ? 'Danach kann ein neues Spiel gestartet werden.' : 'Die anderen spielen ohne dich weiter. Du kannst später wieder einsteigen.', all ? 'Beenden' : 'Aussteigen', async () => {
      hzTake(await api('horse_do', { p_token: token(), p_do: all ? 'stop' : 'leave' })); });
  }
  if ((what === 'open' || what === 'join') && !hzOpen()) { b.disabled = true; if (await hzDo(what)) showHz(); else { hzOff = 0; hzPoll(); render(); } return; }
  if (['start', 'next', 'give'].includes(what) && Date.now() - hzStepAt < 500) return;      // Doppeltipp
  if (what === 'bet') { const me = hzMe(), h = hzPick.h ?? me.h, s = hzPick.s ?? me.s; if (await hzDo('bet', `${h}:${s}`)) { hzEdit = false; hzPick = {}; showHz(); } return; }
  if (what === 'give') { if (!await hzDo('give', Object.entries(hzGive).map(x => x.join(':')).join()) && hz.phase === 'rennen') hzGive = {}; return; }
  await hzDo(what, arg);
}
sheet.addEventListener('close', () => { if (!sheet.classList.contains('hz')) return; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele: Würfelspiel ----------
// Sechs Gläser, ein Würfel. Leer: auffüllen und weitergeben. Voll: austrinken und sofort nochmal würfeln.
// Der Tisch bleibt stehen und spielt nur die Unterschiede zwischen zwei Ständen ab. Ein Stand ist
// { id, step, full: [6], stage: 'wurf' | 'leer' | 'voll', roll, again, name, next, mine, own, ps: [{ name, n }], act, note, skip }.
// act: „wurf“ (eigenes Handy) oder „becher“ (ein Handy für alle), own: Texte mit „du“
const GLAS = [[49, 159, 129, 289], [158, 159, 232, 289], [261, 159, 341, 289], [21, 311, 118, 456], [151, 311, 239, 456], [273, 311, 369, 456]];      // Lage im Tischbild, Punkte des 390 breiten Bildes
const WGLUT = [0, 0, .1, .3, .55, .85, 1], OBEN = 31, UNTEN = 77;      // Röte des Tisches je volles Glas; Bierspiegel im großen Glas in Prozent
let wReady = false;
const wLoad = () => { if (wReady) return; wReady = true; for (const n of ['leer', 'voll', 'becher', 'held-leer', 'held-bier', 'held-schaum', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6']) new Image().src = `wuerfel-${n}.webp`; };
const wRules = `<details><summary>So geht’s</summary><ol><li><b>Würfeln:</b> Die Zahl ist dein Glas. Am Anfang sind alle sechs leer.</li>
  <li><b>Leer:</b> Du füllst das Glas auf, dann ist der Nächste dran.</li>
  <li><b>Voll:</b> Du trinkst es aus und würfelst sofort nochmal, bis du ein leeres Glas triffst.</li></ol><p>Jedes Glas, das du austrinkst, ist danach leer. Mit jedem Wurf steigen also deine Chancen. Es geht auch ohne Alkohol.</p></details>`;
const wGlasses = n => n === 1 ? '1 Glas' : `${n} Gläser`;
let tw = null, twRun = 0, twBusy = false, twNext = null, twShake = 0, twTrink = null, twInfo = false, twAt = 0;
const wCount = st => st.full.filter(Boolean).length;
const wLevel = st => { const n = wCount(st); return !n ? 'Alle Gläser sind leer' : n === 6 ? 'Alle Gläser sind voll' : n === 5 ? `Nur noch die ${st.full.indexOf(false) + 1} ist leer` : n === 1 ? 'Ein Glas ist schon voll' : `${n} von 6 Gläsern sind voll`; };
const wPause = ms => new Promise(r => setTimeout(r, calm() ? Math.min(ms, 250) : ms));
const wOn = () => sheet.open && !!$('.tisch', sheet);
const wButton = (t, v) => { const b = $('#w-go'); b.hidden = !t; b.disabled = false; if (t) { b.textContent = t; b.dataset.v = v; } };
function wSize() {
  if (!wOn()) return;
  const t = $('.tisch', sheet), b = t.clientWidth, h = t.clientHeight, u = Math.max(b / 390, h / 844), s = $('.wszene', t);
  s.style.setProperty('--u', `${u}px`); s.style.left = `${(b - 390 * u) / 2}px`; s.style.top = `${Math.min(0, Math.max(h - 844 * u, -70 * u))}px`;
}
addEventListener('resize', wSize);
function wOpen(st) {
  wLoad(); twRun++; twBusy = false; twNext = null; twTrink = null; twInfo = false; twShake = 0; tw = st;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><div class="tisch"><div class="wszene"><img src="wuerfel-leer.webp" alt="">${GLAS.map(() => '<i class="wglas"></i>').join('')}<i class="wring"></i><i class="wstrahl"></i><img class="wwurf" alt="" hidden><img class="wbecher" src="wuerfel-becher.webp" alt=""></div><i class="wglut"></i>
      <header class="wkopf"><h2 id="w-titel" aria-live="polite"></h2><p id="w-unter"></p></header>
      <div class="wfuss"><div class="wrunde"><button data-do="${st.act}" data-v="info" aria-label="Spieler ansehen oder Spiel beenden"></button><span></span></div><p class="err" id="${st.act === 'wurf' ? 'dz-err' : 'ds-err'}" role="alert"></p><p class="err" id="dz-net" hidden>Keine Verbindung.</p><p id="w-note"></p><button class="go" id="w-go" data-do="${st.act}"></button></div>
      <section class="wtrink" hidden><header class="wkopf"><h2 id="w-ttitel"></h2><p id="w-tunter"></p></header><b class="wnr"></b><div class="wheld"><img src="wuerfel-held-leer.webp" alt=""><img class="wbier" src="wuerfel-held-bier.webp" alt=""><img class="wschaum" src="wuerfel-held-schaum.webp" alt=""></div>
        <div class="wfuss"><p class="err" id="w-terr" role="alert"></p><p id="w-zug"></p><button class="go" id="w-halt"></button><button class="link" data-do="${st.act}" data-v="info">Spieler oder Spiel beenden</button></div></section></div>`, `game ${st.act === 'wurf' ? 'dz' : 'ds'}`, 'tisch');
  const s = $('.wszene', sheet);
  s.querySelectorAll('.wglas').forEach((g, i) => { const [l, o, r, u] = GLAS[i]; for (const [k, v] of [['--x', l - 12], ['--y', o - 6], ['--w', r - l + 24], ['--h', u - o + 14]]) g.style.setProperty(k, v); });
  wHold(); wSize(); wPaint();
  if (st.stage === 'voll' && st.mine) wDrink();
}
// Texte und Knöpfe zum aktuellen Stand
function wText() {
  const st = tw, n = st.roll, name = st.name, mine = st.mine;
  const [t, u, b, v] = st.stage === 'leer' ? [`Die ${n} ist leer`, st.own ? 'Auffüllen und weitergeben' : `${name} füllt auf`, `Glas ${n} auffüllen`, 'fill']
    : st.stage === 'voll' ? [`Die ${n} ist voll!`, st.own ? 'Du musst austrinken' : `${name} muss austrinken`, '', '']
    : [st.again ? st.own ? 'Du nochmal!' : `${name}, nochmal!` : st.own ? 'Du bist dran' : `${name} ist dran`, wLevel(st), st.again ? 'Nochmal würfeln' : 'Würfeln', 'roll'];
  $('#w-titel').textContent = t; $('#w-titel').classList.toggle('lang', t.length > 17); $('#w-unter').textContent = u;
  if (mine) wButton(b, v); else wButton(st.skip ? `Ohne ${name} weiter` : '', 'skip');
  $('#w-note').textContent = mine || st.skip ? '' : st.note || '';
  $('.wrunde button', sheet).innerHTML = `${st.ps.slice(0, 3).map(p => mug(p.name)).join('')}<b>${st.ps.length} dabei</b>`;
  $('.wrunde span', sheet).textContent = st.next ? `Danach ${st.next}` : '';
}
function wPaint() {
  const st = tw, up = st.stage === 'wurf';
  sheet.querySelectorAll('.wglas').forEach((g, i) => { g.classList.remove('giesst'); g.classList.toggle('wvoll', st.full[i]); });
  $('.wglut', sheet).style.opacity = WGLUT[wCount(st)]; $('.wstrahl', sheet).className = 'wstrahl';
  const c = $('.wbecher', sheet), w = $('.wwurf', sheet); c.className = `wbecher${up ? '' : ' weg'}`; w.hidden = up; if (!up) w.src = `wuerfel-w${st.roll}.webp`;
  wRing(); wText();
}
function wRing() {
  const r = $('.wring', sheet), st = tw; if (st.stage === 'wurf') { r.className = 'wring'; return; }
  const [l, , e, u] = GLAS[st.roll - 1]; r.style.left = `calc(${(l + e) / 2}*var(--u))`; r.style.top = `calc(${u - 24}*var(--u))`; r.className = `wring an${st.stage === 'voll' ? ' rot' : ''}`;
}
function wShake() { twShake = Date.now(); $('.wbecher', sheet).className = 'wbecher ruettelt'; $('#w-go').disabled = true; TON.play('wuerfeln'); }
// Der Weg vom alten zum neuen Stand. Wer etwas verpasst hat, sieht gleich das Ergebnis.
async function wShow(st) {
  if (!wOn() || !tw || tw.id !== st.id) return wOpen(st);
  if (twBusy) { twNext = st; return; }
  const old = tw, run = twRun, off = () => run !== twRun || !wOn(), one = st.step === old.step + 1, spot = old.roll - 1; tw = st;
  if (st.step === old.step) { if (!twShake) wText(); return; }
  twBusy = true;
  if (twTrink && !(st.mine && (st.stage === 'voll' || twTrink.sent))) { twTrink = null; $('.wtrink', sheet).hidden = true; }
  if (one && old.stage === 'wurf' && st.roll && st.stage !== 'wurf') {
    if (!twShake) wShake();
    await wPause(Math.max(0, 980 - (Date.now() - twShake))); if (off()) return;
    const w = $('.wwurf', sheet); w.src = `wuerfel-w${st.roll}.webp`; w.hidden = false; $('.wbecher', sheet).className = 'wbecher weg';
    await wPause(420); if (off()) return;
    twShake = 0; wRing(); wText(); if (st.stage === 'voll') navigator.vibrate?.(st.mine ? 120 : 0);
    if (st.stage === 'voll' && st.mine) { await wPause(1200); if (off()) return; if (!twNext) wDrink(); }
  } else if (one && old.stage === 'leer' && st.full[spot]) {
    const s = $('.wstrahl', sheet), g = sheet.querySelectorAll('.wglas')[spot], [l, , r, u] = GLAS[spot];
    $('#w-go').disabled = true; s.style.left = `calc(${(l + r) / 2}*var(--u))`; s.style.height = `calc(${u - 30}*var(--u))`; s.className = 'wstrahl an'; g.classList.add('giesst'); g.offsetWidth; g.classList.add('wvoll'); TON.play('einschenken');
    await wPause(1500); if (off()) return; wPaint();
  } else if (one && old.stage === 'voll' && !st.full[spot] && !twTrink) {
    const g = sheet.querySelectorAll('.wglas')[spot]; g.classList.add('giesst'); g.offsetWidth; g.classList.remove('wvoll'); TON.play('schluck');
    await wPause(1200); if (off()) return; wPaint();
  } else { twShake = 0; wPaint(); if (st.stage === 'voll' && st.mine && !twTrink) wDrink(); }
  twBusy = false;
  if (twNext) { const n = twNext; twNext = null; wShow(n); }
}
// Fehlgeschlagen: zurück zum letzten sicheren Stand
function wBack() { if (!wOn()) return; twShake = 0; if (!twBusy) wPaint(); }

// Austrinken: Knopf halten, das Glas läuft leer
function wDrink() {
  twTrink = { n: tw.roll, rest: 1, on: false, sent: false, ok: false }; const t = tw;
  $('.wtrink', sheet).hidden = false; $('.wnr', sheet).textContent = t.roll; wMirror();
  $('#w-ttitel').textContent = t.own ? 'Austrinken!' : `Austrinken, ${t.name}!`; $('#w-ttitel').classList.toggle('lang', !t.own && t.name.length > 8); $('#w-tunter').textContent = `Glas ${t.roll} ist voll`; $('#w-terr').textContent = '';
  $('#w-zug').textContent = t.again ? `Schon Glas Nummer ${t.again + 1} in diesem Zug` : 'Danach würfelst du sofort nochmal'; $('#w-halt').textContent = 'Zum Trinken gedrückt halten'; $('#w-halt').disabled = false;
}
function wMirror(r = twTrink.rest) {
  const s = $('.wschaum', sheet), b = $('.wbier', sheet);
  b.style.clipPath = `inset(${UNTEN - (UNTEN - OBEN) * r}% 0 0)`; b.style.visibility = r > 0 ? '' : 'hidden'; s.style.transform = `translateY(${(UNTEN - OBEN) * (1 - r)}%)`; s.style.opacity = Math.min(1, r * 9);
}
async function wEmpty() {
  const k = twTrink, left = 7 - wCount(tw), b = $('#w-halt'); k.on = false; k.sent = true; b.disabled = true; b.textContent = 'Moment …'; $('#w-terr').textContent = '';
  const ok = await wAct(tw.act, 'drink'); if (twTrink !== k || !wOn()) return;
  k.ok = ok; k.sent = ok; b.disabled = false;
  if (!ok) { $('#w-terr').textContent = ERR.netz; b.textContent = 'Nochmal versuchen'; return; }
  $('#w-ttitel').textContent = 'Leer!'; $('#w-ttitel').classList.remove('lang'); $('#w-tunter').textContent = `Glas ${k.n} ist wieder frei`; $('#w-zug').textContent = `Chance auf ein leeres Glas: ${left} von 6`; b.textContent = 'Nochmal würfeln';
}
function wHold() {
  const b = $('#w-halt'); let last = 0, gulp = 0, down = false;
  const flow = z => {
    const k = twTrink; if (!k?.on || !wOn()) return;
    k.rest = Math.max(0, k.rest - Math.min(50, Math.max(0, z - last)) / 2300); last = z; wMirror();
    if (z - gulp > 430) { gulp = z; TON.play('schluck'); }
    if (k.rest > 0) requestAnimationFrame(flow); else wEmpty();
  };
  const hold = () => { const k = twTrink; down = !!k && k.rest <= 0; if (k && k.rest > 0 && !k.on) { k.on = true; last = performance.now(); gulp = 0; requestAnimationFrame(flow); } };
  b.addEventListener('pointerdown', hold); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') hold(); });
  // Der Finger liegt nach dem letzten Schluck noch auf dem Knopf: Erst ein neuer Tipp würfelt
  b.addEventListener('click', e => { const k = twTrink; if (!k || k.rest > 0 || !(down || (!e.detail && k.ok))) return; down = false; if (!k.sent) return wEmpty(); if (!k.ok) return; twTrink = null; $('.wtrink', sheet).hidden = true; wPaint(); if (tw.mine && tw.stage === 'wurf') wTap(tw.act, 'roll'); });
  $('.wbecher', sheet).addEventListener('click', () => { if (tw.mine && tw.stage === 'wurf' && !twShake && !twBusy) wTap(tw.act, 'roll'); });
}
for (const g of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(g, () => { if (twTrink) twTrink.on = false; });
const wAct = (act, what) => act === 'wurf' ? dzDo(what) : dsDo(what);
async function wTap(act, what) {
  if (Date.now() - twAt < 350 || twBusy) return; twAt = Date.now();
  if (what === 'roll') wShake(); else $('#w-go').disabled = true;
  if (!await wAct(act, what)) wBack();
}
// Wer mitspielt und wie viel getrunken wurde, dazu Aussteigen und Beenden
function wPeople(st, buttons) {
  twInfo = true; twRun++; tw = null; twTrink = null;
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><h2>Am Tisch</h2><div class="list">${st.ps.map(p => `<div class="row"><span class="pers">${mugs(p.name, '', p.chief)}</span><b>${wGlasses(p.n)}</b></div>`).join('')}</div><p class="small dim center">So viele Gläser hat jeder ausgetrunken.</p>
    <div class="foot"><button class="go" data-do="${st.act}" data-v="show">Zurück zum Tisch</button><div class="exit">${buttons}</div></div>${wRules}`, `game ${st.act === 'wurf' ? 'dz' : 'ds'}`, 'filz');
}

// An einem Handy: Es liegt in der Mitte, gewürfelt wird reihum.
let ds = memo('deckel-wuerfel');
const dsKeep = () => memo('deckel-wuerfel', ds), dsOn = () => !!ds;
const dsState = () => ({ id: `ds${ds.id}`, step: ds.step, full: ds.full, stage: ds.stage, roll: ds.roll, again: ds.again, name: ds.names[ds.turn], next: ds.names[(ds.turn + 1) % ds.names.length], mine: true, own: false, act: 'becher', ps: ds.names.map((name, i) => ({ name, n: ds.n[i] })) });
function dsStart(list) { ds = { id: Date.now(), names: list, n: list.map(() => 0), full: Array(6).fill(false), stage: 'wurf', roll: null, again: 0, turn: 0, step: 0 }; setup = null; dsKeep(); wOpen(dsState()); }
async function dsDo(what) {
  const i = ds.roll - 1;
  if (what === 'roll' && ds.stage === 'wurf') { ds.roll = 1 + Math.floor(Math.random() * 6); ds.stage = ds.full[ds.roll - 1] ? 'voll' : 'leer'; }
  else if (what === 'fill' && ds.stage === 'leer') { ds.full = ds.full.with ? ds.full.with(i, true) : ds.full.map((x, k) => k === i || x); ds.turn = (ds.turn + 1) % ds.names.length; ds.stage = 'wurf'; ds.again = 0; }
  else if (what === 'drink' && ds.stage === 'voll') { ds.full = ds.full.map((x, k) => k !== i && x); ds.n[ds.turn]++; ds.again++; ds.stage = 'wurf'; }
  else return false;
  ds.step++; dsKeep(); wShow(dsState()); return true;
}
function dsPlay(what) {
  if (what === 'setup') return play('setup', null, { horse: true, dice: true });
  if (what === 'show') return wOpen(dsState());
  if (what === 'info') return wPeople(dsState(), '<button class="link" data-do="becher" data-v="askstop">Spiel beenden</button>');
  if (what === 'askstop') return ask('Spiel beenden?', 'Die Gläser werden abgeräumt.', 'Beenden', async () => { ds = null; dsKeep(); render(); });
  if (what === 'roll' || what === 'fill') return wTap('becher', what);
}

// Jeder am eigenen Handy: Der Server (update-wuerfel.sql) würfelt und weiß, wer dran ist.
let dz = null, dzFor = '', dzAt = 0, dzOff = 0, dzBusy = false, dzIdle = 0, dzLate = false, dzDrawn = '';
const dzAge = () => dz.age + (Date.now() - dzAt) / 1000, dzSlow = () => late(dzAge(), PATIENCE);
const dzIn = () => dz.players.filter(p => !p.gone), dzMe = () => dzIn().find(p => p.id === S.me);
const dzOn = () => dz && dzFor === token() && dz.phase !== 'aus' && dzIn().length > 0 && dzAge() < 1800;
const dzOpen = () => sheet.open && sheet.classList.contains('dz');
const dzLead = () => dzMe() && (dz.host === S.me || dzSlow() > 1);
function dzState() {
  const ps = dzIn(), i = ps.findIndex(p => p.id === dz.turn), next = ps[(i + 1) % ps.length]?.id, mine = dz.turn === S.me, name = nameOf(dz.turn);
  return { id: `dz${dzFor}`, step: dz.step, full: dz.full, stage: dz.stage, roll: dz.roll, again: dz.again, name, next: next === S.me ? 'du' : nameOf(next), mine, own: mine, act: 'wurf', skip: !mine && dzSlow() > 0 && dzLead(),
    note: dzMe() ? `Wartet auf ${name}` : 'Du schaust zu', ps: ps.map(p => ({ name: nameOf(p.id), n: p.n, chief: p.id === dz.host })) };
}
function dzTake(d) {
  if (!d || (dzFor === token() && dz && d.v < dz.v)) return;          // eine ältere Antwort kam später an
  const was = dzOn(), old = dz && dzFor === token() ? dz : null;
  dz = d; dzFor = token(); dzAt = Date.now(); dzOff = 0;
  if (old?.v === d.v) return;
  if (dzOpen()) dzDraw(); else if (S && !adding && (tab === 'spiele' || was !== dzOn())) render();
}
const dzTable = () => dz.phase === 'spiel' && !twInfo;
// Der Tisch wird nie neu aufgebaut, nur die anderen Seiten warten, bis der Finger weg ist
const dzDraw = () => { if (dzTable()) showDz(); else if (pressed) dzLate = true; else showDz(); };
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, () => setTimeout(() => { if (dzLate && dzOpen()) showDz(); dzLate = false; }, 70));
async function dzPoll() {
  const t = token(); if (!t || !S || document.hidden || dzBusy || Date.now() < dzOff) return;
  dzBusy = true;
  try { const d = await api('dice', { p_token: t, p_v: dz && dzFor === t ? dz.v : -1 }); if (t === token() && S) dzTake(d); dzLost(false); }
  catch (e) { if (e.message === 'fehlt') dzOff = Date.now() + 60000; dzLost(e.message === 'netz'); }
  finally { dzBusy = false; }
  if (dzOpen() && dzIdle !== dzSlow()) dzDraw();
}
const dzLost = v => { const e = $('#dz-net'); if (e) e.hidden = !v; };
setInterval(() => dzOpen() && dzPoll(), 1000); setInterval(() => dzOpen() || !einzeln || dzPoll(), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (dzOpen() || einzeln)) dzPoll(); });
async function dzDo(what) {
  if (!wOn()) sheet.querySelectorAll('.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
  const t = token(), v = dz?.v, step = dz?.step ?? null;
  try { const d = await api('dice_do', { p_token: t, p_do: what, p_step: step }); if (t === token() && S) dzTake(d); $('#dz-err')?.replaceChildren(); }
  catch (e) { const m = say(e); if (dzOpen()) { if (!wOn()) showDz(); if ($('#dz-err')) $('#dz-err').textContent = m; } else if ($('#dz-choose')) { dzChoose(); $('#dz-choose').textContent = m; } else toast(m); return false; }
  if (dzOpen() && dz.v === v) showDz();
  return true;
}
function dzChoose() {
  wLoad();
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><h2>Würfelspiel</h2><p class="dim">Sechs Gläser, ein Würfel. Leere Gläser füllst du auf, volle trinkst du aus.</p>
    <button class="mode" data-do="becher" data-v="setup">${PHONE}<b>An einem Handy</b><span>Es liegt in der Mitte und ihr würfelt reihum. Es können auch Leute ohne die App mitspielen.</span></button>
    <button class="mode" data-do="wurf" data-v="open">${PHONES}<b>Jeder an seinem Handy</b><span>Jeder würfelt in der eigenen App, und alle sehen denselben Tisch live.</span></button>
    <p class="err" id="dz-choose" role="alert"></p>${wRules}`, 'game choose', 'filz');
}
function dzCard() {
  const on = dzOn(), mine = on && dzMe(), n = on ? dzIn().length : 0, B = (cls, act, v, t) => `<button class="${cls}" data-do="${act}" data-v="${v}">${t}</button>`;
  return poster('p-dice', 'wuerfel', 'Würfel&shy;spiel', 'Ab 2 Leuten', on && doing(nameOf(dz.host), n, dz.phase === 'lobby'),
    on ? B('go', 'wurf', mine ? 'show' : 'join', mine ? 'Weiterspielen' : 'Mitspielen') + B('link', 'becher', dsOn() ? 'show' : 'setup', dsOn() ? 'An diesem Handy weiterspielen' : 'An einem Handy spielen')
      : dsOn() ? B('go', 'becher', 'show', 'Weiterspielen') + B('link', 'wurf', 'choose', 'Neues Spiel') : B('go', 'wurf', 'choose', 'Spielen'));
}
const dzJoin = () => dzIn().length < 20 ? '<button class="go" data-do="wurf" data-v="join">Mitspielen</button>' : `<p class="dim center">${ERR.liar_voll}</p>`;
const dzExit = () => { const stop = S.admin || dz.host === S.me; return `${dzMe() ? '<button class="link" data-do="wurf" data-v="askleave">Aussteigen</button>' : ''}${stop ? '<button class="link" data-do="wurf" data-v="askstop">Für alle beenden</button>' : ''}`; };
const DZVIEW = {
  lobby() {
    const ps = dzIn(), me = dzMe();
    return `<h2>Würfelspiel</h2><p class="dim">Alle öffnen die App, gehen auf „Spiele“ und tippen bei „Würfelspiel“ auf „Mitspielen“.</p><h3>Dabei</h3><div class="who-list">${ps.map(p => `<div>${mugs(nameOf(p.id), '', p.id === dz.host)}</div>`).join('')}</div>
      <div class="foot">${!me ? dzJoin() : ps.length < 2 ? '<button class="go" disabled>Noch jemand muss mitspielen</button>' : dzLead() ? `<button class="go" data-do="wurf" data-v="start">Mit ${ps.length} Leuten starten</button>` : `<p class="dim center">${esc(nameOf(dz.host))} ist Admin und startet das Spiel.</p>`}${chiefNote(me && dz.host === S.me)}</div>${wRules}`;
  },
  aus: () => '<h2>Würfelspiel</h2><div class="mid"><img class="wmid" src="wuerfel-w6.webp" alt=""><p>Gerade läuft kein Spiel.</p></div><button class="go" data-do="wurf" data-v="open">Neues Spiel</button>',
};
function showDz() {
  dzIdle = dzSlow();
  if (dzTable()) return wShow(dzState());
  if (dz.phase === 'spiel') { const y = sheet.scrollTop; wPeople(dzState(), dzExit()); if (!dzMe()) $('.foot', sheet).insertAdjacentHTML('afterbegin', dzJoin()); sheet.insertAdjacentHTML('beforeend', '<p class="err" id="dz-err" role="alert"></p>'); sheet.scrollTop = y; return; }
  const y = sheet.scrollTop, top = !dzOpen() || dzDrawn !== dz.phase; dzDrawn = dz.phase; twInfo = false; twRun++; tw = null; twTrink = null; wLoad();
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${DZVIEW[dz.phase]()}<div class="foot"><p class="err" id="dz-err" role="alert"></p><p class="err" id="dz-net" hidden>Keine Verbindung. Das Spiel läuft weiter, sobald du wieder Netz hast.</p>${dz.phase === 'lobby' ? `<div class="exit">${dzExit()}</div>` : ''}</div>`, 'game dz', 'filz');
  if (!top) sheet.scrollTop = y;
}
async function dzPlay(what, b) {
  if (what === 'choose') return dzChoose();
  if (what === 'show') { twInfo = false; return showDz(); }
  if (what === 'info') { twInfo = true; return showDz(); }
  if (what === 'askleave' || what === 'askstop') {
    const all = what === 'askstop';
    return ask(all ? 'Spiel für alle beenden?' : 'Aussteigen?', all ? 'Danach kann ein neues Spiel gestartet werden.' : 'Die anderen spielen ohne dich weiter. Du kannst später wieder einsteigen.', all ? 'Beenden' : 'Aussteigen', async () => {
      dzTake(await api('dice_do', { p_token: token(), p_do: all ? 'stop' : 'leave' })); });
  }
  if ((what === 'open' || what === 'join') && !dzOpen()) { twInfo = false; b.disabled = true; if (await dzDo(what)) showDz(); else { dzOff = 0; dzPoll(); render(); } return; }
  if (what === 'join') twInfo = false;
  if (wOn()) return wTap('wurf', what);
  await dzDo(what);
}
sheet.addEventListener('close', () => { if (!/\bd[sz]\b/.test(sheet.className)) return; twRun++; tw = null; twTrink = null; twInfo = false; twBusy = false; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele: Bieramide ----------
// Jeder am eigenen Handy. Der Server (update-bieramide.sql) mischt, deckt auf und zählt. Jeder behält seine 4 Karten bis zum Schluss.
const PYROW = [1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5];       // Reihe der n-ten Karte, zugleich die Schlucke. 1 und 3 trinken, 2 und 4 verteilen, 5 exen
const PYNAME = [['1. Reihe', '1 trinken'], ['2. Reihe', '2 verteilen'], ['3. Reihe', '3 trinken'], ['4. Reihe', '4 verteilen'], ['Spitze', 'Glas exen']];
// Lage der Glasstufen in bieramide-leer.webp und -voll.webp. Einheit ist eine Kartenbreite, das Bild ist 6,6 breit und 9,2 hoch. r zählt ab 0.
const pyY = v => (8.35 - v) / 9.2 * 100, pyX = x => (x + 3.3) / 6.6 * 100, pyLow = r => -.751 + 1.6 * r, pyHalf = r => ((5 - r) * 1.1 + .26) / 2, pyBack = r => (r + 1) * 1.458 + (2.9 - .55 * r) * .259 + .29;
const PYWAIT = 2500, PYFLIP = 800;        // so lange ist Weiter gesperrt, so lange dauert das Umdrehen
let py = null, pyFor = '', pyAt = 0, pyOff = 0, pyBusy = false, pyIdle = 0, pyLate = false, pyDrawn = '', pyInfo = false, pySeen = null, pyStepAt = 0, pyTimer = 0, pyDrink = null, pySplit = { step: -1, n: {} }, pyReady = false;
const pyAge = () => py.age + (Date.now() - pyAt) / 1000, pySlow = () => late(pyAge(), PATIENCE);
const pyIn = () => py.players.filter(p => !p.gone), pyMe = () => pyIn().find(p => p.id === S.me);
const pyOn = () => py && pyFor === token() && !['aus', 'ende'].includes(py.phase) && pyIn().length > 0 && pyAge() < 1800;
const pyOpen = () => sheet.open && sheet.classList.contains('py');
const pyLead = () => pyMe() && (py.host === S.me || pySlow() > 1);
const pyTable = () => py.phase === 'spiel' && !pyInfo;
const pyLoad = () => { if (pyReady) return; pyReady = true; for (const n of ['bieramide-leer', 'bieramide-voll', 'bieramide-schaum', 'bieramide-sand', 'wuerfel-held-leer', 'wuerfel-held-bier', 'wuerfel-held-schaum']) new Image().src = `${n}.webp`; };
function pyTake(d) {
  if (!d || (pyFor === token() && py && d.v < py.v)) return;          // eine ältere Antwort kam später an
  const was = pyOn(), old = py && pyFor === token() ? py : null;
  py = d; pyFor = token(); pyAt = Date.now(); pyOff = 0;
  if (old?.v === d.v) return;
  if (old?.step !== d.step) pyStepAt = Date.now();
  if (pyOpen()) { pyDraw(); if (old?.phase === 'spiel' && d.phase === 'ende' && pyMe() && !calm()) confetti(sheet); }
  else if (S && !adding && (tab === 'spiele' || was !== pyOn())) render();
}
const pyDraw = () => { if (pressed) pyLate = true; else showPy(); };
for (const g of ['pointerup', 'pointercancel']) document.addEventListener(g, () => setTimeout(() => { if (pyLate && pyOpen()) showPy(); pyLate = false; }, 70));
async function pyPoll() {
  const t = token(); if (!t || !S || document.hidden || pyBusy || Date.now() < pyOff) return;
  pyBusy = true;
  try { const d = await api('pyra', { p_token: t, p_v: py && pyFor === t ? py.v : -1 }); if (t === token() && S) pyTake(d); pyLost(false); }
  catch (e) { if (e.message === 'fehlt') pyOff = Date.now() + 60000; pyLost(e.message === 'netz'); }
  finally { pyBusy = false; }
  if (pyOpen() && py && pyIdle !== pySlow()) pyDraw();
}
const pyLost = v => { const e = $('#py-net'); if (e) e.hidden = !v; };
setInterval(() => pyOpen() && pyPoll(), 1200); setInterval(() => pyOpen() || !einzeln || pyPoll(), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && (pyOpen() || einzeln)) pyPoll(); });
async function pyDo(what, arg) {
  sheet.querySelectorAll(pyScene() ? '.ptun button' : '.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
  const t = token(), v = py?.v;
  try { const d = await api('pyra_do', { p_token: t, p_do: what, p_arg: arg ?? null, p_step: py?.step ?? null }); if (t === token() && S) pyTake(d); $('#py-err')?.replaceChildren(); }
  catch (e) { const m = say(e); if (pyOpen()) { showPy(true); if ($('#py-err')) $('#py-err').textContent = m; } else toast(m); return false; }
  if (pyOpen() && py.v === v) showPy(true);
  return true;
}
function pyCard() {
  const on = pyOn(), mine = on && pyMe(), n = on ? pyIn().length : 0, lobby = on && py.phase === 'lobby';
  return poster('p-pyra', 'bieramide', 'Bieramide', 'Ab 3 Leuten', on && doing(nameOf(py.host), n, lobby),
    `<button class="go" data-do="pyra" data-v="${on && (mine || !lobby) ? 'show' : on ? 'join' : 'open'}">${!on ? 'Spielen' : mine ? 'Weiterspielen' : lobby ? 'Mitspielen' : 'Zuschauen'}</button>`);
}
const pyRules = `<details><summary>So geht’s</summary><ol>
  <li><b>Karten:</b> Jeder bekommt 4 Karten und behält sie bis zum Schluss. Dieselbe Karte kann dich also mehrmals treffen.</li>
  <li><b>Aufdecken:</b> 15 Karten, einzeln von unten nach oben. Hast du den gleichen Wert, passiert etwas. 1. Reihe: 1 trinken. 2. Reihe: 2 verteilen. 3. Reihe: 3 trinken. 4. Reihe: 4 verteilen. Spitze: Glas exen.</li>
  <li><b>Doppelt:</b> Hast du den Wert zweimal, zählt er auch doppelt, nur geext wird höchstens einmal. Beim Verteilen darfst du aufteilen.</li></ol>
  <p>Gespielt wird mit 7 bis Ass. Ab 5 Leuten kommen zwei Kartenspiele zusammen. Es geht auch ohne Alkohol.</p></details>`;
const pyExit = () => `<div class="exit">${pyMe() ? '<button class="link" data-do="pyra" data-v="askleave">Aussteigen</button>' : ''}${S.admin || py.host === S.me ? '<button class="link" data-do="pyra" data-v="askstop">Für alle beenden</button>' : ''}</div>`;
const pyList = () => `<div class="list">${[...py.players].filter(p => !p.gone || p.drunk || p.given).sort((a, b) => !!b.ex - !!a.ex || b.drunk - a.drunk).map(p => `<div class="row"><span class="pers">${disc(who1(p.id))}<span>${esc(nameOf(p.id))}${chief(p.id === py.host)}<small class="pgab">${p.given} verteilt${p.ex ? ', Glas geext' : ''}</small></span></span><b>${sips(p.drunk)}</b></div>`).join('')}</div>`;
const PYVIEW = {
  lobby() {
    const ps = pyIn(), n = ps.length, me = pyMe();
    return `<h2>Bieramide</h2><p class="dim">Alle öffnen die App, gehen auf „Spiele“ und tippen bei „Bieramide“ auf „Mitspielen“.</p><h3>Dabei</h3><div class="who-list">${ps.map(p => `<div>${mugs(nameOf(p.id), '', p.id === py.host)}</div>`).join('')}</div>
      <div class="foot">${!me ? n < 12 ? '<button class="go" data-do="pyra" data-v="join">Mitspielen</button>' : `<p class="dim center">${ERR.bus_voll}</p>`
        : n < 3 ? `<button class="go" disabled>Noch ${3 - n} ${n === 2 ? 'Person fehlt' : 'Leute fehlen'}</button>`
        : pyLead() ? `<button class="go" data-do="pyra" data-v="start">Mit ${n} Leuten starten</button>` : `<p class="dim center">${esc(nameOf(py.host))} ist Admin und startet das Spiel.</p>`}${chiefNote(me && py.host === S.me)}</div>${pyRules}${pyExit()}`;
  },
  spiel: () => `<h2>An der Bieramide</h2>${pyList()}<div class="foot"><button class="go" data-do="pyra" data-v="show">Zurück zum Spiel</button>${pyExit()}</div>${pyRules}`,
  ende: () => `<div class="center stack"><img class="pvoll" src="bieramide-voll.webp" alt=""><h2 class="huge">Die Bieramide ist voll</h2></div>${pyList()}<p class="small dim center">Die Schlucke zählen nicht für die Rangliste.</p><button class="go" data-do="pyra" data-v="open">Neues Spiel</button>`,
  aus: () => '<h2>Bieramide</h2><div class="mid"><img class="pvoll" src="bieramide-voll.webp" alt=""><p>Gerade läuft kein Spiel.</p></div><button class="go" data-do="pyra" data-v="open">Neues Spiel</button>',
};
function showPy(force) {
  pyIdle = pySlow();
  if (pyTable()) return pyPaint(force);
  const y = sheet.scrollTop, key = `${py.phase}|${pyInfo}`, top = !pyOpen() || pyDrawn !== key; pyLeave(); pyDrawn = key; pyLoad();
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button>${PYVIEW[py.phase]()}<p class="err" id="py-err" role="alert"></p><p class="err" id="py-net" hidden>Keine Verbindung. Das Spiel läuft weiter, sobald du wieder Netz hast.</p>`, 'game py', 'wueste');
  if (!top) sheet.scrollTop = y;
}

// Das Spielfeld wird einmal aufgebaut und dann nur noch verändert, sonst würden Bier und Karten springen
const pyScene = () => sheet.open && $('.pfeld', sheet);
const pyLeave = () => { clearTimeout(pyTimer); pySeen = null; pyDrink = null; };
function pyLevel(n) {                      // n Karten sind offen: So hoch steht das Bier, volle Stufen haben Schaum
  let r = 0, m = n; while (r < 5 && m >= 5 - r) m -= 5 - r++;
  const b = $('.pbier', sheet), k = $('.pkante', sheet);
  if (r === 5) { b.style.clipPath = 'polygon(0% 100%,0% 0%,0% 0%,0% 0%,100% 0%,100% 0%,100% 0%,100% 100%)'; k.style.opacity = 0; return; }
  const side = r ? pyY(pyBack(r - 1)) : 100, l = pyX(-pyHalf(r) - .02), e = pyX(pyHalf(r) + .02), y = m ? pyY(pyLow(r) + .12 + 1.2 * m / (5 - r)) : r ? pyY(pyLow(r) + .3) : 100;
  b.style.clipPath = `polygon(0% 100%,0% ${side}%,${l}% ${side}%,${l}% ${y}%,${e}% ${y}%,${e}% ${side}%,100% ${side}%,100% 100%)`;
  k.style.left = `${pyX(-pyHalf(r) + .06)}%`; k.style.width = `${(2 * pyHalf(r) - .12) / 6.6 * 100}%`; k.style.top = `${y}%`; k.style.opacity = m ? 1 : 0;
}
function pyBuild() {
  pyLoad(); pyLeave(); pyDrawn = '';
  open(`<button class="shut" data-do="close" aria-label="Schließen">${CROSS}</button><div class="pfeld"><i class="psonne"></i><i class="psand"></i>
      <div class="pbau"><i class="pschatten"></i><img src="bieramide-leer.webp" alt=""><img class="pbier" src="bieramide-voll.webp" alt=""><i class="pkante"></i>${PYROW.map(r => `<div class="pk${r === 5 ? ' pex' : r % 2 ? '' : ' pgibt'}"><div class="pdreh"><span class="card prueck" role="img" aria-label="Verdeckt, ${PYNAME[r - 1].join(', ')}"><i>${r === 5 ? 'EX' : r}</i></span></div></div>`).join('')}</div>
      <header class="pkopf"><h2></h2><p></p><button data-do="pyra" data-v="info" aria-label="Spieler ansehen oder Spiel beenden"></button></header>
      <footer class="pfuss"><p class="err" id="py-err" role="alert"></p><p class="err" id="py-net" hidden>Keine Verbindung.</p><div class="ptafel" aria-live="polite"><h3></h3><p></p></div><div class="phand" aria-label="Deine Karten"></div><div class="ptun"></div></footer>
      <section class="wtrink pexen" hidden><header class="wkopf"><h2></h2><p></p></header><div class="wheld"><img src="wuerfel-held-leer.webp" alt=""><img class="wbier" src="wuerfel-held-bier.webp" alt=""><img class="wschaum" src="wuerfel-held-schaum.webp" alt=""></div>
        <div class="wfuss"><p class="err" role="alert"></p><button class="go" id="py-halt"></button><button class="link" data-do="pyra" data-v="info">Spieler oder Spiel beenden</button></div></section></div>`, 'game py', 'bieramide');
  let i = 0; for (let r = 0; r < 5; r++) for (let j = 0; j < 5 - r; j++) { const k = sheet.querySelectorAll('.pk')[i++]; k.style.left = `${pyX((j - (4 - r) / 2) * 1.1 - .5)}%`; k.style.top = `${pyY(pyLow(r) + 1.43)}%`; }
  pyHold();
}
// Eine Karte umdrehen: Die Vorderseite kommt erst jetzt ins Bild
function pyFlip(i) { const k = sheet.querySelectorAll('.pk')[i]; if (k.classList.contains('poffen')) return; k.firstChild.insertAdjacentHTML('afterbegin', card(py.cards[i])); k.offsetWidth; k.classList.add('poffen'); }
function pyPaint(force) {
  const n = py.shown, first = !pyScene() || !pySeen || pySeen.id !== pyFor || n < pySeen.n, fresh = first && !n;
  if (first) pyBuild();
  const f = $('.pfeld', sheet), one = !first && n === pySeen.n + 1, now = Date.now();
  if (first || n !== pySeen.n) {
    if (!one) f.classList.add('pstill');
    for (let i = 0; i < n; i++) pyFlip(i);
    sheet.querySelectorAll('.pk').forEach((k, i) => k.classList.toggle('pjetzt', i === n - 1)); pyLevel(n);
    if (one) TON.play('einschenken'); else { f.offsetWidth; f.classList.remove('pstill'); }
    pySeen = { id: pyFor, n, until: one && !calm() ? now + PYFLIP : 0, text: '', mine: '' };
  }
  const [t, u] = PYNAME[(PYROW[n - 1] || 1) - 1], h = $('.pkopf', sheet); h.children[0].textContent = t; h.children[1].textContent = u; h.children[2].textContent = `${pyIn().length} dabei`;
  clearTimeout(pyTimer);
  if (now < pySeen.until) { $('.ptun', sheet).replaceChildren(); pySeen.tun = ''; pyCards(false); pyTimer = setTimeout(() => pyScene() && py.phase === 'spiel' && pyDraw(), pySeen.until - now + 20); return; }
  pyPanel(); pyCards(true, fresh); pyButtons(force);
  const me = pyMe();
  if (me?.ex === false && !pyDrink) { if (first || pySeen.ex) pyExen(); else { pySeen.ex = true; pyTimer = setTimeout(() => pyScene() && pyDraw(), 1300); } }
  else if (pyDrink && !pyDrink.sent && me?.ex !== false) { pyDrink = null; $('.pexen', sheet).hidden = true; }
}
const pyNames = ps => { const a = ps.map(p => p.id === S.me ? 'du' : nameOf(p.id)); return names(a.length > 3 ? [...a.slice(0, 2), `${a.length - 2} andere`] : a); };
const pyDoes = (ps, one, more) => ps.length > 1 ? `${ps.length} Leute ${more}` : `${nameOf(ps[0].id)} ${one}`;
// „2 von Leo, 1 von Paul“, bei vielen Leuten nur noch die Zahl, sonst passt es nicht auf die Tafel
const pyFrom = l => { const m = {}; for (const x of l) m[x.from] = (m[x.from] || 0) + x.s; const a = Object.entries(m); return a.length > 3 ? `von ${a.length} Leuten` : a.map(([id, s]) => `${s} von ${nameOf(id)}`).join(', '); };
const pyEach = a => a.length > 4 ? `${a.slice(0, 3).map(([id, s]) => `${nameOf(id)} ${s}`).join(', ')} und ${a.length - 3} andere` : a.map(([id, s]) => `${nameOf(id)} ${s}`).join(', ');
const pyTo = l => { const m = {}; for (const x of l) m[x.to] = (m[x.to] || 0) + x.s; return pyEach(Object.entries(m)); };
const pyShare = () => { if (pySplit.step !== py.step) pySplit = { step: py.step, n: {} }; for (const id in pySplit.n) if (!pyIn().some(p => p.id === id)) delete pySplit.n[id]; return pySplit.n; };
const pyLeft = () => pyMe().owes - Object.values(pyShare()).reduce((a, x) => a + x, 0);
// Überschrift, Text und Farbe der Tafel: Was heißt die offene Karte für mich?
function pyText() {
  const me = pyMe(), n = py.shown, c = py.cards[n - 1], r = PYROW[n - 1], have = n && HAVE[c % 8], hit = pyIn().filter(p => p.hits && p.id !== S.me), now = py.log.filter(x => x.k === py.step), mine = now.filter(x => x.to === S.me);
  if (!n) return me ? ['Deine 4 Karten', 'Sie bleiben bis zum Schluss. Rot heißt trinken, Blau verteilen.', ''] : ['Gleich geht es los', 'Rot heißt trinken, Blau heißt verteilen.', ''];
  const old = me && py.log.filter(x => x.to === S.me && x.k === py.step - 1), missed = old?.length ? `Eben für dich: ${sips(old.reduce((a, x) => a + x.s, 0))}` : '', nobody = [`Niemand hat ${have}`, missed || 'Glück gehabt.', ''];
  if (r === 5) return me?.ex === false ? ['Du musst exen!', hit.length ? `${pyNames(hit)} auch` : `Du hast ${have}`, 'trink'] : me?.ex ? ['Respekt!', 'Dein Glas ist leer.', '']
    : hit.length ? [`${pyDoes(hit, 'muss', 'müssen')} exen!`, missed || (hit.length > 1 ? pyNames(hit) : `${nameOf(hit[0].id)} hat ${have}`), 'trink'] : ['Niemand muss exen', missed || `Niemand hat ${have}.`, ''];
  if (r % 2) {
    const all = pyEach(hit.map(p => [p.id, p.hits * r]));
    return me?.hits ? [`Trink ${sips(me.hits * r)}`, `Du hast ${have}${['', '', ' zweimal', ' dreimal', ' viermal'][me.hits]}`, 'trink'] : hit.length ? [pyDoes(hit, 'trinkt', 'trinken'), missed || (hit.length > 1 ? all : `${sips(hit[0].hits * r)}`), ''] : nobody;
  }
  if (me?.owes) { const left = pyLeft(); return [`Verteile ${sips(me.owes)}`, left === me.owes ? 'Tippe an, wer trinken soll. Du darfst aufteilen.' : `Noch ${left} übrig`, 'gib']; }
  if (mine.length) return [`Trink ${sips(mine.reduce((a, x) => a + x.s, 0))}`, pyFrom(mine), 'trink'];
  const busy = hit.filter(p => p.owes);
  if (busy.length) return [pyDoes(busy, 'verteilt', 'verteilen'), busy.length > 1 ? pyNames(busy) : me ? 'Vielleicht trifft es dich.' : 'Mal sehen, wen es trifft.', ''];
  return now.length ? ['Verteilt!', `Es trinken: ${pyTo(now)}`, ''] : hit.length || me?.hits ? ['Nichts verteilt', 'Die Schlucke sind verfallen.', ''] : nobody;
}
function pyPanel() {
  const [t, u, cls] = pyText(), b = $('.ptafel', sheet), key = `${py.step}|${t}|${cls}`; b.children[0].textContent = t; b.children[0].classList.toggle('lang', t.length > 18); b.children[1].textContent = u;
  if (key === pySeen.text) return;
  const drink = cls === 'trink' && /^(Trink|Du)/.test(t); if (pySeen.text !== '' || py.shown) { if (drink) { TON.play('schluck'); navigator.vibrate?.(120); } }
  pySeen.text = key; b.className = 'ptafel'; b.offsetWidth; b.className = `ptafel pneu${cls ? ` p${cls}` : ''}`;
}
function pyCards(hits, deal) {
  const c = py.cards[py.shown - 1], e = $('.phand', sheet), give = PYROW[py.shown - 1] % 2 === 0, html = pyMe() ? py.hand.map(x => card(x, hits && c != null && x % 8 === c % 8 ? `ptreff${give ? ' blau' : ''}` : deal ? 'pneu' : '')).join('') : '<p>Du schaust zu</p>';
  if (html !== pySeen.mine) { pySeen.mine = html; e.innerHTML = html; }
}
function pyButtons(force) {
  const me = pyMe(), e = $('.ptun', sheet), open = pyIn().filter(p => p.owes > 0 || p.ex === false), wait = PYWAIT - (Date.now() - pyStepAt), note = t => `<p>${t}</p>`, go = (v, t, off) => `<button class="go" data-do="pyra" data-v="${v}" ${off ? 'disabled' : ''}>${t}</button>`;
  let html;
  if (me?.owes) { const n = pyShare(); html = pyIn().filter(p => p.id !== S.me).map(p => `<button class="pwer" data-do="pyra" data-v="add" data-n="${esc(p.id)}" aria-label="${esc(nameOf(p.id))}, ${sips(n[p.id] || 0)}">${disc(who1(p.id))}<span>${esc(nameOf(p.id))}</span>${n[p.id] ? `<em>${n[p.id]}</em>` : ''}</button>`).join(''); }
  else if (me?.ex === false) html = go('drink', 'Exen');
  else if (open.length) html = pyLead() && pySlow() ? go('next', 'Ohne Warten weiter') : note(`Wartet auf ${esc(pyNames(open))}`);
  else if (pyLead()) { html = go('next', !py.shown ? 'Erste Karte aufdecken' : py.shown < 14 ? 'Nächste Karte' : py.shown === 14 ? 'Spitze aufdecken' : 'Zum Ergebnis', wait > 0); if (wait > 0) pyTimer = setTimeout(() => pyScene() && pyDraw(), wait + 20); }
  else html = note(`${esc(nameOf(py.host))} ${py.shown < 15 ? 'deckt gleich auf' : 'macht gleich weiter'}`);
  if (!force && html === pySeen.tun) return;
  const x = e.scrollLeft; pySeen.tun = html; e.innerHTML = html; e.scrollLeft = x; e.classList.toggle('pviele', !!me?.owes && pyIn().length > 4);
}
// Exen: Knopf halten, bis das große Glas leer ist
function pyExen() {
  pyDrink = { rest: 1, on: false, sent: false, ok: false }; const s = $('.pexen', sheet); s.hidden = false; wMirror(1);
  $('h2', s).textContent = `Ex oder nie, ${nameOf(S.me)}!`; $('h2', s).classList.toggle('lang', nameOf(S.me).length > 8); $('header p', s).textContent = `Du hast ${HAVE[py.cards[14] % 8]} an der Spitze`; $('.err', s).textContent = '';
  $('#py-halt').textContent = 'Zum Exen gedrückt halten'; $('#py-halt').disabled = false; TON.play('zischen');
}
async function pyEmpty() {
  const k = pyDrink, b = $('#py-halt'), s = $('.pexen', sheet); k.on = false; k.sent = true; b.disabled = true; b.textContent = 'Moment …'; $('.err', s).textContent = '';
  const ok = await pyDo('ex'); if (pyDrink !== k || !pyScene()) return;
  k.ok = ok; k.sent = ok; b.disabled = false;
  if (!ok) { $('.err', s).textContent = ERR.netz; b.textContent = 'Nochmal versuchen'; return; }
  $('h2', s).textContent = 'Leer!'; $('h2', s).classList.remove('lang'); $('header p', s).textContent = 'Respekt.'; b.textContent = 'Weiter';
}
function pyHold() {
  const b = $('#py-halt'); let last = 0, gulp = 0, down = false;
  const flow = z => {
    const k = pyDrink; if (!k?.on || !pyScene()) return;
    k.rest = Math.max(0, k.rest - Math.min(50, Math.max(0, z - last)) / 2600); last = z; wMirror(k.rest);
    if (z - gulp > 430) { gulp = z; TON.play('schluck'); }
    if (k.rest > 0) requestAnimationFrame(flow); else pyEmpty();
  };
  const hold = () => { const k = pyDrink; down = !!k && k.rest <= 0; if (k && k.rest > 0 && !k.on) { k.on = true; last = performance.now(); gulp = 0; requestAnimationFrame(flow); } };
  b.addEventListener('pointerdown', hold); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') hold(); });
  // Der Finger liegt nach dem letzten Schluck noch auf dem Knopf: Erst ein neuer Tipp geht weiter
  b.addEventListener('click', e => { const k = pyDrink; if (!k || k.rest > 0 || !(down || (!e.detail && k.ok))) return; down = false; if (!k.sent) return pyEmpty(); if (!k.ok) return; pyDrink = null; $('.pexen', sheet).hidden = true; showPy(); });
}
for (const g of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(g, () => { if (pyDrink) pyDrink.on = false; });
async function pyPlay(what, b) {
  if (what === 'show') { pyInfo = false; return showPy(); }
  if (what === 'info') { pyInfo = true; return showPy(); }
  if (what === 'drink') return pyDrink || pyMe()?.ex !== false ? undefined : pyExen();
  if (what === 'askleave' || what === 'askstop') {
    const all = what === 'askstop'; pyInfo = false;
    return ask(all ? 'Spiel für alle beenden?' : 'Aussteigen?', all ? 'Danach kann ein neues Spiel gestartet werden.' : 'Die anderen spielen ohne dich weiter.', all ? 'Beenden' : 'Aussteigen', async () => {
      pyTake(await api('pyra_do', { p_token: token(), p_do: all ? 'stop' : 'leave' })); });
  }
  if ((what === 'open' || what === 'join') && !pyOpen()) { pyInfo = false; b.disabled = true; if (await pyDo(what)) showPy(); else { pyOff = 0; pyPoll(); render(); } return; }
  if (what === 'add') {                    // jeder Tipp ein Schluck, nach dem letzten geht es an den Server
    if (!pyMe()?.owes || pyLeft() < 1) return; const n = pyShare(), id = b.dataset.n; n[id] = (n[id] || 0) + 1; TON.play('schluck'); pyPanel(); pyButtons();
    if (!pyLeft() && !await pyDo('give', JSON.stringify(n))) { pySplit.n = {}; if (pyScene()) { pyPanel(); pyButtons(true); } }
    return;
  }
  if (what === 'open' || what === 'start') pyInfo = false;
  await pyDo(what);
}
sheet.addEventListener('close', () => { if (!sheet.classList.contains('py')) return; pyLeave(); pyInfo = false; pyDrawn = ''; sheet.className = ''; sheet.innerHTML = ''; if (S && tab === 'spiele') render(); });

// ---------- Spiele nachladen ----------
// Die großen Spiele stehen in index.html als <link rel="teil"> und kommen erst, wenn jemand den Spiele-Tab oder eins davon öffnet. Dann startet die App schneller.
// sw.js legt sie trotzdem gleich mit aufs Handy, deshalb gehen sie auch ohne Empfang.
const teile = {};
const teilDa = n => teile[n] ||= new Promise((ja, nein) => {
  const s = document.createElement('script'); s.src = $(`link[data-teil="${n}"]`).getAttribute('href'); s.async = false;      // in dieser Reihenfolge ausführen
  s.onload = ja; s.onerror = () => { s.remove(); delete teile[n]; nein(new Error('netz')); }; document.head.append(s);
});
const teileVor = () => document.querySelectorAll('link[data-teil]').forEach(l => teilDa(l.dataset.teil).catch(() => {}));      // im Spiele-Tab schon mal holen
function mit(namen, spielen) {
  let da = false, laeuft = false;
  return async (v, b) => {
    if (!da) {
      if (laeuft) return; laeuft = true; b?.setAttribute('aria-busy', 'true');
      try { await Promise.all(namen.map(teilDa)); da = true; } catch (e) { return toast(say(e)); } finally { laeuft = false; b?.removeAttribute('aria-busy'); }
    }
    return spielen(v, b);
  };
}

// ---------- Solo-Spiele mit Bestenliste ----------
// Die Spiele stehen in flipper.js, zapf.js, barkeeper.js, heimweg.js und bierturm.js. Hier ist nur ihre Bestenliste: Die Datenbank merkt sich je Spiel den höchsten Score jeder Person.
// Ohne Netz bleibt der eigene auf dem Handy liegen und geht beim nächsten Mal raus.
const jeMemo = (k, v) => { const all = memo(k) || {}; if (v) all[S.me] = v; else delete all[S.me]; memo(k, all); };      // { Spieler: Wert }, weil an einem Handy mehrere Zugänge liegen können
// Zurück-Geste und Aufräumen beim Schließen, auch für Dart und Casino. blatt: CSS-Klasse des Fensters, teil(): das Spiel selbst mit offen, zurueck und weg, rest(): was danach noch zu tun ist
function spielBlatt(blatt, teil, rest = () => {}) {
  sheet.addEventListener('cancel', e => { if (sheet.classList.contains(blatt) && !teil().zurueck()) e.preventDefault(); });
  sheet.addEventListener('close', () => { if (!sheet.classList.contains(blatt)) return; teil().weg(); sheet.className = ''; sheet.innerHTML = ''; rest(); if (S && (tab === 'spiele' || blatt === 'gbx')) render(); });      // im Casino gekaufte Hüte zeigt jeder Tab
}
// spiel: Name der Szene und im Speicher des Handys. holen und senden: die Anfragen an die Datenbank
function soloSpiel(spiel, blatt, teil, { holen = t => ['solo', { p_token: t, p_game: spiel }], senden = (t, n) => ['solo_score', { p_token: t, p_game: spiel, p_points: n }], gemerkt = 'Dein Score ist auf diesem Handy gemerkt.' } = {}) {
  const K = 'deckel-' + spiel; let list = [], fuer = null, fehler = '';
  const offen = () => S && memo(K)?.[S.me] || 0;       // noch nicht gemeldeter Score
  const known = () => { if (S && fuer !== S.me) { fuer = S.me; list = memo(K + '-liste')?.[S.me] || []; } return list; };
  const merken = n => { if (S && n > offen()) jeMemo(K, n); };
  const leute = () => {
    const by = Object.fromEntries(known().map(x => [x.id, x.best])), own = offen();
    return (S?.players || []).map(p => ({ me: p.id === S.me, name: p.name, html: esc(p.name), disc: disc(p), points: p.id === S.me ? Math.max(by[p.id] || 0, own) : by[p.id] || 0 })).filter(p => p.points || p.me).sort((a, b) => b.points - a.points);
  };
  async function sync() {
    if (!S || !token()) return;
    const t = token(), me = S.me, own = offen();
    try {
      const d = await api(...own ? senden(t, own) : holen(t));
      if (S?.me !== me) return;
      fuer = me; list = d; fehler = ''; jeMemo(K + '-liste', d); if (own && offen() <= own) jeMemo(K);
    } catch (e) { if (S?.me === me) fehler = `${say(e)}${offen() ? ' ' + gemerkt : ''}`; }
    if (sheet.classList.contains(blatt)) teil().liste();
  }
  const rest = () => offen() && sync();
  spielBlatt(blatt, teil, rest);
  return { rest, play() {
    fehler = ''; open('', 'game ' + blatt, spiel);
    $('.stack', sheet).append(teil().offen({ leute, best: () => known().find(x => x.id === S?.me)?.best || 0, merken, melden: n => { merken(n); sync(); }, netz: () => fehler, zu: () => sheet.close() }));
    teil().liste(); sync();
  } };
}
const fpSolo = soloSpiel('flipper', 'fp', () => FLIPPER, { holen: t => ['flipper', { p_token: t }], senden: (t, n) => ['flipper_score', { p_token: t, p_points: n }] });
const zpSolo = soloSpiel('zapf', 'zg', () => ZAPF, { holen: t => ['zapfen', { p_token: t }], senden: (t, n) => ['zapfen_score', { p_token: t, p_points: n }], gemerkt: 'Deine Punkte sind auf diesem Handy gemerkt.' });
const bkSolo = soloSpiel('barkeeper', 'bkx', () => BARKEEPER);
const hwSolo = soloSpiel('heimweg', 'hwx', () => HEIMWEG);

// ---------- Bierturm ----------
// Das Spiel steht in bierturm.js. Hier ist nur die Rangliste: Die Datenbank merkt sich den höchsten Turm jeder Person (update-bierturm.sql),
// bei Gleichstand zählen die perfekten Kästen. Ohne Netz bleibt der eigene Turm auf dem Handy liegen und geht beim nächsten Mal raus.
let btList = [], btFor = null, btFail = '';
const btOver = (a, b) => a[0] > b[0] || a[0] === b[0] && a[1] > b[1];
const btOpen = () => S && memo('deckel-bierturm')?.[S.me] || [0, 0];       // noch nicht gemeldeter Turm: [Kästen, perfekt]
const btKnown = () => { if (S && btFor !== S.me) { btFor = S.me; btList = memo('deckel-bierturm-liste')?.[S.me] || []; } return btList; };
const btBest = () => { const x = btKnown().find(x => x.id === S?.me), a = x ? [x.best, x.genau] : [0, 0], b = btOpen(); return btOver(b, a) ? b : a; };
const btHold = (n, g) => { if (S && btOver([n, g], btOpen())) jeMemo('deckel-bierturm', [n, g]); };
const btPeople = () => {
  const l = btKnown(), at = Object.fromEntries(l.map((x, i) => [x.id, i])), own = btBest();
  return (S?.players || []).map(p => { const x = l[at[p.id]], [best, genau] = p.id === S.me ? own : x ? [x.best, x.genau] : [0, 0]; return { me: p.id === S.me, name: p.name, html: esc(p.name), disc: disc(p), best, genau, at: at[p.id] ?? 1e9 }; }).filter(p => p.best || p.me).sort((a, b) => b.best - a.best || b.genau - a.genau || a.at - b.at);
};
async function btSync() {
  if (!S || !token()) return;
  const t = token(), me = S.me, own = btOpen();
  try {
    const d = await api(...own[0] ? ['bierturm_score', { p_token: t, p_best: own[0], p_genau: own[1] }] : ['bierturm', { p_token: t }]);
    if (S?.me !== me) return;
    btFor = me; btList = d; btFail = ''; jeMemo('deckel-bierturm-liste', d); if (own[0] && !btOver(btOpen(), own)) jeMemo('deckel-bierturm');
  } catch (e) { if (S?.me === me) btFail = `${say(e)}${btOpen()[0] ? ' Dein Turm ist auf diesem Handy gemerkt.' : ''}`; }
  if (sheet.classList.contains('bt')) BIERTURM.liste();
}
function btPlay() {
  btFail = ''; open('', 'game bt', 'bierturm');
  $('.stack', sheet).append(BIERTURM.offen({ leute: btPeople, best: btBest, merken: btHold, melden: (n, g) => { btHold(n, g); btSync(); }, netz: () => btFail, zu: () => sheet.close() }));
  BIERTURM.liste(); btSync();
}
spielBlatt('bt', () => BIERTURM, () => btOpen()[0] && btSync());

// ---------- Dart ----------
// Das Spiel samt Dartzähler steht in dart.js. Hier ist nur die Verbindung für 1 gegen 1 an zwei Handys (update-dart.sql).
let dt = null, dtFor = null, dtNr = 0, dtBusy = false;      // dtNr: Eine Antwort von vor dem letzten eigenen Zug zählt nicht mehr
const dtOn = () => !!dt && dtFor === token() && (dt.phase === 'offen' || dt.phase === 'spiel');
const dtWith = () => nameOf(dt.a === S.me ? dt.b : dt.a);
function dtTake(d, nr) {
  if (!d || nr !== dtNr || (dt && dtFor === token() && d.id && d.id === dt.id && d.v < dt.v)) return;
  const neu = d.phase === 'offen' && d.b === S.me && (dt?.id !== d.id || dtFor !== token()), was = dt && `${dt.id} ${dt.phase}`; dt = d; dtFor = token();
  if (typeof DART !== 'undefined') DART.stand(d); if (neu && !sheet.classList.contains('dtx')) toast(`${dtWith()} fordert dich zu Dart heraus`);
  if (was !== `${d.id} ${d.phase}`) halt ? again = true : render();
}
async function dtPoll() {
  const t = token(), nr = dtNr; if (!t || !S || dtBusy) return; dtBusy = true;
  try { const d = await api('dart', { p_token: t, p_v: dt && dtFor === t ? dt.v : -1 }, 8000); if (t === token()) dtTake(d, nr); } catch {} finally { dtBusy = false; }
}
beiOffen(() => { if (sheet.classList.contains('dtx') && DART.eilig()) dtPoll(); }, 1000);
async function dtTue(was, args, fertig) {
  const t = token(); dtNr++;
  try { const d = await api('dart_do', { p_token: t, p_do: was, ...args }, 12000); dtNr++; fertig?.(); if (t === token()) dtTake(d, dtNr); } catch (e) { dtNr++; throw e; }
}
// Ergebnisse vom gemeinsamen Handy und vom Dartzähler: Ohne Netz bleiben sie liegen und gehen beim nächsten Mal der Reihe nach raus
let dtMeldet = null;
const dtMelden = () => dtMeldet ||= (async () => {
  for (;;) {
    const next = S && (memo('deckel-dart-melden') || []).find(x => x.me === S.me); if (!next) return;
    const { me, k, f = 'dart_result', ...x } = next;
    try { await api(f, { p_token: token(), ...x }); } catch (e) { if (e.message !== 'bus_zug') return; }
    memo('deckel-dart-melden', (memo('deckel-dart-melden') || []).filter(y => (y.k || y.p_id) !== (k || next.p_id)));
  }
})().finally(() => { dtMeldet = null; });
const dtMerken = x => { memo('deckel-dart-melden', [...(memo('deckel-dart-melden') || []), { me: S.me, k: uuid(), ...x }].slice(-40)); dtMelden(); };
const dtSieg = (w, l) => dtMerken({ p_id: uuid(), p_winner: w, p_loser: l });
const dtZaehler = (id, w, l) => dtMerken({ f: 'dart_zaehler', p_id: id, p_winner: w, p_losers: l });
const dtCard = () => {
  const B = (cls, v, t) => `<button class="${cls}" data-do="dart" data-v="${v}">${t}</button>`, P = (live, b) => poster('p-dart', 'dart', 'Dart', 'Allein, zu zweit oder gegen den Bot, mit Dartzähler', live, b);
  if (!dtOn()) return P('', B('go', '', 'Spielen')); const n = esc(dtWith());
  return dt.phase === 'spiel' ? P(`Du spielst gegen ${n}`, B('go', 'weiter', 'Weiterspielen')) : dt.b === S.me ? P(`${n} fordert dich heraus`, B('go', 'an', 'Annehmen') + B('link', 'nein', 'Ablehnen')) : P(`Du wartest auf ${n}`, B('go', '', 'Öffnen'));
};
async function dtPlay(v) {
  if (v === 'nein') { try { await dtTue('weg', { p_id: dt.id }); } catch (e) { toast(say(e)); } return; }
  open('', 'game dtx', 'dart');
  $('.stack', sheet).append(DART.offen({ ich: S.me, leute: S.players.map(p => ({ id: p.id, name: p.name, disc: disc(p) })), zu: () => sheet.close(), sieg: dtSieg, zaehler: dtZaehler, kennung: uuid, liste: async () => { await dtMelden(); await dtMelden(); return api('dart_list', { p_token: token() }); }, fern: { tue: dtTue, text: say } }));
  if (dt && dtFor === token()) DART.stand(dt); DART.los(v); dtPoll();
}
spielBlatt('dtx', () => DART);

// ---------- Casino ----------
// Die Spiele stehen in gambeln.js, die Regeln und jeder Zufall auf dem Server (update-casino.sql). Hier sind die Verbindung
// und alles, was gekaufte Sachen in der übrigen App tun: Hüte, Rahmen, Namen, Titel, Konfetti, goldene Fotos, Tomaten, Rampenlicht.
// cas: { v, roh: Antwort des Servers, leute: { id: { c Chips, t trägt, f Tomate bis, s Spitzname, sr bis } }, licht, kasten, tische }
let cas = null, casFor = null, casSig = '';
const casLeute = id => cas && casFor === token() ? cas.leute[id] : null;
const casKasten = () => cas && casFor === token() ? cas.kasten.map(k => ({ ...k, casino: true })) : [];
const casTische = () => cas && casFor === token() ? Object.entries(cas.tische).filter(([k, t]) => !k.startsWith('solo') && t.da.length) : [];
const casOn = () => casTische().length > 0;
const casBau = (x, um) => {              // Sekunden in Uhrzeiten umrechnen, damit auch ein alter Stand pünktlich abläuft
  const bis = s => um + s * 1000; cas = { ...x, um, roh: x, leute: {}, licht: x.licht && { id: x.licht.id, bis: bis(x.licht.rest) } }; casFor = token();
  for (const [id, p] of Object.entries(x.leute)) cas.leute[id] = { ...p, f: p.f && bis(p.f), sr: p.sr && bis(p.sr) };
};
// Der gespeicherte Stand, damit die Hüte schon beim Öffnen sitzen
const casLaden = () => { const x = memo('deckel-casino'); if (x?.t === token() && x.d?.leute) try { casBau(x.d, x.um); } catch { cas = null; } casNamen(); };
function casNamen() {                    // Spitznamen gelten überall, der echte Name bleibt in p.echt
  if (S) for (const p of S.players) { p.echt ??= p.name; const t = casLeute(p.id); p.name = t?.s && t.sr > Date.now() ? t.s : p.echt; }
}
const casRoh = () => { const r = b => Math.max(0, Math.round((b - Date.now()) / 1000)), l = {}; for (const [id, p] of Object.entries(cas.leute)) { l[id] = { ...cas.roh.leute[id] }; if (p.f) l[id].f = r(p.f); if (p.sr) { l[id].sr = r(p.sr); if (!l[id].sr) delete l[id].s; } } return { ...cas.roh, leute: l, licht: cas.licht && cas.licht.bis > Date.now() ? { id: cas.licht.id, rest: r(cas.licht.bis) } : null }; };
const casWer = () => S.players.map(p => ({ id: p.id, name: echt(p), disc: kopf(p, 'now', true), rot: look(p.id, 'rotname'), titel: look(p.id, 'admintitel') && 'ADMIN' }));
function casTake(x) {
  const t = token();
  if (x?.leute && !(cas && casFor === t && x.v < cas.v)) {
    const alt = casFor === t ? new Set(casTische().filter(([, t]) => t.phase === 'lobby').map(([k]) => k)) : null; casBau(x, Date.now()); memo('deckel-casino', { t, um: Date.now(), d: x });
    if (alt) for (const [k, l] of casTische()) if (l.phase === 'lobby' && !alt.has(k) && !l.da.includes(S.me) && !sheet.classList.contains('gbx')) toast(`${nameOf(l.da[0])} wartet beim ${CASNAME[k]} auf Mitspieler`);
  }
  casNamen(); if (cas && casFor === t && sheet.classList.contains('gbx') && x) GAMBELN.stand(casRoh(), casWer());
  const sig = cas && casFor === t ? JSON.stringify([S.players.map(p => { const c = cas.leute[p.id]; return c && [p.name, c.t, c.f > Date.now()]; }), lichtOn()?.id, cas.kasten.length, casTische()]) : '';
  if (sig !== casSig) { casSig = sig; halt ? again = true : render(); }
}
const CASNAME = { poker: 'Poker', roulette: 'Roulette', black: 'Blackjack' };
const lichtOn = () => { const l = casFor === token() && cas?.licht; return l && l.bis > Date.now() && S.players.some(p => p.id === l.id) ? l : null; };
const lichtCard = () => { const l = lichtOn(); if (!l) return ''; const p = S.players.find(p => p.id === l.id); return `<button class="rampenlicht" data-do="person" data-v="${esc(p.id)}"><i></i>${disc(p)}<b>${nam(p)}</b>${titel(p.id)}<span>steht im Rampenlicht</span></button>`; };
const casCard = () => {
  const l = casTische(), ich = l.find(([, t]) => t.da.includes(S.me)), w = ich || l.find(([, t]) => t.phase === 'lobby') || l[0]; let live = '';
  if (w) { const [k, t] = w, a = t.da.filter(id => id !== S.me), n = CASNAME[k]; live = ich ? `Du sitzt noch beim ${n}` : t.phase === 'lobby' ? `${esc(nameOf(a[0]))} wartet beim ${n} auf Mitspieler` : `${a.length > 1 ? `${a.length} Leute spielen` : `${esc(nameOf(a[0]))} spielt`} gerade ${n}`; }
  return poster('p-casino', 'casino', 'Casino', 'Poker, Roulette, Blackjack und Slots, mit Shop', live, `<button class="go" data-do="casino" data-v="">${live && !ich ? 'Hingehen' : ich ? 'Weiterspielen' : 'Eintreten'}</button>`);
};
async function casPlay() {
  const t = token(), alle = async () => { const x = await api('casino', { p_token: t, p_v: -1 }, 10000); if (t === token()) casTake(x); return x; };
  if (!cas || casFor !== t) { try { await alle(); } catch (e) { return toast(say(e)); } if (!cas || t !== token()) return; }
  open('', 'game gbx', 'casino');
  const dann = f => async (...a) => { const x = await f(...a); if (t === token() && x?.leute) casTake(x); return x; };
  $('.stack', sheet).append(GAMBELN.offen({ ich: S.me, leute: casWer(), stand: casRoh(), zu: () => sheet.close(), netz: { alle, text: say,
    tisch: (s, v) => api('casino_tisch', { p_token: t, p_spiel: s, p_v: v }, 8000), tue: (s, was, arg, v) => api('casino_do', { p_token: t, p_spiel: s, p_do: was, p_arg: arg || {}, p_v: v ?? null }, 10000),
    slots: (n, nr) => api('casino_slots', { p_token: t, p_einsatz: n, p_nr: nr }, 10000), shop: dann((was, x) => api('casino_shop', { p_token: t, p_do: was, p_ware: null, p_ziel: null, p_text: null, ...x }, 12000)) } }));
}
spielBlatt('gbx', () => GAMBELN);
// Konfettikanone: Kommt ein neues Bild von jemandem, der sie hat, regnet es bei allen
let knallAb = 0;
function knallt() {
  const neu = S.feed.map(d => Date.parse(d.at)).reduce((a, b) => Math.max(a, b), 0), ab = knallAb || memo('deckel-knall') || Date.now() - 6e5; if (neu <= ab && knallAb) return; knallAb = Math.max(neu, ab); memo('deckel-knall', knallAb);
  const d = S.feed.find(d => Date.parse(d.at) > ab && Date.now() - Date.parse(d.at) < 6e5 && d.player !== S.me && hatEr(d.player, 'konfetti')); if (!d || document.hidden) return;
  if (!sheet.open) toast(`${nameOf(d.player)} trinkt ${kindName(d.kind)}`); if (!calm()) { const h = sheet.open ? sheet : undefined; confetti(h); setTimeout(() => { if (!h || h.open) confetti(h); }, 700); }
}

// ---------- Getränk eintragen ----------
let draft = null;
// Das iPhone zeigt Selfies beim Aufnehmen wie im Spiegel, liefert sie der Webseite aber seitenverkehrt dazu und ohne Hinweis auf die Kamera.
// Deshalb werden Bilder von „Selfie machen“ zurückgespiegelt. Andere Handys machen das je nach Kamera-App verschieden.
// Keine eigene Kamera (getUserMedia, war in v44): In der Home-Bildschirm-App fragt das iPhone dafür immer wieder nach der Erlaubnis.
const IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const selfie = input => IPHONE && input === cam;
const mirror = (x, w) => { x.translate(w, 0); x.scale(-1, 1); };
async function shrink(file, flip) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    for (const [side, q] of [[1000, .7], [900, .6], [720, .55], [560, .5]]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); if (flip) mirror(x, c.width); x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length < 200000) return d;
    }
  } finally { URL.revokeObjectURL(url); }
  throw new Error('foto');
}
let forFace = false;
// Profilbild zuschneiden: x/y ist der Bildpunkt in der Kreismitte, zoom 1 füllt den Kreis gerade aus.
// Gespeichert wird das Quadrat um den Kreis, angezeigt wird es überall rund.
const CUT = { side: 1600, zoom: 5, ring: .9 };
let cut = null;
async function crop(file, flip) {
  const url = URL.createObjectURL(file), img = new Image(), c = document.createElement('canvas');
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, CUT.side / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); if (flip) mirror(x, c.width); x.drawImage(img, 0, 0, c.width, c.height);
  } catch { throw new Error('foto'); } finally { URL.revokeObjectURL(url); }
  cut = { img: c, x: c.width / 2, y: c.height / 2, zoom: 1 };
  open(`<div class="top"><h2>Zuschneiden</h2><button data-do="close">Abbrechen</button></div><p class="dim">Verschieben mit einem Finger, größer mit zwei Fingern oder dem Regler.</p>
    <canvas class="cut" id="cut" role="img" aria-label="Ausschnitt für dein Profilbild"></canvas>
    <input type="range" id="cut-zoom" min="0" max="1" step=".001" value="0" aria-label="Größe">
    <div class="cutrow"><button class="alt" data-do="cutflip">Spiegeln</button><button class="alt" data-do="face">Anderes Bild</button></div>
    <p class="err" id="cut-err" role="alert"></p><button class="go" data-do="cutsave">Übernehmen</button>`);
  const el = $('#cut'), at = new Map();
  $('#cut-zoom').oninput = e => { zoomTo(CUT.zoom ** e.target.value); cutDraw(); };
  const hand = () => { const p = [...at.values()], [a, b = a] = p; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: p.length > 1 ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }; };
  const spot = e => ({ x: e.offsetX - el.clientWidth / 2, y: e.offsetY - el.clientHeight / 2 });
  el.onpointerdown = e => { if (at.size > 1) return; el.setPointerCapture(e.pointerId); at.set(e.pointerId, spot(e)); };
  el.onpointermove = e => {
    if (!at.has(e.pointerId)) return;
    const old = hand(); at.set(e.pointerId, spot(e)); const now = hand(), k = cutScale();
    cut.x -= (now.x - old.x) / k; cut.y -= (now.y - old.y) / k;
    if (old.gap && now.gap) zoomTo(cut.zoom * now.gap / old.gap, now);
    cutDraw();
  };
  el.onpointerup = el.onpointercancel = e => at.delete(e.pointerId);
  cutDraw();
}
const cutScale = () => cut.zoom * CUT.ring * $('#cut').clientWidth / Math.min(cut.img.width, cut.img.height);
// Der Bildpunkt unter den Fingern bleibt beim Zoomen, wo er ist
function zoomTo(z, p = { x: 0, y: 0 }) {
  const k = cutScale(); cut.zoom = Math.min(CUT.zoom, Math.max(1, z)); const n = cutScale();
  cut.x += p.x / k - p.x / n; cut.y += p.y / k - p.y / n;
}
function cutDraw() {
  const el = $('#cut'); if (!el || !cut) return;
  const { img } = cut, r = Math.min(img.width, img.height) / cut.zoom / 2, hold = (v, max) => Math.min(max - r, Math.max(r, v));
  cut.x = hold(cut.x, img.width); cut.y = hold(cut.y, img.height);      // der Kreis bleibt immer gefüllt
  const s = el.clientWidth, d = Math.min(3, devicePixelRatio || 1), k = cutScale(), x = el.getContext('2d');
  el.width = el.height = Math.round(s * d); x.scale(d, d); x.imageSmoothingQuality = 'high';
  x.drawImage(img, s / 2 - cut.x * k, s / 2 - cut.y * k, img.width * k, img.height * k);
  x.beginPath(); x.rect(0, 0, s, s); x.arc(s / 2, s / 2, s * CUT.ring / 2, 0, 7); x.fillStyle = '#000000a6'; x.fill('evenodd');
  x.beginPath(); x.arc(s / 2, s / 2, s * CUT.ring / 2, 0, 7); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke();
  $('#cut-zoom').value = Math.log(cut.zoom) / Math.log(CUT.zoom);
}
addEventListener('resize', cutDraw);
function cutflip() {
  const c = document.createElement('canvas'), { img } = cut; c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); mirror(x, c.width); x.drawImage(img, 0, 0); cut.img = c; cut.x = c.width - cut.x; cutDraw();
}
async function cutsave(v, b) {
  const { img, x, y, zoom } = cut, m = Math.min(img.width, img.height) / zoom, c = document.createElement('canvas'); c.width = c.height = 320;
  const p = c.getContext('2d'); p.imageSmoothingQuality = 'high'; p.drawImage(img, x - m / 2, y - m / 2, m, m, 0, 0, 320, 320);
  b.disabled = true; b.textContent = 'Wird gespeichert …'; $('#cut-err').textContent = '';
  try {
    const d = [.82, .65, .45].map(q => c.toDataURL('image/jpeg', q)).find(d => d.length < 90000); if (!d) throw new Error('foto');
    await api('avatar_set', { p_token: token(), p_photo: d });
    if (b.isConnected) sheet.close(); await sync(true); toast('Profilbild gespeichert');
  } catch (e) { if (b.isConnected && sheet.open) { $('#cut-err').textContent = say(e); b.disabled = false; b.textContent = 'Übernehmen'; } else toast(say(e)); }
}
async function picked(ev) {
  const f = ev.target.files[0], flip = selfie(ev.target); ev.target.value = ''; if (!f || !S) return;
  if (forFace) {
    try { await crop(f, flip); } catch (e) { toast(say(e)); }
    return;
  }
  try { const photo = await shrink(f, flip); draft = { id: draft?.id || uuid(), file: f, flip, photo, kind: draft?.kind || '', label: draft?.label || '' }; range('alles'); drink(); }
  catch { toast(ERR.foto); }
}
const uuid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join(''); };
const kindTile = k => `${icon(k)}<span>${esc(kindName(k))}</span><small>${pt(S.points[k] * mal(k))}</small>${mal(k) > 1 ? '<i class="mal">×2</i>' : ''}`;
function drink() {
  open(`<div class="top"><h2>Was ist das?</h2><button data-do="close">Abbrechen</button></div>
    <div class="shotbox"><img class="shot" id="shot" alt="Dein Foto"><button data-do="flip">${line('<path d="M14 4v20" stroke-dasharray="2.500 4"/><path d="M10 8v12H3.500zM18 8v12h6.500z"/>')}Spiegeln</button></div>
    ${PLUS.schnell()}<div class="kinds">${kinds().map(k => `<button data-do="kind" data-v="${esc(k)}" aria-pressed="${draft.kind === k}">${kindTile(k)}</button>`).join('')}</div>
    <label>Genauer (freiwillig)<input type="text" id="d-label" maxlength="40" placeholder="z. B. Aperol Spritz"></label>
    <p class="err" id="d-err" role="alert"></p><button class="go" id="d-go" data-do="send"></button><button class="link" data-do="again">Neues Foto</button>`);
  $('#shot').src = draft.photo; $('#d-label').value = draft.label; ready();
}
async function flip(v, b) {
  const d = draft; b.disabled = true;
  try { const photo = await shrink(d.file, !d.flip); d.flip = !d.flip; d.photo = photo; if (draft === d && $('#shot')) $('#shot').src = photo; }
  catch { toast(ERR.foto); }
  b.disabled = false;
}
const pt = n => `${zahl(n)} ${n === 1 ? 'Punkt' : 'Punkte'}`;
function ready() { const b = $('#d-go'); if (!(draft.kind in S.points)) draft.kind = ''; b.disabled = !draft.kind; b.textContent = draft.kind ? `${pt(S.points[draft.kind] * mal(draft.kind))} eintragen` : 'Wähle dein Getränk'; }
async function send() {
  const b = $('#d-go'), d = draft; b.disabled = true; b.textContent = 'Wird eingetragen …'; $('#d-err').textContent = '';
  d.label = $('#d-label').value;
  const w = { id: d.id, me: S.me, token: token(), kind: d.kind, label: d.label, photo: d.photo, at: d.at || Date.now() }, kept = await warteMerken(w), before = S.players.find(p => p.id === S.me);
  // Erst merken, dann senden: Geht das Handy aus oder bricht das Netz ab, ist das Foto nicht weg.
  // Dauert es länger, läuft das Hochladen im Hintergrund weiter und man kann das Handy wegstecken.
  const job = hochladen(w), slow = kept && new Promise(r => setTimeout(r, offline || navigator.onLine === false ? 400 : 8000, 'spaeter'));
  try {
    const n = await (slow ? Promise.race([job, slow]) : job);
    if (n === 'spaeter') { job.then(n => hochgeladen([[w, n]]), e => warteFehler(w, e)); return gemerkt(d); }
    await warteWeg(w.id);
    meins(d.id, d.photo); draft = null; sheet.close(); toast(mal(d.kind) > 1 && n > S.points[d.kind] ? `Happy Hour! +${pt(n)}` : `Prost! +${pt(n)}`);
    const p = lastSince === null && before, old = p && { points: p.points, rank: rank(p) };
    TON.play('zischen'); tab = 'rang'; boardOf = 'drinks'; who = null; album = false; range('alles'); render(); scrollTo(0, 0);
    sync(true).then(() => S && tab === 'rang' && boardOf === 'drinks' && !who && !sheet.open && celebrate(d.kind, old));
    api('promille', { p_token: token(), p_player: S.me }).then(v => { if (v >= 1) setTimeout(toast, 3400, 'Mach auch mal eine Pause.'); }).catch(() => {});
  } catch (e) {
    if (kept && !e.known) { warteFehler(w, e); return gemerkt(d); }
    if (draft === d && sheet.open && $('#d-go')) { await warteWeg(w.id); $('#d-err').textContent = say(e); ready(); }
    else if (kept) warteFehler(w, e);
  }
}

// ---------- Fotos ohne Empfang ----------
// Jedes Foto liegt bis zur Bestätigung vom Server im Speicher des Handys (Cache "warten") und wird nachgereicht, sobald wieder Netz da ist.
// Der Server erkennt es an der Kennung wieder, deshalb zählt nichts doppelt. Es zählt zu der Zeit, zu der man es eingetragen hat (update-netz.sql).
// Das geht nur, solange die App offen ist: Das iPhone lädt für Webseiten nichts im Hintergrund hoch.
let warten = [], warteAb = 0, warteMal = 0, warteLauf = false;
const unterwegs = new Set(), frisch = new Map();      // gerade beim Hochladen; auf diesem Handy eben nachgereicht: Kennung -> Ankunft
const warteBox = () => caches.open('warten');
const meine = () => warten.filter(w => w.me === S?.me);
async function warteLaden() {
  try {
    const box = await warteBox(), list = [];
    for (const q of await box.keys()) { const w = await (await box.match(q)).json().catch(() => null); if (!w || typeof w.id !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(w.photo) || !(Date.now() - w.at < 30 * 864e5)) await box.delete(q); else list.push(w); }
    warten = [...list.filter(w => !warten.some(x => x.id === w.id)), ...warten].sort((a, b) => a.at - b.at);
    if (list.length && S) render();
  } catch {}
}
async function warteMerken(w) {
  warten = [...warten.filter(x => x.id !== w.id), w];
  try { await (await warteBox()).put(`foto-${w.id}`, new Response(JSON.stringify(w))); return true; }
  catch { warten = warten.filter(x => x !== w); return false; }
}
async function warteWeg(id) { warten = warten.filter(w => w.id !== id); try { await (await warteBox()).delete(`foto-${id}`); } catch {} }
async function hochladen(w) {
  unterwegs.add(w.id);
  const args = { p_token: w.me === S?.me ? token() : w.token, p_id: w.id, p_kind: w.kind, p_label: w.label, p_photo: w.photo }, ago = Math.round((Date.now() - w.at) / 1000);
  try { return await (ago < 30 ? api('drink', args, 90000) : api('drink_spaeter', { ...args, p_ago: ago }, 90000)); }
  finally { unterwegs.delete(w.id); }
}
function gemerkt(d) {
  if (draft === d) { draft = null; if (sheet.open) sheet.close(); }
  tab = 'rang'; boardOf = 'drinks'; who = null; album = false; render(); scrollTo(0, 0); toast('Foto gemerkt. Es wird hochgeladen, sobald du Netz hast.');
}
async function hochgeladen(list) {
  for (const [w] of list) { await warteWeg(w.id); meins(w.id, w.photo); frisch.set(w.id, Date.now()); }
  warteMal = 0; warteAb = 0;
  const n = list.filter(([w]) => w.me === S?.me), sum = n.reduce((a, [, p]) => a + p, 0);
  if (n.length) { toast(n.length > 1 ? `${n.length} Fotos hochgeladen, +${pt(sum)}` : `Foto hochgeladen, +${pt(sum)}`); TON.play('zischen'); }
  render(); warteListe(); sync(true);
}
function warteFehler(w, e) {
  // Bei diesen Antworten hilft Warten nicht. Alles andere wird mit wachsendem Abstand wieder versucht.
  if (['getraenk', 'foto'].includes(e.message)) { w.fehler = e.message; warteMerken(w); }
  else { warteMal++; warteAb = Date.now() + Math.min(60000, 5000 * 2 ** Math.min(warteMal, 5)); }
  if (S) { render(); warteListe(); }
}
// Nach jedem geglückten Abgleich, dann ist sicher Netz da. Eins nach dem anderen, damit schwaches Netz reicht.
async function warteLos() {
  if (warteLauf || Date.now() < warteAb) return;
  warteLauf = true; const done = [];
  try {
    for (const w of [...warten]) {
      if (S?.feed.some(d => d.id === w.id) && !unterwegs.has(w.id)) { await warteWeg(w.id); render(); continue; }      // kam doch schon an
      if (w.fehler || unterwegs.has(w.id) || (draft?.id === w.id && sheet.open) || (w.zu && Date.now() - w.zu < 36e5)) continue;
      try { const job = hochladen(w); render(); warteListe(); done.push([w, await job]); await warteWeg(w.id); }
      catch (e) { if (e.message === 'zugang') { w.zu = Date.now(); continue; } warteFehler(w, e); if (!w.fehler) break; }
    }
  } finally { warteLauf = false; }
  if (done.length) hochgeladen(done);
}
function warteCard() {
  const l = meine(); if (!l.length) return '';
  const n = l.length, bad = l.some(w => w.fehler), on = l.some(w => unterwegs.has(w.id)) && !offline;
  return `<button class="warte-karte" data-do="warten"><span class="warte-bild"><img alt="" src="${l[n - 1].photo}">${n > 1 ? `<i>${n}</i>` : ''}</span><span><b>${on ? (n > 1 ? `${n} Fotos werden hochgeladen …` : 'Foto wird hochgeladen …') : bad ? 'Ein Foto braucht dich' : n > 1 ? `${n} Fotos warten auf Empfang` : '1 Foto wartet auf Empfang'}</b><small>${bad && !on ? 'Tippe hier, um es anzusehen.' : 'Lass die App kurz offen, sobald du Netz hast.'}</small></span></button>`;
}
function warteListe(auf) {
  if (!auf && !(sheet.open && $('#warte'))) return;
  const l = meine(); if (!l.length) { if (!auf) sheet.close(); return; }
  open(`<div class="top"><h2>Wartet auf Empfang</h2><button data-do="close">Fertig</button></div><p class="dim">Diese Fotos sind auf deinem Handy gespeichert. Die App lädt sie hoch, sobald sie offen ist und Netz hat. Sie zählen zu der Zeit, zu der du sie eingetragen hast.</p>
    <div class="list" id="warte">${l.map(w => `<div class="warte-reihe"><img alt="" src="${w.photo}"><span><b>${esc(w.label || kindName(w.kind))}</b><small>${w.fehler ? ERR[w.fehler] : unterwegs.has(w.id) && !offline ? 'Wird gerade hochgeladen …' : when(w.at)}</small></span>${unterwegs.has(w.id) && !offline ? '' : `<span class="tun">${w.fehler === 'getraenk' ? `<button data-do="wartewahl" data-v="${esc(w.id)}">Ändern</button>` : ''}<button class="del" data-do="warteweg" data-v="${esc(w.id)}">Löschen</button></span>`}</div>`).join('')}</div>`);
}
const warteLoeschen = id => ask('Foto löschen?', 'Es wurde noch nicht hochgeladen und ist danach weg.', 'Löschen', async () => { await warteWeg(id); render(); });
// Die Sorte gibt es nicht mehr: noch mal ins Formular, die Zeit bleibt
function warteWahl(id) {
  const w = warten.find(w => w.id === id); if (!w) return;
  const raw = atob(w.photo.split(',')[1]), file = new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: 'image/jpeg' });
  draft = { id, file, flip: false, photo: w.photo, kind: '', label: w.label, at: w.at }; drink();
}

// ---------- Letztes eigenes Foto korrigieren ----------
// Nur der neueste eigene Eintrag und nur 10 Minuten lang. Entscheiden tut die Datenbank (update-korrigieren.sql), hier geht es um die Knöpfe.
const FIX = 10 * 60e3;
const landed = d => frisch.get(d.id) ?? +new Date(d.at);      // nachgereichte Fotos zählen ab der Ankunft
const fixable = d => d.player === S.me && Date.now() - landed(d) < FIX && S.feed.every(x => x.player !== S.me || landed(x) <= landed(d));
let fixing = null;
function fix(id) {
  const d = S.feed.find(d => d.id === id); if (!d) return toast(ERR.weg);
  fixing = { id, kind: d.kind };
  const twice = k => k === d.kind ? d.mal > 1 : happyOn().some(h => h.kind === k && new Date(d.at) >= new Date(h.from));
  open(`<div class="top"><h2>Sorte ändern</h2><button data-do="comments" data-v="${esc(id)}">Abbrechen</button></div>
    <div class="kinds">${kinds().map(k => `<button data-do="fixkind" data-v="${esc(k)}" aria-pressed="${k === d.kind}">${icon(k)}<span>${esc(kindName(k))}</span><small>${pt(S.points[k] * (twice(k) ? 2 : 1))}</small>${twice(k) ? '<i class="mal">×2</i>' : ''}</button>`).join('')}</div>
    <label>Genauer (freiwillig)<input type="text" id="f-label" maxlength="40" placeholder="z. B. Aperol Spritz"></label>
    <p class="err" id="f-err" role="alert"></p><button class="go" data-do="fixsave">Speichern</button>`);
  $('#f-label').value = d.label || '';
}
function fixkind(v, b) { fixing.kind = v; sheet.querySelectorAll('.kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); }
async function fixsave(v, b) {
  const { id, kind } = fixing; b.disabled = true; b.textContent = 'Wird gespeichert …'; $('#f-err').textContent = '';
  try {
    const n = await api('drink_fix', { p_token: token(), p_drink: id, p_kind: kind, p_label: $('#f-label').value });
    await sync(true); toast(`Geändert: ${kindName(kind)}, ${pt(n)}`); if (b.isConnected && sheet.open) comments(id);
  } catch (e) { if (b.isConnected && sheet.open) { $('#f-err').textContent = say(e); b.disabled = false; b.textContent = 'Speichern'; } else toast(say(e)); }
}

// ---------- Runde ----------
const base = () => location.origin + location.pathname;
const inviteUrl = () => `${base()}#${S.code}`;
function invite() {
  open(`<div class="top"><h2>Freunde einladen</h2><button data-do="close">Fertig</button></div>
    <div class="einladung">${QR.bild(inviteUrl())}<p>Kamera draufhalten, Namen eintippen, mitspielen.</p><p class="small dim">Code <b class="num">${esc(S.code)}</b></p></div>
    <button class="go" data-do="share">Einladungslink schicken</button>`);
}
// Einstellungen: eine Seite zum Überblick, dahinter Getränke und Mitspieler
const zeile = (act, titel, wert = '', v = '') => `<button class="row" data-do="${act}" data-v="${v}"><span>${titel}</span><em>${wert}<i aria-hidden="true">›</i></em></button>`;
const lookAn = k => k === 'alles' ? LOOK.some(([x]) => S[x]) : S[k];      // „Alles“ ist an, solange noch etwas an ist
function group() {
  const me = S.players.find(p => p.id === S.me);
  open(`<div class="top"><h2>Einstellungen</h2><button data-do="close">Fertig</button></div>
    <button class="ich" data-do="face">${disc(me)}<span><b>${nam(me)}</b>${titel(me.id)}<small>Profilbild ändern</small></span><i aria-hidden="true">›</i></button>
    <h3>${esc(S.name)}</h3><div class="list">${zeile('leuteliste', 'Mitspieler', S.players.length)}${zeile('sorts', 'Getränke und Punkte', kinds().length)}${runs.slice(1).map((r, i) => zeile('switch', `Wechseln zu „${esc(r.name)}“`, '', i + 1)).join('')}${zeile('other', 'Anderer Runde beitreten')}${S.admin ? zeile('fresh', 'Neue Runde anlegen') : ''}</div>
    <h3>Du</h3><div class="list">${S.admin ? '' : zeile('name', 'Name', esc(echt(me)))}${zeile('body', 'Promille genauer', 'freiwillig')}${S.admin ? zeile('pin', 'PIN für Tom') : ''}</div>
    ${S.admin && 'rotname' in S ? `<h3>Admin-Look</h3><div class="list">${[['alles', 'Alles'], ...LOOK].map(([k, t]) => `<button class="row" data-do="look" data-v="${k}" role="switch" aria-checked="${lookAn(k)}"><span>${t}</span><em class="schalter"></em></button>`).join('')}</div>` : ''}
    <h3>Dieses Handy</h3><div class="list"><button class="row" data-do="tonwahl" role="switch" aria-checked="${TON.on}"><span>Töne in den Spielen</span><em class="schalter"></em></button>${PUSH ? `<button class="row" data-do="melden" role="switch" aria-checked="${pushAn()}"><span>Nachricht bei Happy Hour</span><em class="schalter"></em></button>` : ''}${zeile('home', 'Auf den Home-Bildschirm')}${zeile('willkommen', 'So funktioniert Deckel')}</div>
    <button class="link" data-do="leave">Von diesem Handy abmelden</button>${S.admin ? '<button class="link remove" data-do="quit">Mich aus der Runde löschen</button>' : ''}`);
}
const zurueck = titel => `<div class="top"><h2>${titel}</h2><button data-do="group">Zurück</button></div>`;
function leuteListe() {
  open(`${zurueck('Mitspieler')}<div class="list">${S.players.map(p => `<div class="row"><span class="pers">${disc(p)}<span>${nam(p)}${p.admin ? ' <span class="dim">(Admin)</span>' : ''}</span></span>${S.admin && p.id !== S.me ? `<button class="dim" data-do="kick" data-v="${esc(p.id)}">Entfernen</button>` : ''}</div>`).join('')}</div><button class="go" data-do="invite">Freunde einladen</button>`);
}
function getraenke() {
  open(`${zurueck(S.admin ? 'Getränke und Punkte' : 'Punkte pro Getränk')}${S.admin ? '<p class="small dim">Tippe auf einen Namen, um das Getränk umzubenennen. Geänderte Punkte gelten auch für alles, was schon eingetragen ist. Einzelne Einträge änderst du unter „Fotos“.</p>' : ''}
    <div class="list" id="sorten">${kinds().map(k => { const t = esc(kindName(k)), v = esc(k); return `<div class="row">${S.admin ? `<button class="rename" data-do="rename" data-v="${v}" aria-label="${t} umbenennen"><span>${t}</span>${PEN}</button>` : `<span>${t}</span>`}${S.admin ? `<span class="step"><button data-do="step" data-v="${v}" data-n="-1" aria-label="${t}: weniger">−</button><b id="p-${v}">${S.points[k]}</b><button data-do="step" data-v="${v}" data-n="1" aria-label="${t}: mehr">+</button><button class="kick" data-do="drop" data-v="${v}" aria-label="${t} aus der Auswahl nehmen">${CROSS}</button></span>` : `<b>${S.points[k]}</b>`}</div>`; }).join('')}</div>
    ${S.admin ? '<button class="alt" data-do="addkind">Neues Getränk hinzufügen</button>' : ''}`);
}
function home() {
  // Ohne Manifest merkt sich das Handy genau diese Adresse. So bleibt man auch in der Home-Bildschirm-App angemeldet.
  history.replaceState(null, '', `#ich=${token()}`);
  open(`<div class="top"><h2>Wie eine echte App</h2><button data-do="close">Fertig</button></div>
    <p><b>iPhone:</b> Öffne die Seite in Safari, tippe auf Teilen und dann auf „Zum Home-Bildschirm“.</p>
    <p><b>Android:</b> Öffne in Chrome das Menü mit den drei Punkten und tippe auf „Zum Startbildschirm hinzufügen“.</p>
    <p class="dim">Lass dieses Fenster dabei offen, dann bleibst du angemeldet. Schick die Adresse, die gerade oben steht, niemandem: Sie ist dein persönlicher Zugang.</p>
    <button class="alt" data-do="mine">Meinen Zugang kopieren (für ein neues Handy)</button>`);
  onHome = true;
}
let onHome = false;
sheet.addEventListener('close', () => { if (onHome) { onHome = false; history.replaceState(null, '', location.pathname); } });
async function copy(text, msg, sonst = 'Gib den Code weiter.') {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast(`Kopieren ging nicht. ${sonst}`); }
}
async function share() {
  const url = inviteUrl();
  if (navigator.share) { try { await navigator.share({ title: 'Deckel', text: `Spiel mit in der Runde „${S.name}“:`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy(url, 'Einladungslink kopiert');
}
function ask(title, text, yes, run) {
  open(`<h2>${esc(title)}</h2><p>${esc(text)}</p><p class="err" id="q-err" role="alert"></p><button class="go" id="q-go">${esc(yes)}</button><button class="alt" data-do="close">Abbrechen</button>`);
  const b = $('#q-go');       // ist inzwischen ein anderes Fenster offen, bleibt es offen
  b.onclick = async () => { b.disabled = true; try { await run(); if (b.isConnected) sheet.close(); } catch (x) { if (b.isConnected) { $('#q-err').textContent = say(x); b.disabled = false; } else toast(say(x)); } };
}
function form(title, text, label, attrs, yes, run) {
  open(`<h2>${esc(title)}</h2><p class="dim">${esc(text)}</p><form class="stack" id="q-form" autocomplete="off"><label>${esc(label)}<input type="text" id="q-in" ${attrs}></label><p class="err" id="q-err" role="alert"></p><button class="go" id="q-go">${esc(yes)}</button></form><button class="alt" data-do="close">Abbrechen</button>`);
  const f = $('#q-form'), b = $('#q-go');
  f.onsubmit = async e => {
    e.preventDefault(); e.stopPropagation(); if (b.disabled) return; b.disabled = true;
    try { if (!await run($('#q-in').value.trim()) && f.isConnected) sheet.close(); } catch (x) { if (f.isConnected) { $('#q-err').textContent = say(x); b.disabled = false; } }
  };
}
const speaker = on => line(`<path d="M5 11v6h4l6 5V6l-6 5z"/>${on ? '<path d="M19 10.500c1.800 2 1.800 5 0 7M22 7.500c3.600 3.700 3.600 9.300 0 13"/>' : '<path d="M19 11l6 6M25 11l-6 6"/>'}`);
function open(html, cls = '', scene = '') { onHome = false; if (cls.startsWith('game')) html = `<button class="ton" data-do="ton" aria-label="Töne ${TON.on ? 'ausschalten' : 'einschalten'}">${speaker(TON.on)}</button>${html}`; sheet.className = cls; sheet.dataset.scene = scene; sheet.innerHTML = `<div class="stack">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
let toastT;
let lookBusy = false;
function toast(m) { const t = $('#toast'); t.textContent = m; if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } t.classList.add('on');      // nach vorn, auch über ein offenes Fenster
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }

const wait = {}, want = {};              // noch nicht gespeicherte Punkte je Sorte
async function saveKind(k) {
  const n = want[k];
  try { await api('kind', { p_token: token(), p_kind: k, p_points: n }); } catch (e) { toast(say(e)); }
  if (want[k] === n) delete want[k];
  await sync(true);
  const el = document.getElementById(`p-${k}`); if (el && S && !(k in want)) el.textContent = S.points[k];
}
// Zurück in die Getränkeliste, zur bearbeiteten Zeile
function sorts(k) { if (!S) return; getraenke(); if (k) sheet.querySelector(`[data-do=rename][data-v="${k}"]`)?.scrollIntoView({ block: 'center' }); }
const number = v => { if (!/^\d{1,2}$/.test(v)) throw new Error('punkte'); return +v; };
// Ein einzelnes Foto darf fast beliebig viele Punkte haben, Tausenderpunkte und Leerzeichen sind erlaubt
const fotoPunkte = v => { v = v.replace(/[.\s]/g, ''); if (!/^\d{1,9}$/.test(v)) throw new Error('punkte_bild'); return +v; };
const DO = {
  ...PLUS.DO, ...FEEDBACK.DO, invite, sorts: () => sorts(), leuteliste: leuteListe, willkommen: PLUS.willkommen, los: losen, leute: v => { leute = +v; render(); }, rad: v => v === 'neu' ? play('setup', null, { horse: true, rad: true }) : RAD.play(v),
  losgeht: v => { sheet.close(); tab = 'spiele'; who = null; const b = document.querySelector(`[data-spiel=${v}] .go`); if (b) setTimeout(() => $(`[data-spiel=${v}] .go`)?.click(), 60); },
  look: async v => {
    if (lookBusy) return; lookBusy = true;
    const alt = LOOK.map(([k]) => [k, S[k]]), an = !lookAn(v);
    const zeig = neu => { for (const [k, x] of neu) S[k] = x; const me = S.players.find(p => p.id === S.me), i = $('.ich', sheet);
      for (const b of sheet.querySelectorAll('[data-do=look]')) b.setAttribute('aria-checked', lookAn(b.dataset.v));
      if (i && me) { $('.disc', i).outerHTML = disc(me); $('b', i).innerHTML = nam(me); $('kopf-titel', i)?.remove(); $('b', i).insertAdjacentHTML('afterend', titel(me.id)); } render(); };
    zeig(alt.map(([k, x]) => [k, v === k || v === 'alles' ? an : x]));
    try { await api('adminlook', { p_token: token(), p_was: v, p_an: an }); await sync(true); } catch (e) { zeig(alt); toast(say(e)); }
    lookBusy = false;
  },
  melden: (v, b) => melden(b),
  tonwahl: (v, b) => b.setAttribute('aria-checked', TON.toggle()), statistik: v => { who = v; album = 'statistik'; range('alles'); render(); scrollTo(0, 0); },
  tab: v => { const back = who && tab === 'rang' && v === 'rang', y = back ? boardY : 0; if (back) range(boardSpan); else if (v === 'profil' && (tab !== v || who)) range('alles'); tab = v; who = null; album = false; fresh = true; render(); scrollTo(0, y); rasch = ''; if (v === 'rang') { resLoad(); if (boardOf === 'spiele') rkLoad(); } if (v === 'profil') { msLoad(); rkLoad(); } if (v === 'fotos') mehrFrisch(); if (v === 'spiele') { busPoll(); lgPoll(); cdPoll(); hzPoll(); dzPoll(); for (const x of [fpSolo, zpSolo, bkSolo, hwSolo]) x.rest(); if (btOpen()[0]) btSync(); setTimeout(teileVor, 400); } },
  person: v => { boardY = scrollY; boardSpan = span; range('alles'); who = v; album = false; render(); scrollTo(0, 0); msLoad(); rkLoad(); },
  span: v => { range(v); fresh = true; render(); if (tab === 'rang' && !who) resLoad(); },
  boardof: v => { if (boardOf === v) return; boardOf = v; fresh = true; render(); resLoad(); rkLoad(); },
  ton: (v, b) => { b.innerHTML = speaker(TON.toggle()); b.setAttribute('aria-label', `Töne ${TON.on ? 'ausschalten' : 'einschalten'}`); },
  name: () => { const alt = echtOf(S.me);
    form('Namen ändern', 'Punkte, Fotos und Abzeichen bleiben. Zum Anmelden brauchst du ab dann den neuen Namen.', 'Dein Name', `maxlength="16" autocomplete="off" autocapitalize="words" value="${esc(alt)}"`, 'Speichern', async v => {
      if (!v) throw new Error('name');
      const neu = await api('name', { p_token: token(), p_name: v }); if (neu === alt) return;
      await sync(true); toast(`Du heißt jetzt ${neu}`);
    }); },
  face: () => { forFace = true; const p = S.players.find(p => p.id === S.me);
    open(`<div class="top"><h2>Profilbild</h2><button data-do="close">Abbrechen</button></div><p class="dim">Alle in der Runde sehen es. Den Ausschnitt wählst du gleich selbst.</p><button class="go" data-do="gal">Aus meinen Fotos wählen</button><button class="alt" data-do="cam">Selfie machen</button>${p?.pic ? `<button class="link" data-do="unface" data-v="${esc(S.me)}">Profilbild entfernen</button>` : ''}`); },
  unface: v => ask('Profilbild entfernen?', 'Danach steht dort wieder der Anfangsbuchstabe.', 'Entfernen', async () => { await api('avatar_set', { p_token: token(), p_photo: null, p_player: v }); sync(true); }),
  album: v => { who = v; album = true; render(); scrollTo(0, 0); },
  stufen: v => { who = v; album = 'stufen'; render(); scrollTo(0, 0); msLoad(); rkLoad(); },
  news: () => { NEUES.auf(); who = S.me; album = 'news'; render(); scrollTo(0, 0); },
  unalbum: () => { album = false; if (tab === 'profil') who = null; render(); scrollTo(0, 0); },
  shoot: () => { forFace = false; draft = null; if (navigator.maxTouchPoints) { open(`<div class="top"><h2>Foto vom Getränk</h2><button data-do="close">Abbrechen</button></div><button class="go" data-do="cam">Selfie machen</button><button class="alt" data-do="gal">Aus meinen Fotos wählen</button>`); } else gal.click(); },
  cam: () => cam.click(), gal: () => gal.click(),
  again: () => { draft.label = $('#d-label').value; navigator.maxTouchPoints ? cam.click() : gal.click(); },
  schnell: (v, b) => { draft.kind = v; draft.label = $('#d-label').value = b.dataset.l; sheet.querySelectorAll('.kinds button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === v)); sheet.querySelectorAll('.schnell button').forEach(x => x.setAttribute('aria-pressed', x === b)); ready(); },
  kind: (v, b) => { draft.kind = v; sheet.querySelectorAll('.schnell button').forEach(x => x.setAttribute('aria-pressed', false)); sheet.querySelectorAll('.kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); ready(); },
  happy, happygo, happystop, happynew: happyNew, happykind: happyKind, kasten: kastenShow, kastenweg: kastenWeg,
  happypick: (v, b) => { b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); happyText(); },
  warten: () => warteListe(true), warteweg: warteLoeschen, wartewahl: warteWahl,
  fix, fixkind, fixsave, send, flip, cutflip, cutsave, group, share, home, game: play, liar: lgPlay, bus: busPlay, solo: mit(['karten'], soloPlay), cards: mit(['karten'], cdPlay), ritt: rdPlay, pferd: hzPlay, becher: dsPlay, wurf: dzPlay, pyra: pyPlay, flipper: mit(['flipper'], fpSolo.play), bierturm: mit(['bierturm'], btPlay), zapf: mit(['zapf'], zpSolo.play), barkeeper: mit(['barkeeper'], bkSolo.play), heimweg: mit(['heimweg'], hwSolo.play), dart: mit(['dart'], dtPlay), casino: mit(['gambeln-kern', 'gambeln'], casPlay), team: TEAM.play,
  clock: (v, b) => { cdClock = Date.now() + v * 1000; b.textContent = clockText(v); },
  close: () => sheet.close(),
  mine: () => copy(`${base()}#ich=${token()}`, 'Zugang kopiert. Nur für dich!', 'Halte die Adresse oben gedrückt und kopiere sie dort.'),
  rasch: v => { rasch = rasch === v ? '' : v; render(); }, mehr: () => { mehr.fehler = false; render(); },
  react: async (v, b) => {
    const d = S.feed.find(d => d.id === v), e = b.dataset.e; if (!d) return;
    rasch = ''; const on = d.react[S.me] !== e; if (on) d.react[S.me] = e; else delete d.react[S.me]; render(); talkUnder();
    try { await api('react', { p_token: token(), p_drink: v, p_emoji: on ? e : null }); } catch (x) { toast(say(x)); } sync(true);
  },
  comments: v => comments(v), week: showWeek, body,
  uncomment: v => { const c = under.list?.find(c => c.id === v), id = under.id; if (c) ask('Kommentar löschen?', `„${c.text}“ verschwindet für alle.`, 'Löschen', async () => { await api('uncomment', { p_token: token(), p_id: v }); mehr.am = 0; await sync(true); setTimeout(comments, 0, id); }); },
  sex: (v, b) => b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)),
  bodysave: () => {
    const kg = $('#b-kg').value.trim(), raw = $('#b-cm').value.trim().replace(',', '.'), cm = /^[12]\.\d{1,2}$/.test(raw) ? Math.round(raw * 100) : raw, pick = s => $(`${s} [aria-pressed=true]`).dataset.v;
    const bad = kg && !/^\d{2,3}$/.test(kg) ? 'gewicht' : cm && !/^\d{3}$/.test(cm) ? 'groesse' : ''; if (bad) { $('#b-err').textContent = ERR[bad]; return; }
    bodysave({ p_kg: kg ? +kg : null, p_cm: cm ? +cm : null, p_sex: pick('#b-sex') || null, p_food: +pick('#b-food') }, 'Gespeichert');
  },
  bodydel: () => bodysave({}, 'Deine Angaben sind gelöscht'),
  del: v => ask('Getränk löschen?', `Das Foto und die Punkte dafür verschwinden für alle.${S.kasten?.some(k => k.id === v) ? ' Auch der gewonnene Kasten Bier ist dann weg.' : ''}`, 'Löschen', async () => { await api('delete', { p_token: token(), p_drink: v }); mehr.am = 0; S.feed = S.feed.filter(x => x.id !== v); self.caches?.open('fotos').then(c => c.delete(`foto-${v}`)).catch(() => {}); sync(true); }),
  kick: v => S.players.some(p => p.id === v) && ask(`${nameOf(v)} entfernen?`, 'Alle Fotos und Punkte dieser Person werden gelöscht. Das geht nicht rückgängig.', 'Entfernen', async () => { await api('kick', { p_token: token(), p_player: v }); if (who === v) { who = null; album = false; } sync(true); }),
  step: (v, b) => { const n = want[v] = Math.min(99, Math.max(0, (want[v] ?? S.points[v]) + +b.dataset.n)); document.getElementById(`p-${v}`).textContent = n; clearTimeout(wait[v]); wait[v] = setTimeout(saveKind, 600, v); },
  addkind: () => {
    form('Neues Getränk', 'Es erscheint bei allen in der Auswahl.', 'Name', 'maxlength="16" placeholder="Jägermeister"', 'Hinzufügen', async v => {
      if (!v) throw new Error('name');
      await api('kind', { p_token: token(), p_kind: null, p_points: number($('#q-pts').value.trim()), p_name: v, p_icon: $('.icons [aria-pressed=true]').dataset.v });
      await sync(true); getraenke(); $('[data-do=addkind]').scrollIntoView({ block: 'center' }); toast('Getränk hinzugefügt'); return true;
    });
    $('#q-in').parentElement.insertAdjacentHTML('afterend', `<label>Punkte<input type="text" id="q-pts" inputmode="numeric" maxlength="2" value="2"></label><div class="icons" role="group" aria-label="Symbol">${Object.keys(KINDS).map(k => `<button type="button" data-do="icon" data-v="${k}" aria-label="${KINDS[k]}" aria-pressed="${k === 'shot'}">${icon(k)}</button>`).join('')}</div>`);
  },
  icon: (v, b) => sheet.querySelectorAll('.icons button').forEach(x => x.setAttribute('aria-pressed', x === b)),
  rename: v => {
    const old = kindName(v);
    form(`${old} umbenennen`, `Der neue Name gilt auch für alles, was schon eingetragen ist. Punkte und Symbol bleiben.`, 'Name', `maxlength="16" value="${esc(old)}"`, 'Speichern', async n => {
      if (!n) throw new Error('name');
      await api('kind_name', { p_token: token(), p_kind: v, p_name: n }); await sync(true); sorts(v); toast('Getränk umbenannt'); return true;
    });
  },
  drop: v => ask(`${kindName(v)} entfernen?`, 'Es verschwindet aus der Auswahl. Schon eingetragene Getränke behalten ihre Punkte.', 'Entfernen', async () => {
    clearTimeout(wait[v]); delete want[v];
    // Eine Datenbank ohne update-getraenke.sql lehnt feste Sorten auch für Tom ab
    try { await api('kind', { p_token: token(), p_kind: v, p_points: null }); } catch (e) { throw e.message === 'recht' && v in KINDS ? new Error('fehlt') : e; }
    await sync(true); setTimeout(sorts); toast('Getränk entfernt');
  }),
  points: v => {
    const d = S.feed.find(d => d.id === v), p = S.players.find(p => p.id === d?.player); if (!p) return;
    form('Punkte ändern', `${kindName(d.kind)} von ${p.name}. Gilt nur für diesen Eintrag.`, 'Punkte', `inputmode="numeric" maxlength="11" value="${d.points}"`, 'Speichern', async n => { await api('entry', { p_token: token(), p_drink: v, p_points: fotoPunkte(n) }); mehr.am = 0; sync(true); toast('Punkte geändert'); });
  },
  switch: v => { const [r] = runs.splice(+v, 1); runs.unshift(r); save(); S = null; who = null; sheet.close(); render(); sync(true); },
  other: () => { sheet.close(); adding = true; start(''); scrollTo(0, 0); },
  code: () => { const n = $('#f-name').value; pending = ''; adding = true; start(''); $('#f-name').value = n; $('#f-code').focus(); },
  back: () => { adding = false; pending = ''; history.replaceState(null, '', location.pathname); render(); sync(true); },
  fresh: () => form('Neue Runde', 'Du bist dort wieder Tom und Admin.', 'Name der Runde', 'maxlength="30"', 'Anlegen', async v => {
    if (!v) throw new Error('gruppe');
    const r = await api('new', { p_token: token(), p_group: v }); enter(r.token, r.group); tab = 'rang'; render(); await sync(true); invite(); return true;
  }),
  pin: () => form('PIN für Tom', 'Wer sich als Tom anmeldet, muss dann diese PIN eingeben. Andere Handys, die gerade als Tom angemeldet sind, werden abgemeldet. Leer lassen schaltet die PIN aus.', 'PIN (4 bis 8 Ziffern)', 'maxlength="8" inputmode="numeric" autocomplete="off"', 'Speichern', async v => {
    await api('pin', { p_token: token(), p_pin: v }); toast(v ? 'PIN gespeichert' : 'PIN ausgeschaltet');
  }),
  quit: () => ask('Dich aus der Runde löschen?', `Deine Fotos und Punkte verschwinden für alle. Das geht nicht rückgängig. ${S.players.length < 2 ? 'Weil du allein bist, wird auch die Runde gelöscht.' : 'Tritt danach wieder als Tom bei, dann bist du wieder Admin.'}`, 'Mich löschen', async () => {
    await api('leave', { p_token: token() }); drop(); tab = 'rang'; render(); sync(true); toast('Du bist aus der Runde gelöscht');
  }),
  leave: () => ask('Abmelden?', 'Deine Punkte bleiben. Mit dem Einladungslink und deinem Namen kommst du jederzeit wieder in dein Konto.', 'Abmelden', async () => { if (pushAn()) await pushWeg([token()]); drop(); render(); sync(true); }),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do]?.(b.dataset.v, b); });
document.addEventListener('submit', e => { if (e.target.id === 'c-form') { e.preventDefault(); comment(); } else if (e.target.id === 'g-form') { e.preventDefault(); play('guest'); } else submit(e); });
cam.addEventListener('change', picked); gal.addEventListener('change', picked);

// Kein Zoomen: Safari ignoriert die Angabe im Viewport, deshalb zusätzlich hier
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });

PLUS.start({ spiele: () => SPIELE.length, mehrDa, mehrLaden, $, sheet, state: () => S, token, api, esc, disc, icon, kindName, zahl, memo, open, polaroid, photo, pics, expired, calm, dayNo, streak, comments, render, CROSS, nam, offen: x => album === x, zu: v => DO.tab(v) });
RAD.init({ sheet, open, esc, calm, confetti, CROSS, ton: n => TON.play(n), waehlen: () => play('setup', null, { horse: true, rad: true }),
  bild: name => { const p = S.players.find(p => p.name === name); return { img: radKopf(p), farbe: (p ? color(p.id) : COLORS[[...name].length % COLORS.length])[0] }; } });
// Köpfe fürs Glücksrad: einmal laden, dann malt es sich neu
const koepfe = {};
function radKopf(p) {
  const a = p && p.pic && av[p.id]; if (!a) return null; const k = koepfe[p.id]; if (k?.src === a.src) return k.complete ? k : null;
  const i = koepfe[p.id] = new Image(); i.onload = () => RAD.neu(); i.src = a.src; return null;
}
FEEDBACK.start({ $, sheet, state: () => S, token, api, say, esc, open, ask, toast, uuid, line, render, CROSS, netz: ERR.netz, offen: () => album === 'feedback', zeigen: () => { who = S.me; album = 'feedback'; render(); scrollTo(0, 0); } });
TEAM.start({ $, sheet, state: () => S, token, api, say, esc, nam, disc, zahl, lang, open, toast, calm, confetti, render, CROSS, ton: n => TON.play(n), free: () => tab === 'rang' && !who && !adding });

// ---------- Los ----------
async function boot() {
  const m = location.hash.match(LINK);
  if (m?.[1]) {
    history.replaceState(null, '', location.pathname);
    if (!runs.some(r => r.token === m[2]) && !dead().includes(m[2])) enter(m[2], 'Deckel');
  } else if (m) {
    // Das Symbol auf dem Home-Bildschirm enthält oft den Einladungslink. Wer in dieser Runde schon angemeldet ist, bleibt es.
    const code = m[2].toUpperCase();
    for (const r of runs) if (!r.code) {
      try { r.code = (await api('state', { p_token: r.token, p_since: null, p_version: 0 }))?.code; }
      catch (e) { if (e.message !== 'zugang') r.code = code; }      // ohne Netz lieber angemeldet bleiben
    }
    const i = runs.findIndex(r => r.code === code);
    if (i >= 0) { const [r] = runs.splice(i, 1); runs.unshift(r); save(); S = null; adding = false; }
    else { pending = code; adding = true; }
  }
  warteLaden(); standLoad();
  if (adding) start(); else { render(); sync(true); }
}
// Neue Version sofort holen, sonst zeigt das Handy bis zu 10 Minuten die alte
async function update() {
  try {
    const find = t => t.match(/app\.js\?v=(\d+)/)?.[1], now = find($('script[src*="app.js"]').src);
    const next = find(await (await fetch(location.pathname, { cache: 'reload' })).text());
    if (!next || next === now || sheet.open || unterwegs.size || adding || !token() || sessionStorage.neu === next) return;
    sessionStorage.neu = next; location.reload();
  } catch {}
}
document.addEventListener('visibilitychange', () => document.hidden || update());
addEventListener('hashchange', () => { if (LINK.test(location.hash) && !onHome) boot(); });
SILVESTER.start({
  tageszeit: daytime, neu: () => S && render(), toast, bereit: () => !!S && !adding && !document.querySelector('.fly'), dabei: () => !!S && imFest(S.me),
  zeigen: () => { range('alles'); tab = 'rang'; boardOf = 'drinks'; who = null; album = false; fresh = true; render(); scrollTo(0, 0); },
});
boot().then(update).then(pushTreu);
// Die App selbst liegt auf dem Handy, damit sie auch ohne Empfang startet (sw.js)
navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
navigator.storage?.persist?.().catch(() => {});
}
