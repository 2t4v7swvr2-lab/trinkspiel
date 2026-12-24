'use strict';
{
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), sheet = $('#sheet'), cam = $('#cam'), gal = $('#gal');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KINDS = { bier: 'Bier', radler: 'Radler', wein: 'Wein', sekt: 'Sekt', shot: 'Shot', longdrink: 'Longdrink', cocktail: 'Cocktail', anderes: 'Anderes', wasser: 'Wasser' };
const COLORS = ['#a3142f', '#1d5fa8', '#1f7a4d', '#b34a00', '#6a3aa5', '#0d7680', '#b0246e', '#5a4a1e'];
const ERR = {
  zugang: 'Dein Zugang gilt nicht mehr. Tritt der Runde neu bei.', name: 'Der Name braucht 1 bis 16 Zeichen.',
  name_vergeben: 'Der Name ist in dieser Runde schon vergeben.', gruppe: 'Gib der Runde einen Namen.',
  code: 'Diesen Code gibt es nicht. Schau noch mal nach.', voll: 'Die Runde ist voll (50 Leute).',
  zu_viele: 'Heute wurden zu viele Runden angelegt. Versuch es morgen.', foto: 'Das Foto ließ sich nicht verwenden. Mach ein neues.',
  zu_schnell: 'Langsam! Höchstens 3 Getränke pro Minute.', recht: 'Das darf nur, wer die Runde angelegt hat.',
  fehlt: 'Das ist noch nicht freigeschaltet.',
  netz: 'Keine Verbindung. Versuch es gleich noch mal.',
};

// ---------- Speicher & Server ----------
const load = () => { try { return JSON.parse(localStorage.deckel) || []; } catch { return []; } };
let runs = load();                       // [{token, name}], die erste ist die aktive Runde
const save = () => { try { localStorage.deckel = JSON.stringify(runs); } catch {} };
const enter = (token, name) => { runs = [{ token, name }, ...runs.filter(r => r.token !== token)]; save(); S = null; };

