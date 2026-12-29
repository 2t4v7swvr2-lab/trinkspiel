'use strict';
// Heute-Leiste, Bildergeschichten, Rückblick auf die letzte Nacht, Filter der Fotowand, Statistik, Schnellwahl und Einführung.
// Rechnet alles aus dem Stand der Runde (die letzten 200 Einträge), nur die Statistik fragt den Server (update-statistik.sql).
// app.js reicht über PLUS.start(...) herein, was gebraucht wird. Eigene Datei wie team.js.
const PLUS = (() => {
  let A; const S = () => A.state(), $ = (s, r) => A.$(s, r), H = 36e5;
  const person = id => S().players.find(p => p.id === id), heute = () => A.dayNo(Date.now());
  const vonTag = tag => S().feed.filter(d => A.dayNo(d.at) === tag && person(d.player)).sort((a, b) => a.at < b.at ? -1 : 1);      // älteste zuerst
  const zeit = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const anz = (n, eins, viele) => `${A.zahl(n)} ${n === 1 ? eins : viele}`, getraenke = n => anz(n, 'Getränk', 'Getränke');
  const zaehl = (l, f) => { const o = {}; for (const x of l) { const k = f(x); o[k] = (o[k] || 0) + 1; } return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const PFEIL = '<i aria-hidden="true">›</i>', beliebt = d => Object.keys(d.react).length * 2 + (d.comments || 0);
  const bild = (d, cls = '') => A.expired(d) ? `<span class="photo faded ${cls}">${A.icon(d.kind)}</span>` : `<img class="photo ${cls}" data-id="${A.esc(d.id)}" alt="Foto von ${A.esc(person(d.player)?.name)}" ${A.pics[d.id] ? `src="${A.pics[d.id]}"` : ''}>`;
  const laden = () => A.sheet.querySelectorAll('img[data-id]').forEach(i => { if (A.pics[i.dataset.id]) i.src = A.pics[i.dataset.id]; else A.photo(i); });

  // ---------- Heute-Leiste ----------
  // Wer heute schon etwas eingetragen hat, der Neueste zuerst. Ein bunter Ring heißt: noch nicht angesehen.
  const gesehen = () => A.memo('deckel-gesehen') || {};
  function leiste() {
    const l = vonTag(heute()), letzte = {}; for (const d of l) letzte[d.player] = d;
    const me = S().me, leute = Object.values(letzte).sort((a, b) => b.at < a.at ? -1 : 1), g = gesehen();
    if (!leute.length) return '';
    const vor = t => { const m = Math.floor((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'gerade' : m < 60 ? `${m} Min` : zeit(t); };
    return `<div class="heute" data-rolle="heute" role="group" aria-label="Heute unterwegs">${letzte[me] ? '' : `<button data-do="shoot"><span class="um leer">${A.disc(person(me))}<em>+</em></span><b>Du</b><small>noch nichts</small></button>`}${leute.map(d => `<button data-do="story" data-v="${A.esc(d.player)}" aria-label="Fotos von heute: ${A.esc(person(d.player).name)}"><span class="um ${g[d.player] === d.id ? '' : 'neu'}">${A.disc(person(d.player))}<em>${A.icon(d.kind)}</em></span><b>${d.player === me ? 'Du' : A.esc(person(d.player).name)}</b><small>${vor(d.at)}</small></button>`).join('')}</div>`;
  }

  // ---------- Unter dem Podium: Abstand und Wasser ----------
  function abstand() {
    const ps = S().players, me = person(S().me); if (!me || me.points < 1 || ps.length < 2) return '';
    const vorn = ps.filter(p => p.points > me.points).sort((a, b) => a.points - b.points)[0], hinten = ps.filter(p => p.id !== me.id && p.points <= me.points).sort((a, b) => b.points - a.points)[0];
    const d = vorn ? vorn.points - me.points : me.points - hinten.points, name = A.esc((vorn || hinten).name), punkte = anz(d, 'Punkt', 'Punkte');
    return `<p class="abstand">${A.disc(vorn || me)}<span>${vorn ? `<b>${punkte}</b> hinter ${name}` : d ? `<b>${punkte}</b> vor ${name}` : `<b>Gleichauf</b> mit ${name}`}</span></p>`;
  }
  // Ab drei Getränken seit dem letzten Wasser, aber nur, solange der Abend noch läuft
  function wasser() {
    if (!('wasser' in S().points)) return '';
    const l = vonTag(heute()).filter(d => d.player === S().me), n = l.length - 1 - l.findLastIndex(d => d.kind === 'wasser');
    return n < 3 || Date.now() - new Date(l.at(-1).at) > 3 * H ? '' : `<button class="tipp" data-do="wasser">${A.icon('wasser')}<span><b>Zeit für ein Wasser?</b><small>${n} Getränke ohne Wasser</small></span><em>Eintragen</em></button>`;
  }
  const plusHeute = id => { const n = vonTag(heute()).reduce((a, d) => a + (d.player === id ? d.points : 0), 0); return n ? ` <span class="auf">heute +${A.zahl(n)}</span>` : ''; };

  // ---------- Bildergeschichte ----------
  // Tippen rechts geht weiter, links zurück, halten hält an. Läuft von selbst weiter, außer bei „Bewegung reduzieren“.
  let folien = [], stelle = 0, danach = null;
  function zeige(l, ende) {
    folien = l; stelle = 0; danach = ende;
    A.open(`<div class="st-balken" aria-hidden="true">${l.map(() => '<i><b></b></i>').join('')}</div><button class="shut" data-do="close" aria-label="Schließen">${A.CROSS}</button><div class="st-buehne" aria-live="polite"></div><button class="st-zurueck" aria-label="Zurück"></button><button class="st-weiter" aria-label="Weiter"></button>`, 'story');
    const halt = v => A.sheet.classList.toggle('halt', v);
    let ab = 0;
    for (const [q, d] of [['.st-zurueck', -1], ['.st-weiter', 1]]) { const b = $(q, A.sheet); b.onpointerdown = () => { ab = Date.now(); halt(true); }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => halt(false); b.oncontextmenu = e => e.preventDefault(); b.onclick = e => { if (!e.detail || Date.now() - ab < 350) geh(d); }; }
    $('.st-balken', A.sheet).addEventListener('animationend', () => geh(1));
    male();
  }
  function geh(d) { if (!A.sheet.classList.contains('story')) return; if (stelle + d >= folien.length) return A.sheet.close(); stelle = Math.max(0, stelle + d); male(); }
  function male() {
    const f = folien[stelle], b = $('.st-buehne', A.sheet); b.innerHTML = f.html; b.className = `st-buehne ${f.cls || ''}`; f.da?.();
    A.sheet.querySelectorAll('.st-balken i').forEach((x, i) => { x.className = i < stelle ? 'voll' : i === stelle ? 'jetzt' : ''; x.style.setProperty('--dauer', `${f.ms || 5000}ms`); });
    laden(); const n = folien[stelle + 1]?.vorab; if (n && !A.pics[n]) { const i = new Image(); i.dataset.id = n; i.hidden = true; b.append(i); A.photo(i); }
  }
  function story(id) {
    const l = vonTag(heute()).filter(d => d.player === id), p = person(id); if (!l.length) return;
    A.memo('deckel-gesehen', { ...gesehen(), [id]: l.at(-1).id });
    zeige(l.map((d, i) => ({ vorab: d.id, html: `<div class="st-kopf">${A.disc(p)}<span><b>${A.esc(p.name)}</b><small>${i + 1}. von heute, ${zeit(d.at)} Uhr</small></span></div>${bild(d)}<div class="st-fuss"><h2>${A.esc(d.label || A.kindName(d.kind))}</h2><p>+${A.zahl(d.points)} ${d.points === 1 ? 'Punkt' : 'Punkte'}${beliebt(d) ? `<span>${[...new Set(Object.values(d.react))].join('')} ${Object.keys(d.react).length || ''}</span>` : ''}</p></div><button class="st-knopf" data-do="comments" data-v="${A.esc(d.id)}">Reagieren</button>`, cls: 'bild' })), A.render);
  }

  // ---------- Rückblick auf die letzte Nacht ----------
  // Von 6 bis 18 Uhr am nächsten Tag, wenn mindestens zwei Leute zusammen fünf Einträge hatten.
  const nacht = () => { const h = new Date().getHours(), l = h >= 6 && h < 18 ? vonTag(heute() - 1) : []; return l.length >= 5 && new Set(l.map(d => d.player)).size > 1 ? l : null; };
  const echt = l => l.filter(d => d.kind !== 'wasser');
  function nachtKarte() {
    const l = nacht(); if (!l) return '';
    return `<button class="week nacht-karte ${A.memo('deckel-nacht') === heute() ? 'alt-nacht' : ''}" data-do="nacht"><span><b>So war letzte Nacht</b><small>${getraenke(echt(l).length)}, ${new Set(l.map(d => d.player)).size} Leute</small></span>${PFEIL}</button>`;
  }
  function nachtZeigen() {
    const l = nacht(); if (!l) return; A.memo('deckel-nacht', heute());
    const e = echt(l), wer = [...new Set(l.map(d => d.player))], punkte = wer.map(id => ({ id, n: l.reduce((a, d) => a + (d.player === id ? d.points : 0), 0) })).sort((a, b) => b.n - a.n);
    const fotos = l.filter(d => !A.expired(d)).sort((a, b) => beliebt(b) - beliebt(a)), best = fotos[0], stunden = zaehl(e, d => new Date(d.at).getHours()), max = stunden[0]?.[1] || 1;
    const reihe = []; for (let t = new Date(l[0].at).getHours(), bis = new Date(l.at(-1).at).getHours(), i = 0; i < 24; i++, t = (t + 1) % 24) { reihe.push([t, +(stunden.find(x => +x[0] === t)?.[1] || 0)]); if (t === bis) break; }
    const wasserHeld = zaehl(l.filter(d => d.kind === 'wasser'), d => d.player)[0], bunt = wer.map(id => [id, new Set(e.filter(d => d.player === id).map(d => d.kind)).size]).sort((a, b) => b[1] - a[1])[0], sorte = zaehl(e, d => d.kind)[0];
    const titel = [['Den Abend eröffnet', l[0].player, `${zeit(l[0].at)} Uhr`], ['Am längsten dabei', l.at(-1).player, `${zeit(l.at(-1).at)} Uhr`], wasserHeld && ['Wasserheld', wasserHeld[0], `${wasserHeld[1]}× Wasser`], bunt?.[1] > 1 && ['Bunteste Mischung', bunt[0], `${bunt[1]} Sorten`]].filter(Boolean);
    const sieger = punkte.filter(p => p.n === punkte[0].n), ich = punkte.find(p => p.id === S().me), meine = e.filter(d => d.player === S().me).length;
    zeige([
      { cls: 'st-titel', html: `<div class="faecher">${fotos.slice(0, 3).map(d => `<span class="pol">${bild(d)}</span>`).join('')}</div><h2>So war letzte Nacht</h2><p>${getraenke(e.length)} von ${wer.length} Leuten, ${zeit(l[0].at)} bis ${zeit(l.at(-1).at)} Uhr</p>` },
      { cls: 'st-zahlen', html: `<h2>Um ${stunden[0]?.[0] || 0} Uhr war am meisten los</h2><div class="saeulen">${reihe.map(([t, n]) => `<span class="${n === max ? 'hoch' : ''}"><em>${n || ''}</em><i data-h="${n / max}"></i><small>${t}</small></span>`).join('')}</div><p>${sorte ? `Am häufigsten im Glas: <b>${A.esc(A.kindName(sorte[0]))}</b>, ${sorte[1]}×` : ''}</p>`, da: hoehen },
      { cls: 'st-sieger', html: `<h2>${sieger.length > 2 ? `${sieger.length} Leute teilen sich den Sieg` : `${sieger.map(p => A.esc(person(p.id).name)).join(' und ')} ${sieger.length > 1 ? 'haben' : 'hat'} die Nacht gewonnen`}</h2><ol>${punkte.slice(0, 5).map(p => `<li class="${p.n === punkte[0].n ? 'gold' : ''}">${A.disc(person(p.id))}<b>${A.esc(person(p.id).name)}</b><span class="num">${A.zahl(p.n)}</span></li>`).join('')}</ol>` },
      best && beliebt(best) && { cls: 'st-foto', vorab: best.id, html: `<h2>Foto der Nacht</h2><div class="pol big">${bild(best)}<i class="fix"></i><span class="cap"><b>${A.esc(person(best.player).name)}</b><small>${A.esc(best.label || A.kindName(best.kind))}, ${zeit(best.at)} Uhr</small></span></div><p>${Object.values(best.react).join(' ')}</p>` },
      { cls: 'st-titelei', ms: 7000, html: `<h2>Und die Titel gehen an</h2><ul>${titel.map(([t, id, w]) => `<li>${A.disc(person(id))}<span><small>${t}</small><b>${A.esc(person(id).name)}</b></span><em>${w}</em></li>`).join('')}</ul>` },
      { cls: 'st-du', ms: 9000, html: `${A.icon('wasser')}<h2>${ich ? `Du: ${getraenke(meine)}, ${anz(ich.n, 'Punkt', 'Punkte')}` : 'Du warst nicht dabei'}</h2><p>Trink ein großes Glas Wasser und iss was Ordentliches.</p><button class="st-knopf" data-do="nachtfotos">Alle Fotos der Nacht</button>` },
    ].filter(Boolean), A.render);
  }
  // Höhen und Breiten setzt das Skript, die Sicherheitsregel der Seite verbietet style="" im HTML
  function hoehen() { document.querySelectorAll('[data-h]').forEach(x => { x.style.height = `${x.dataset.h * 100}%`; }); document.querySelectorAll('[data-w]').forEach(x => { x.style.width = `${x.dataset.w * 100}%`; }); }

  // ---------- Fotowand: Filter und Tage ----------
  let filter = 'alle', folge = [];
  function chips() {
    const n = Object.fromEntries(zaehl(S().feed, d => d.player)), leute = S().players.filter(p => n[p.id]).sort((a, b) => n[b.id] - n[a.id]);
    if (filter !== 'alle' && filter !== 'beliebt' && !n[filter]) filter = 'alle';
    return `<div class="chips" data-rolle="chips" role="group" aria-label="Fotos filtern">${[['alle', 'Alle'], ['beliebt', 'Beliebt']].map(([v, t]) => `<button data-do="wand" data-v="${v}" aria-pressed="${filter === v}">${t}</button>`).join('')}${leute.map(p => `<button data-do="wand" data-v="${A.esc(p.id)}" aria-pressed="${filter === p.id}">${A.disc(p)}${p.id === S().me ? 'Du' : A.esc(p.name)}</button>`).join('')}</div>`;
  }
  const tagName = t => { const n = heute() - t; return n === 0 ? 'Heute' : n === 1 ? 'Gestern' : new Date(t * 864e5 + 12 * H).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const reihen = l => { const r = []; for (let i = 0; i < l.length; i += 2) r.push(l.slice(i, i + 2)); return `<div class="wall">${r.map(x => `<div class="line">${x.map(d => A.polaroid(d)).join('')}</div>`).join('')}</div>`; };
  function wand(list, mitChips) {
    let l = list.filter(d => person(d.player));
    if (mitChips) l = filter === 'beliebt' ? l.filter(beliebt).sort((a, b) => beliebt(b) - beliebt(a)).slice(0, 30) : filter === 'alle' ? l : l.filter(d => d.player === filter);
    folge = l.map(d => d.id); const kopf = mitChips ? chips() : '';
    if (!l.length) return `${kopf}<div class="empty"><p class="dim">Noch hat kein Foto eine Reaktion. Tippe eins an und mach den Anfang.</p></div>`;
    if (mitChips && filter === 'beliebt') return kopf + reihen(l);
    const tage = []; for (const d of l) { const t = A.dayNo(d.at); if (tage.at(-1)?.[0] !== t) tage.push([t, []]); tage.at(-1)[1].push(d); }
    return kopf + tage.map(([t, x]) => `<h3 class="tag-kopf"><span>${tagName(t)}</span></h3>${reihen(x)}`).join('');
  }
  // Foto groß: wischen zum nächsten, doppelt tippen für 🍻
  const nachbarn = id => { const i = folge.indexOf(id); return { i, n: folge.length, vor: folge[i - 1], nach: folge[i + 1] }; };
  const zaehler = id => { const { i, n } = nachbarn(id); return i < 0 || n < 2 ? '' : `<span class="st-zaehl">${i + 1} von ${n}</span>`; };
  function wisch(id, woher) {
    const p = $('.pol.big', A.sheet), { vor, nach } = nachbarn(id); if (!p) return;
    if (woher && !A.calm()) p.animate([{ transform: `translateX(${woher * 90}vw)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
    let x0 = 0, y0 = 0, dx = 0, quer = null, tipp = 0;
    p.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; quer = null; }, { passive: true });
    p.addEventListener('touchmove', e => {
      const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0; if (quer === null && Math.hypot(x, y) > 8) quer = Math.abs(x) > Math.abs(y); if (!quer) return;
      if (e.cancelable) e.preventDefault(); dx = (x > 0 ? vor : nach) ? x : x / 4; p.style.transform = `translateX(${dx}px)`;
    }, { passive: false });
    p.addEventListener('touchend', () => {
      const ziel = dx > 60 ? vor : dx < -60 ? nach : null;
      if (ziel) return A.comments(ziel, dx > 0 ? -1 : 1);
      p.style.transform = ''; if (quer) return;
      if (Date.now() - tipp < 320) { tipp = 0; prost(id, p); } else tipp = Date.now();
    });
  }
  function prost(id, p) {
    const d = S().feed.find(d => d.id === id); if (!d) return;
    if (!A.calm()) { const e = document.createElement('span'); e.className = 'prost'; e.textContent = '🍻'; p.append(e); setTimeout(() => e.remove(), 900); }
    if (d.react[S().me] !== '🍻') $('#c-react [data-e="🍻"]')?.click();
  }

  // ---------- Statistik ----------
  let st = { key: '', v: null, fehlt: false }, gegen = '';
  const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], TAGNAME = ['montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags', 'sonntags'];
  const tagNr = d => Math.round(Date.parse(d) / 864e5), wt = t => (t + 3) % 7;      // 1.1.1970 war ein Donnerstag
  async function stLaden(id) {
    const key = `${A.token()}|${id}|${S().version}`; if (st.key === key) return; const alt = st.id === id && st.t === A.token() ? st.v : null;
    st = { key, id, t: A.token(), v: alt, fehlt: false };
    try { const v = await A.api('stats', { p_token: A.token(), p_player: id }); if (st.key === key) st.v = v; }
    catch (e) {      // ohne den Datenbankteil zählen die letzten 200 Einträge der Runde
      if (st.key !== key) return; if (e.message !== 'fehlt') { st.key = ''; st.netz = true; } else { st.fehlt = true; st.v = echt(S().feed).map(d => ({ p: d.player, d: new Date(A.dayNo(d.at) * 864e5).toISOString().slice(0, 10), h: new Date(d.at).getHours(), n: 1, s: d.points })); } }
    if (A.offen('statistik')) A.render();
  }
  function werte(l) {
    const tage = {}, std = Array(24).fill(0), woche = Array(7).fill(0); let n = 0;
    for (const x of l) { const t = tagNr(x.d); tage[t] = (tage[t] || 0) + x.n; std[x.h] += x.n; woche[wt(t)] += x.n; n += x.n; }
    const best = Object.entries(tage).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    return { tage, std, woche, n, abende: Object.keys(tage).length, schnitt: n / (Object.keys(tage).length || 1), best: best && { t: +best[0], n: best[1] } };
  }
  const komma = n => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  function statistik(id) {
    const p = person(id), back = '<button class="pill back" data-do="unalbum">‹ Profil</button>'; if (!p) return `${back}<div class="empty"><p class="dim">Diese Person ist nicht mehr in der Runde.</p></div>`;
    stLaden(id); const kopf = `${back}<div class="person klein">${A.disc(p)}<h2>${id === S().me ? 'Deine Statistik' : `Statistik von ${A.esc(p.name)}`}</h2></div>`;
    if (!st.v) return `${kopf}<div class="empty"><p class="dim">${st.netz ? 'Keine Verbindung. Versuch es gleich noch mal.' : 'Wird geladen …'}</p></div>`;
    const w = werte(st.v.filter(x => x.p === id)); if (!w.n) return `${kopf}<div class="empty"><p class="dim">Noch keine Getränke eingetragen.</p></div>`;
    // Kalender: fünf Wochen, Montag bis Sonntag
    const h = heute(), ab = h - wt(h) - 28, max = Math.max(...Array.from({ length: 35 }, (_, i) => w.tage[ab + i] || 0), 1);
    const kal = Array.from({ length: 35 }, (_, i) => { const t = ab + i, n = w.tage[t] || 0, tag = new Date(t * 864e5); return t > h ? '<li class="spaeter"></li>' : `<li class="f${n ? Math.max(1, Math.ceil(n / max * 4)) : 0} ${t === h ? 'heut' : ''}" title="${tag.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' })}: ${getraenke(n)}">${n || ''}<small>${tag.getUTCDate()}.</small></li>`; }).join('');
    const topTag = w.woche.indexOf(Math.max(...w.woche)), mw = Math.max(...w.woche), ordnung = Array.from({ length: 24 }, (_, i) => (i + 6) % 24), belegt = ordnung.map((t, i) => w.std[t] ? i : -1).filter(i => i >= 0), stunden = ordnung.slice(Math.max(0, belegt[0] - 1), belegt.at(-1) + 2), ms = Math.max(...w.std), topStd = w.std.indexOf(ms);
    return `${kopf}<dl class="sums">${[['Abende', A.zahl(w.abende)], ['Pro Abend', komma(w.schnitt)], ['Rekord', A.zahl(w.best.n)]].map(([t, v]) => `<div><dt>${t}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>
      <section class="karte"><h3>Die letzten fünf Wochen</h3><ol class="kal"><li class="wt">${TAGE.join('</li><li class="wt">')}</li>${kal}</ol></section>
      <section class="karte"><h3>Am meisten ${TAGNAME[topTag]}</h3><div class="saeulen">${w.woche.map((n, i) => `<span class="${i === topTag ? 'hoch' : ''}"><em>${n || ''}</em><i data-h="${n / mw}"></i><small>${TAGE[i]}</small></span>`).join('')}</div></section>
      <section class="karte"><h3>Am liebsten gegen ${topStd} Uhr</h3><div class="saeulen eng">${stunden.map(t => `<span class="${t === topStd ? 'hoch' : ''}" title="${t} Uhr: ${getraenke(w.std[t])}"><em>${t === topStd ? w.std[t] : ''}</em><i data-h="${w.std[t] / ms}"></i><small>${t % 2 && t !== topStd ? '' : t}</small></span>`).join('')}</div></section>
      ${vergleich(id)}<p class="small dim fuss">Wasser zählt hier nicht mit. Ein Tag geht bis 6 Uhr früh.${st.fehlt ? ' Gezählt sind die letzten 200 Einträge der Runde.' : ''}</p>`;
  }
  function vergleich(id) {
    const andere = S().players.filter(p => p.id !== id && p.drinks > 0); if (!andere.length) return '';
    if (!andere.some(p => p.id === gegen)) gegen = id !== S().me && andere.some(p => p.id === S().me) ? S().me : andere[0].id;
    const a = person(id), b = person(gegen), woche = new Set(vonWoche().map(d => d.id)), W = p => vonWoche().filter(d => d.player === p.id && d.kind !== 'wasser').length;
    const zeilen = [['Punkte', a.points, b.points], ['Getränke', a.drinks, b.drinks], ['Diese Woche', W(a), W(b)], ['Beste Streak', A.streak(a.id).best, A.streak(b.id).best]];
    return `<section class="karte"><h3>Vergleich</h3><div class="chips" data-rolle="gegen">${andere.map(p => `<button data-do="gegen" data-v="${A.esc(p.id)}" aria-pressed="${p.id === gegen}">${A.disc(p)}${p.id === S().me ? 'Du' : A.esc(p.name)}</button>`).join('')}</div>
      <div class="gegen"><div class="koepfe"><span>${A.disc(a)}<b>${a.id === S().me ? 'Du' : A.esc(a.name)}</b></span><span><b>${b.id === S().me ? 'Du' : A.esc(b.name)}</b>${A.disc(b)}</span></div>${zeilen.map(([t, x, y]) => { const m = Math.max(x, y, 1); return `<div class="zeile"><b class="${x >= y ? 'vorn' : ''}">${A.zahl(x)}</b><small>${t}</small><b class="${y >= x ? 'vorn' : ''}">${A.zahl(y)}</b><span class="li ${x >= y ? 'vorn' : ''}"><i data-w="${x / m}"></i></span><span class="re ${y >= x ? 'vorn' : ''}"><i data-w="${y / m}"></i></span></div>`; }).join('')}</div></section>`;
  }
  const vonWoche = () => { const h = heute(), ab = h - wt(h); return S().feed.filter(d => A.dayNo(d.at) >= ab); };
  const statKnopf = id => { const l = echt(S().feed).filter(d => d.player === id); if (!l.length) return ''; const h = heute(), n = Array.from({ length: 7 }, (_, i) => l.filter(d => A.dayNo(d.at) === h - 6 + i).length), m = Math.max(...n, 1);
    return `<button class="korken stat-knopf" data-do="statistik" data-v="${A.esc(id)}"><span class="mini" aria-hidden="true">${n.map(x => `<i data-h="${Math.max(.08, x / m)}" class="${x ? '' : 'nix'}"></i>`).join('')}</span><span><b>Statistik</b><small>Verlauf, Wochentage, Vergleich</small></span>${PFEIL}</button>`; };

  // ---------- Schnellwahl beim Eintragen ----------
  // Die häufigsten eigenen Getränke samt Zusatz, neue zählen mehr
  function schnell() {
    const o = {}; S().feed.filter(d => d.player === S().me && d.kind in S().points).slice(0, 40).forEach((d, i) => { const k = `${d.kind}|${d.label || ''}`; (o[k] ||= { d, n: 0 }).n += 1 / (1 + i / 12); });
    const l = Object.values(o).sort((a, b) => b.n - a.n).slice(0, 4).map(x => x.d); if (l.length < 2) return '';
    return `<div class="chips schnell" role="group" aria-label="Deine häufigsten">${l.map(d => `<button data-do="schnell" data-v="${A.esc(d.kind)}" data-l="${A.esc(d.label || '')}">${A.icon(d.kind)}${A.esc(d.label || A.kindName(d.kind))}</button>`).join('')}</div>`;
  }

  // ---------- Einführung ----------
  const SEITEN = [['neu-fotowand', 'Trink was, mach ein Foto', 'Jedes Glas bekommt ein Foto und landet an der Fotowand. Wasser zählt auch.'], ['neu-podium', 'Sammle Punkte', 'Jede Sorte bringt Punkte. Die drei Besten stehen auf dem Treppchen.'], ['plakat-rad', 'Spielt zusammen', 'Acht Spiele für zwischendurch, an einem Handy oder jeder am eigenen.']];
  function willkommen() {
    A.memo('deckel-willkommen', 'da');
    A.open(`<div class="wk-band">${SEITEN.map(([b, t, x]) => `<section><img alt="" src="${b}.webp"><h2>${t}</h2><p>${x}</p></section>`).join('')}</div><div class="wk-punkte" aria-hidden="true">${SEITEN.map((_, i) => `<i class="${i ? '' : 'an'}"></i>`).join('')}</div><button class="go" id="wk-go">Weiter</button>`, 'willkommen');
    const band = $('.wk-band', A.sheet), go = $('#wk-go'), wo = () => Math.round(band.scrollLeft / band.clientWidth);
    band.onscroll = () => { const i = wo(); A.sheet.querySelectorAll('.wk-punkte i').forEach((x, j) => x.classList.toggle('an', i === j)); go.textContent = i === SEITEN.length - 1 ? 'Los geht’s' : 'Weiter'; };
    go.onclick = () => wo() < SEITEN.length - 1 ? band.scrollTo({ left: (wo() + 1) * band.clientWidth, behavior: A.calm() ? 'auto' : 'smooth' }) : A.sheet.close();
  }

  // Waagerechte Leisten bleiben beim Neuzeichnen stehen, wo sie sind
  const stand = {}; document.addEventListener('scroll', e => { const r = e.target.dataset?.rolle; if (r) stand[r] = e.target.scrollLeft; }, true);
  function nach() { hoehen(); document.querySelectorAll('[data-rolle]').forEach(x => { x.scrollLeft = stand[x.dataset.rolle] || 0; }); }
  const DO = {
    story, nacht: nachtZeigen, nachtfotos: () => { A.sheet.close(); filter = 'alle'; A.zu('fotos'); document.querySelectorAll('.tag-kopf').forEach(k => { if (k.textContent === 'Gestern') scrollTo(0, k.offsetTop - 20); }); },
    wand: v => { filter = v; A.render(); scrollTo(0, 0); }, gegen: v => { gegen = v; A.render(); },
  };
  return { start(a) { A = a; A.sheet.addEventListener('close', () => { if (!A.sheet.classList.contains('story')) return; A.sheet.className = ''; A.sheet.innerHTML = ''; danach?.(); }); }, leiste, abstand, wasser, plusHeute, nachtKarte, wand, wisch, zaehler, statistik, statKnopf, schnell, willkommen, nach, DO };
})();