async function api(fn, args) {
  const { url, key } = window.DECKEL;
  let r;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
  try {
    r = await fetch(`${url}/rest/v1/rpc/deckel_${fn}`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: stop.signal,
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (r.ok) return data;
    const msg = data?.code === 'PGRST202' ? 'fehlt' : data?.message;
    throw Object.assign(new Error(msg), { known: msg in ERR });
  } catch (e) {
    throw e.known ? e : new Error('netz');
  } finally { clearTimeout(timer); }
}
const say = e => ERR[e.message] || ERR.netz;
const token = () => runs[0]?.token;

let S = null, tab = 'rang', span = 'heute', busy = false, offline = false;

// Ein Tag geht bis 6 Uhr morgens, damit eine Nacht zusammenbleibt.
function since() {
  if (span === 'alles') return null;
  const d = new Date(); d.setHours(d.getHours() - 6);
  if (span === 'woche') d.setDate(d.getDate() - 6);
  d.setHours(6, 0, 0, 0);
  return d.toISOString();
}
let lastSince;
async function sync(force) {
  const t = token(), s = since();
  if (!t || (busy && !force)) return;
  busy = true;
  try {
    const fresh = force || !S || s !== lastSince;
    const d = await api('state', { p_token: t, p_since: s, p_version: fresh ? 0 : S.version });
    if (t !== token() || s !== since()) return;
    const back = offline; offline = false;
    if (d) { S = d; lastSince = s; if (runs[0].name !== d.name) { runs[0].name = d.name; save(); } }
    if (d || back) render();
  } catch (e) {
    if (t !== token()) return;
    if (e.message === 'zugang') { runs.shift(); save(); S = null; toast(say(e)); render(); }
    else if (!offline) { offline = true; render(); }
  } finally { busy = false; }
}
setInterval(() => document.hidden || sync(), 5000);
document.addEventListener('visibilitychange', () => document.hidden || sync());

// ---------- Zeichnungen ----------
const I = {
  bier: '<path d="M10 14h20v22H10z" fill="#f2a71b"/><path d="M30 18h5v12h-5" fill="none" stroke="#f6ead2" stroke-width="3"/><path d="M8 14c0-5 4-7 7-5 2-4 9-4 11 0 4-1 7 2 6 6H8z" fill="#fff"/><path d="M16 20v11M23 20v11" stroke="#d98a08" stroke-width="2.5"/>',
  radler: '<path d="M12 6h16l-2 30H14z" fill="#ffe27a"/><path d="M12 6h16l-.4 6H12.4z" fill="#fff"/><circle cx="29" cy="12" r="7" fill="#d9e021"/><circle cx="29" cy="12" r="4.5" fill="#f7fbb0"/>',
  wein: '<path d="M11 5h18c2 12-3 17-9 17S9 17 11 5z" fill="#f6ead2"/><path d="M11 12h18c0 7-4 10-9 10s-9-3-9-10z" fill="#c2183c"/><path d="M20 22v12M13 35h14" stroke="#f6ead2" stroke-width="3" stroke-linecap="round"/>',
  sekt: '<path d="M15 4h10l-1 17c0 3-8 3-8 0z" fill="#fff3c4"/><path d="M15.3 9h9.4l-.7 12c0 3-8 3-8 0z" fill="#f5cf5b"/><path d="M20 23v11M14 35h12" stroke="#f6ead2" stroke-width="3" stroke-linecap="round"/><circle cx="19" cy="13" r="1.2" fill="#fff"/><circle cx="21.5" cy="17" r="1.2" fill="#fff"/>',
  shot: '<path d="M10 10h20l-3 24H13z" fill="#f6ead2"/><path d="M11.2 17h17.6l-2 13H13.2z" fill="#3fae6a"/>',
  longdrink: '<path d="M11 8h17l-1 28H12z" fill="#cfeaf2"/><path d="M11.4 14h16.2L27 36H12z" fill="#e8743b"/><path d="M15 18h6v6h-6zM19 26h6v6h-6z" fill="#ffd9c2"/><path d="M23 24 28 2" stroke="#ff5c7a" stroke-width="3"/>',
  cocktail: '<path d="M5 9h30L20 24z" fill="#f6ead2"/><path d="M9 13h22L20 24z" fill="#ff6f91"/><path d="M20 24v10M13 35h14" stroke="#f6ead2" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="9" r="4" fill="#d3172e"/>',
  anderes: '<path d="M16 3h8v9l4 5v19H12V17l4-5z" fill="#4f9d76"/><path d="M12 21h16v9H12z" fill="#f6ead2"/><path d="M16 3h8v4h-8z" fill="#ffd93b"/>',
  wasser: '<path d="M11 7h18l-2 29H13z" fill="#dff4fb"/><path d="M11.6 15h16.8L27 36H13z" fill="#57b7e0"/>',
};
const icon = k => `<svg viewBox="0 0 40 40" aria-hidden="true">${I[k] || I.anderes}</svg>`;
const EDGE = Array.from({ length: 145 }, (_, i) => { const a = i / 144 * 2 * Math.PI, r = 97 + 2.6 * Math.cos(a * 24); return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`; }).join(' ');
function tally(n, x, y, h, gap, color, w) {          // Striche wie auf dem Bierdeckel, jeder fünfte quer
  const max = Math.min(n, 25); let out = '';
  for (let i = 0; i < max; i++) {
    const g = Math.floor(i / 5), k = i % 5, gx = x + g * gap * 5.4;
    out += k < 4 ? `<path d="M${gx + k * gap} ${y}l${i % 2 ? .6 : -.6} ${h}"/>` : `<path d="M${gx - gap * .6} ${y + h * .8}L${gx + gap * 3.6} ${y + h * .2}"/>`;
  }
  return `<g stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none">${out}</g>`;
}
const tallyWidth = (n, gap) => { n = Math.min(n, 25); if (!n) return 0; const g = Math.floor((n - 1) / 5), k = Math.min((n - 1) % 5, 3); return g * gap * 5.4 + k * gap; };
const color = id => COLORS[[...S.players].sort((a, b) => a.id < b.id ? -1 : 1).findIndex(p => p.id === id) % COLORS.length] || COLORS[0];
const disc = p => `<svg class="disc" viewBox="0 0 200 200" aria-hidden="true"><polygon points="${EDGE}" fill="#f6ead2"/><circle cx="100" cy="100" r="80" fill="${color(p.id)}"/><text x="100" y="132" text-anchor="middle" font-size="92" font-family="Lilita,Arial Black" fill="#f6ead2">${esc([...p.name][0]?.toUpperCase())}</text></svg>`;
function mat(p) {
  const c = color(p.id), n = p.drinks, size = Math.min(34, 230 / Math.max([...p.name].length, 1));
  return `<svg class="mat" viewBox="0 0 200 200" role="img" aria-label="Platz 1: ${esc(p.name)} mit ${p.points} Punkten">
    <ellipse cx="103" cy="107" rx="97" ry="96" fill="#16040b"/><polygon points="${EDGE}" fill="#f6ead2"/>
    <circle cx="100" cy="100" r="86" fill="none" stroke="${c}" stroke-width="5"/>
    <path d="M78 42l4-18 10 9 8-14 8 14 10-9 4 18z" fill="${c}"/>
    <g text-anchor="middle" font-family="Lilita,Arial Black" fill="${c}"><text x="100" y="74" font-size="${size}">${esc(p.name)}</text>
    <text x="100" y="131" font-size="60">${p.points}</text><text x="100" y="147" font-size="14">${p.points === 1 ? 'Punkt' : 'Punkte'}</text></g>
    ${tally(n, 100 - tallyWidth(n, 4.4) / 2, 154, 16, 4.4, '#2a0a16', 1.8)}</svg>`;
}
const CAMERA = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3 8h5l2-3h8l2 3h5v15H3z" fill="currentColor"/><circle cx="14" cy="15" r="5.5" fill="#ffd93b"/><circle cx="14" cy="15" r="3" fill="currentColor"/></svg>';

// ---------- Ansichten ----------
function render() {
  if (adding) return;                    // Formular nicht durch neue Daten überschreiben
  if (!token()) return start();
  if (!S) { app.innerHTML = `<div class="empty stack"><h1>${esc(runs[0].name)}</h1><p class="dim">${offline ? ERR.netz : 'Runde wird geladen …'}</p></div>`; return; }
  const y = scrollY;
  app.innerHTML = `<header><h1>${esc(S.name)}</h1><button class="pill" data-do="group">Einladen</button></header>
    ${offline ? '<p class="err">Keine Verbindung, der Stand kann alt sein.</p>' : ''}
    ${tab === 'rang' ? board() : feed()}
    <nav><div><button data-do="tab" data-v="rang" ${tab === 'rang' ? 'aria-current="page"' : ''}>Rangliste</button>
    <button class="shoot" data-do="shoot">${CAMERA}Getränk</button>
    <button data-do="tab" data-v="fotos" ${tab === 'fotos' ? 'aria-current="page"' : ''}>Fotos</button></div></nav>`;
  scrollTo(0, y);
  app.querySelectorAll('img[data-id]').forEach(i => eye.observe(i));
}
function board() {
  const seg = `<div class="seg">${[['heute', 'Heute'], ['woche', '7 Tage'], ['alles', 'Gesamt']].map(([v, t]) => `<button data-do="span" data-v="${v}" aria-pressed="${span === v}">${t}</button>`).join('')}</div>`;
  const ps = S.players, any = ps.some(p => p.points > 0 || p.drinks > 0);
  const rank = p => 1 + ps.filter(q => q.points > p.points).length;
  return seg + (any ? mat(ps[0]) : `<div class="empty stack"><h2>Noch ein leerer Deckel</h2><p class="dim">Fotografiere dein erstes Getränk und hol dir die ersten Punkte.</p></div>`) +
    `<ol class="board">${ps.map(p => `<li class="${p.id === S.me ? 'me' : ''}"><span class="num rank">${any ? rank(p) : '–'}</span>${disc(p)}<span><b>${esc(p.name)}</b>
      <svg class="tally" width="${tallyWidth(p.drinks, 5) + 8}" height="20" role="img" aria-label="${p.drinks} Getränke">${tally(p.drinks, 4, 3, 14, 5, 'currentColor', 2)}</svg></span>
      <span class="num pts">${p.points}</span>${p.id === S.me ? '<button class="kick" data-do="quit" aria-label="Mich löschen">×</button>' : S.admin ? `<button class="kick" data-do="kick" data-v="${esc(p.id)}" aria-label="${esc(p.name)} entfernen">×</button>` : '<span></span>'}</li>`).join('')}</ol>` +
    (ps.length < 2 ? '<button class="alt" data-do="group">Freunde einladen</button>' : '');
}
const when = iso => { const d = new Date(iso), t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `${t} Uhr` : `${d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })}, ${t} Uhr`; };
function feed() {
  if (!S.feed.length) return '<div class="empty stack"><h2>Noch keine Fotos</h2><p class="dim">Hier landet jedes Getränk der Runde.</p></div>';
  return S.feed.map(d => {
    const p = S.players.find(p => p.id === d.player); if (!p) return '';
    const mine = d.cheers.includes(S.me), what = d.label ? `${d.label} (${KINDS[d.kind] || 'Getränk'})` : KINDS[d.kind] || 'Getränk';
    return `<article class="post"><div class="who">${disc(p)}<div><b>${esc(p.name)}</b><div class="small dim">${esc(what)}, ${when(d.at)}</div></div><span class="num">+${d.points}</span></div>
      <img class="pic" data-id="${esc(d.id)}" alt="Foto: ${esc(what)} von ${esc(p.name)}" ${pics[d.id] ? `src="${pics[d.id]}"` : ''}>
      <div class="acts"><button data-do="cheer" data-v="${esc(d.id)}" aria-pressed="${mine}">Prost${d.cheers.length ? ` ${d.cheers.length}` : ''}</button>
      ${d.player === S.me || S.admin ? `<button class="del" data-do="del" data-v="${esc(d.id)}">Löschen</button>` : ''}</div></article>`;
  }).join('');
}

// Fotos erst laden, wenn man hinscrollt, und auf dem Handy behalten
const pics = {}, loading = new Set();
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const eye = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { eye.unobserve(e.target); photo(e.target); } }), { rootMargin: '400px' });
async function photo(img) {
  const id = img.dataset.id;
  if (pics[id] || loading.has(id)) return;
  img.src = EMPTY; loading.add(id);
  try {
    const box = await self.caches?.open('fotos').catch(() => null), key = `foto-${id}`;
    let data = await (await box?.match(key))?.text();
    if (!data) { data = await api('photo', { p_token: token(), p_drink: id }); if (data) box?.put(key, new Response(data)).catch(() => {}); }
    if (!data?.startsWith('data:image/jpeg;base64,')) return;
    pics[id] = data;
    app.querySelectorAll('img[data-id]').forEach(i => { if (i.dataset.id === id) i.src = data; });
  } catch { setTimeout(() => app.querySelectorAll('img[data-id]').forEach(i => { if (i.dataset.id === id) eye.observe(i); }), 5000); }
  finally { loading.delete(id); }
}

function start(code = pending) {
  const demo = `<svg viewBox="0 0 200 200" aria-hidden="true"><ellipse cx="104" cy="108" rx="97" ry="96" fill="#6d0a1d"/><polygon points="${EDGE}" fill="#f6ead2"/><circle cx="100" cy="100" r="86" fill="none" stroke="#a3142f" stroke-width="4"/><text x="100" y="82" text-anchor="middle" font-size="44" font-family="Lilita,Arial Black" fill="#a3142f">Deckel</text>${tally(17, 57, 98, 34, 5.6, '#2a0a16', 2.6)}</svg>`;
  app.innerHTML = `<div class="hero">${demo}</div><div id="start" class="stack">
    <div><h1>${code ? 'Komm in die Runde' : 'Wer hat die meisten Striche?'}</h1><p class="dim">Getränk fotografieren, Punkte kassieren, Rangliste anführen.</p></div>
    <form id="f" class="stack" autocomplete="off">
      ${mode === 'new' ? '<label>Name der Runde<input type="text" id="f-group" maxlength="30" placeholder="Silvester bei Mia" required></label>'
        : `<label>Code oder Einladungslink<input type="text" id="f-code" value="${esc(code)}" autocapitalize="characters" autocorrect="off" spellcheck="false" required></label>`}
      <label id="l-name">Dein Name<input type="text" id="f-name" maxlength="16" autocomplete="nickname" required></label>
      <label class="check"><input type="checkbox" id="f-age" required>Ich bin mindestens 18 Jahre alt.</label>
      <p class="err" id="f-err" role="alert"></p>
      <button class="go">${mode === 'new' ? 'Runde starten' : 'Mitspielen'}</button></form>
    <button class="alt" data-do="mode">${mode === 'new' ? 'Ich habe einen Code' : 'Eigene Runde anlegen'}</button>
    ${runs.length ? '<button class="link" data-do="back">Zurück zu meiner Runde</button>' : ''}</div>`;
}
let mode = 'new', pending = '', adding = false;

const LINK = /#(ich=)?([A-Za-z0-9]+)\s*$/;
async function submit(ev) {
  ev.preventDefault();
  const btn = $('.go', ev.target), err = $('#f-err'); btn.disabled = true; err.textContent = '';
  try {
    const name = $('#f-name').value; let r;
    if (mode === 'new') r = await api('create', { p_group: $('#f-group').value, p_name: name });
    else { const v = $('#f-code').value.trim(); r = await api('join', { p_code: v.match(LINK)?.[2] || v, p_name: name }); }
    enter(r.token, r.group); pending = ''; adding = false; tab = 'rang';
    history.replaceState(null, '', location.pathname);
    render(); scrollTo(0, 0); await sync(true);
    if (mode === 'new') group();
  } catch (e) { err.textContent = say(e); btn.disabled = false; }
}

// ---------- Getränk eintragen ----------
let draft = null;
async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    for (const [side, q] of [[1000, .7], [900, .6], [720, .55], [560, .5]]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length < 200000) return d;
    }
  } finally { URL.revokeObjectURL(url); }
  throw new Error('foto');
}
async function picked(ev) {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f || !S) return;
  try { const photo = await shrink(f); draft = { id: draft?.id || uuid(), photo, kind: draft?.kind || '', label: draft?.label || '' }; drink(); }
  catch { toast(ERR.foto); }
}
const uuid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join(''); };
function drink() {
  open(`<div class="top"><h2>Was ist das?</h2><button data-do="close">Abbrechen</button></div>
    <img class="shot" id="shot" alt="Dein Foto">
    <div class="kinds">${Object.entries(KINDS).map(([k, t]) => `<button data-do="kind" data-v="${k}" aria-pressed="${draft.kind === k}">${icon(k)}${t}<small>${pt(S.points[k])}</small></button>`).join('')}</div>
    <label>Genauer (freiwillig)<input type="text" id="d-label" maxlength="40" placeholder="z. B. Aperol Spritz"></label>
    <p class="err" id="d-err" role="alert"></p><button class="go" id="d-go" data-do="send"></button><button class="link" data-do="again">Neues Foto</button>`);
  $('#shot').src = draft.photo; $('#d-label').value = draft.label; ready();
}
const pt = n => `${n} ${n === 1 ? 'Punkt' : 'Punkte'}`;
function ready() { const b = $('#d-go'); b.disabled = !draft.kind; b.textContent = draft.kind ? `${pt(S.points[draft.kind])} eintragen` : 'Wähle dein Getränk'; }
async function send() {
  const b = $('#d-go'), d = draft; b.disabled = true; b.textContent = 'Wird eingetragen …'; $('#d-err').textContent = '';
  d.label = $('#d-label').value;
  try {
    const n = await api('drink', { p_token: token(), p_id: d.id, p_kind: d.kind, p_label: d.label, p_photo: d.photo });
    pics[d.id] = d.photo; draft = null; sheet.close(); toast(d.kind === 'wasser' ? `Gute Idee! +${pt(n)}` : `Prost! +${pt(n)}`); sync(true);
  } catch (e) { if (draft === d && sheet.open) { $('#d-err').textContent = say(e); ready(); } }
}

// ---------- Runde ----------
const base = () => location.origin + location.pathname;
function group() {
  open(`<div class="top"><h2>Freunde einladen</h2><button data-do="close">Fertig</button></div>
    <p class="dim">Schick den Link herum. Jeder öffnet ihn auf dem eigenen Handy und tippt nur seinen Namen ein.</p>
    <p class="num code">${esc(S.code)}</p><button class="go" data-do="share">Einladungslink schicken</button>
    <h3>Mitspieler</h3><div>${S.players.map(p => `<div class="row"><span>${esc(p.name)}${p.admin ? ' <span class="dim">(Leitung)</span>' : ''}</span>${S.admin && p.id !== S.me ? `<button class="dim" data-do="kick" data-v="${esc(p.id)}">Entfernen</button>` : ''}</div>`).join('')}</div>
    <h3>Punkte pro Getränk</h3>
    <div>${Object.entries(KINDS).map(([k, t]) => `<div class="row"><span>${t}</span>${S.admin ? `<span class="step"><button data-do="step" data-v="${k}" data-n="-1" aria-label="${t}: weniger">−</button><b id="p-${k}">${S.points[k]}</b><button data-do="step" data-v="${k}" data-n="1" aria-label="${t}: mehr">+</button></span>` : `<b>${S.points[k]}</b>`}</div>`).join('')}</div>
    ${S.admin ? '<p class="small dim">Neue Werte gelten ab dem nächsten Getränk.</p>' : ''}
    <h3>Dieses Handy</h3>
    <button class="alt" data-do="home">Auf den Home-Bildschirm</button>
    ${runs.slice(1).map((r, i) => `<button class="alt" data-do="switch" data-v="${i + 1}">Wechseln zu „${esc(r.name)}“</button>`).join('')}
    <button class="alt" data-do="other">Weitere Runde starten oder beitreten</button>
    <button class="alt" data-do="quit">Mich aus der Runde löschen</button>
    <button class="link" data-do="leave">Nur von diesem Handy abmelden</button>`);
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
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast('Kopieren ging nicht. Gib den Code weiter.'); }
}
async function share() {
  const url = `${base()}#${S.code}`;
  if (navigator.share) { try { await navigator.share({ title: 'Deckel', text: `Spiel mit in der Runde „${S.name}“:`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy(url, 'Einladungslink kopiert');
}
function ask(title, text, yes, run) {
  open(`<h2>${esc(title)}</h2><p>${esc(text)}</p><p class="err" id="q-err" role="alert"></p><button class="go" id="q-go">${esc(yes)}</button><button class="alt" data-do="close">Abbrechen</button>`);
  $('#q-go').onclick = async e => { e.target.disabled = true; try { await run(); sheet.close(); } catch (x) { $('#q-err').textContent = say(x); e.target.disabled = false; } };
}
function open(html) { onHome = false; sheet.innerHTML = `<div class="stack">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }

let stepT, saving;
const savePoints = () => { const p = { ...S.points }; saving = api('points', { p_token: token(), p_points: p }).then(() => sync(true)).catch(e => { toast(say(e)); sync(true); }); };
const DO = {
  tab: v => { tab = v; render(); scrollTo(0, 0); },
  span: v => { span = v; sync(true); render(); },
  shoot: () => { draft = null; if (navigator.maxTouchPoints) { open(`<div class="top"><h2>Foto vom Getränk</h2><button data-do="close">Abbrechen</button></div><button class="go" data-do="cam">Kamera öffnen</button><button class="alt" data-do="gal">Aus meinen Fotos wählen</button>`); } else gal.click(); },
  cam: () => cam.click(), gal: () => gal.click(),
  again: () => { draft.label = $('#d-label').value; navigator.maxTouchPoints ? cam.click() : gal.click(); },
  kind: (v, b) => { draft.kind = v; sheet.querySelectorAll('.kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); ready(); },
  send, group, share, home,
  close: () => sheet.close(),
  mine: () => copy(`${base()}#ich=${token()}`, 'Zugang kopiert. Nur für dich!'),
  cheer: async v => {
    const d = S.feed.find(d => d.id === v); if (!d) return;
    d.cheers = d.cheers.includes(S.me) ? d.cheers.filter(x => x !== S.me) : [...d.cheers, S.me]; render();
    try { await api('cheer', { p_token: token(), p_drink: v }); } catch (e) { toast(say(e)); } sync(true);
  },
  del: v => ask('Getränk löschen?', 'Foto und Punkte verschwinden für alle.', 'Löschen', async () => { await api('delete', { p_token: token(), p_drink: v }); self.caches?.open('fotos').then(c => c.delete(`foto-${v}`)).catch(() => {}); sync(true); }),
  kick: v => ask(`${S.players.find(p => p.id === v)?.name} entfernen?`, 'Alle Fotos und Punkte dieser Person werden gelöscht. Das geht nicht rückgängig.', 'Entfernen', async () => { await api('kick', { p_token: token(), p_player: v }); sync(true); }),
  step: (v, b) => { const n = Math.min(20, Math.max(0, S.points[v] + +b.dataset.n)); S.points = { ...S.points, [v]: n }; $(`#p-${v}`).textContent = n; clearTimeout(stepT); stepT = setTimeout(savePoints, 600); },
  switch: v => { const [r] = runs.splice(+v, 1); runs.unshift(r); save(); S = null; sheet.close(); render(); sync(true); },
  other: () => { sheet.close(); adding = true; mode = 'new'; start(''); scrollTo(0, 0); },
  back: () => { adding = false; pending = ''; history.replaceState(null, '', location.pathname); render(); sync(true); },
  mode: () => { mode = mode === 'new' ? 'join' : 'new'; start(); },
  quit: () => {
    const last = S.players.length < 2, solo = S.admin && !S.players.some(p => p.admin && p.id !== S.me);
    ask('Dich aus der Runde löschen?', `Deine Fotos und Punkte verschwinden für alle. Das geht nicht rückgängig. ${last ? 'Weil du allein bist, wird auch die Runde gelöscht.' : solo ? 'Die Leitung bekommt, wer nach dir am längsten dabei ist.' : ''}`, 'Mich löschen', async () => {
      await api('leave', { p_token: token() }); runs.shift(); save(); S = null; tab = 'rang'; render(); sync(true); toast('Du bist aus der Runde gelöscht');
    });
  },
  leave: () => ask('Abmelden?', 'Deine Punkte bleiben in der Runde. Ohne deinen kopierten Zugang kommst du hier aber nicht mehr als du selbst hinein.', 'Abmelden', async () => { runs.shift(); save(); S = null; render(); sync(true); }),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b.dataset.v, b); });
document.addEventListener('submit', submit);
cam.addEventListener('change', picked); gal.addEventListener('change', picked);

// ---------- Los ----------
function boot() {
  const m = location.hash.match(LINK);
  if (m?.[1]) {
    history.replaceState(null, '', location.pathname);
    if (!runs.some(r => r.token === m[2])) enter(m[2], 'Deckel');
  } else if (m) {
    pending = m[2].toUpperCase(); mode = 'join'; adding = true;
  }
  if (adding) start(); else { render(); sync(true); }
}
// Neue Version sofort holen, sonst zeigt das Handy bis zu 10 Minuten die alte
async function update() {
  try {
    const find = t => t.match(/app\.js\?v=(\d+)/)?.[1], now = find($('script[src*="app.js"]').src);
    const next = find(await (await fetch(location.pathname, { cache: 'reload' })).text());
    if (!next || next === now || sheet.open || adding || !token() || sessionStorage.neu === next) return;
    sessionStorage.neu = next; location.reload();
  } catch {}
}
document.addEventListener('visibilitychange', () => document.hidden || update());
addEventListener('hashchange', () => { if (LINK.test(location.hash) && !onHome) boot(); });
boot(); update();
}
