'use strict';
// Team-Abend: 2 bis 6 Teams für einen Abend. Die Datenbank lost aus und zählt, hier ist nur die Anzeige.
// app.js reicht über TEAM.start(...) herein, was gebraucht wird. Eigene Datei wie flipper.js.
const TEAM = (() => {
  let A, d = null, forT = null, at = 0, off = 0, busy = false, here = new Set(), summe = null, late = false, many = 2, seen = '', view = '', run = 0;
  const FARBE = ['Rot', 'Blau', 'Grün', 'Gelb', 'Lila', 'Schwarz'], NAME = FARBE.map(f => `Team\u00a0${f}`), MAX = FARBE.length, KEY = 'deckel-team';
  const S = () => A.state(), sheet = () => A.sheet, on = () => d && forT === A.token() && !d.end;
  const over = () => d && forT === A.token() && d.end && Date.now() - Date.parse(d.end) < 432e5;      // das Ergebnis bleibt zwölf Stunden stehen
  const person = id => S().players.find(p => p.id === id);
  const side = s => d.players.filter(p => p.side === s && person(p.id));
  const score = p => p.pts + p.wins * d.win;
  const total = s => side(s).reduce((n, p) => n + score(p), 0);
  const teams = () => [...Array(d.teams || 2).keys()];
  // Punkte aller Teams, der Höchststand, wer ihn hat und der Abstand zum nächsten
  const lage = () => { const x = teams().map(total), top = Math.max(...x), wer = teams().filter(s => x[s] === top); return { x, top, wer, vor: top - Math.max(...x.filter(v => v < top), 0) }; };
  const und = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} und ${a.at(-1)}`;
  const mine = () => d.players.find(p => p.id === S().me)?.side;
  const lead = () => d.host === S().me || S().admin;
  const isOpen = () => sheet().open && sheet().classList.contains('te');
  const n = (x, one, more) => `${A.zahl(x)}\u00a0${x === 1 ? one : more}`;
  const klein = (s, cls = '') => `<img class="te-deckel ${cls}" alt="" src="${['picolo-deckel-rot', 'picolo-deckel-blau'][s] || `team-deckel-${s}`}.webp">`;
  const mark = v => { try { if (v === undefined) return localStorage[KEY] || ''; localStorage[KEY] = v; } catch { return seen; } };

  // ---------- Daten ----------
  function take(x) {
    const old = forT === A.token() ? JSON.stringify(d) : '', was = isOpen();
    d = x; forT = A.token(); at = Date.now(); summe = null;
    if (JSON.stringify(d) === old) return;
    if (was) { if (view === 'stand' && on()) stand(true); else if (view === 'stand' && over()) ende(); else if (view === 'ende' && over()) ende(true); else if (view === 'losen' && on() && mark() !== `${d.id}-${d.draw}`) losen(); }      // neu gemischt, während die alte Auslosung offen ist
    else A.render();
    if (on()) for (const p of d.players) here.add(p.id);
  }
  async function poll() {
    const t = A.token(); if (!t || !S() || document.hidden || busy || Date.now() < off) return;
    busy = true;
    try { const x = await A.api('team', { p_token: t }); if (t === A.token() && S()) take(x); greet(); }
    catch (e) { if (e.message === 'fehlt') off = Date.now() + 60000; }
    finally { busy = false; }
  }
  // Kommt der Stand mit der gemeinsamen Abfrage aus sync(), fragt hier niemand mehr selbst nach
  const kennt = t => forT === t ? summe : null, nimm = (x, s) => { take(x); summe = s; };
  async function tell(what, arg, zahl) {
    sheet().querySelectorAll('.stack button:not(.shut,.ton)').forEach(b => { b.disabled = true; });
    try { take(await A.api('team_do', { p_token: A.token(), p_do: what, p_arg: arg ?? null, ...(zahl > 2 ? { p_teams: zahl } : {}) })); return true; }
    catch (e) { sheet().querySelectorAll('.stack button').forEach(b => { b.disabled = false; }); const m = A.$('#te-err'); if (m) m.textContent = A.say(e); else A.toast(A.say(e)); return false; }
  }
  // Auslosung und Ergebnis zeigt jedes Handy einmal von selbst, wenn gerade nichts anderes offen ist
  function greet() {
    if (!d || sheet().open || !A.free() || document.hidden) return;
    const k = on() ? `${d.id}-${d.draw}` : over() ? `${d.id}-ende` : ''; if (!k || mark() === k) return;
    if (mine() === undefined) return;
    if (on()) losen(); else ende();
  }

  // ---------- In der Rangliste ----------
  // Der Knopf steht ganz unten auf der Seite, die Anzeige oben (Wunsch Boss)
  const knopf = () => forT !== A.token() || on() ? '' : `<button class="alt te-start" data-do="team" data-v="wer"><span class="te-paar">${klein(0)}${klein(1)}</span>Team-Abend starten</button>`;
  function card() {
    if (forT !== A.token() || !on()) return '';      // nach dem Ende verschwindet die Anzeige (Wunsch Boss)
    const { x: all, top, wer: vorn, vor } = lage(), me = mine(), n2 = all.length, name = n2 > 2 ? FARBE : NAME, platz = n2 > 2 ? 3 : 5;
    const half = (s, x) => `<span class="te-half s${s}"><span class="te-rund">${klein(s)}<b class="te-zahl ${A.lang(x)}">${A.zahl(x)}</b></span><b class="te-name">${name[s]}${me === s ? '<i>Du</i>' : ''}</b><span class="te-leute">${side(s).slice(0, platz).map(p => A.disc(person(p.id))).join('')}${side(s).length > platz ? `<em>+${side(s).length - platz}</em>` : ''}</span></span>`;
    const text = vorn.length > 1 ? (top ? 'Gleichstand' : 'Es geht los') : `${NAME[vorn[0]]} führt mit ${A.zahl(vor)}`;
    return `<button class="te-card t${n2}" data-do="team" data-v="stand" aria-label="Team-Abend. ${all.map((x, s) => `${NAME[s]} ${x}`).join(', ')}. ${text}. Ansehen"><span class="te-kopf"><b>Team-Abend</b><span>${text}</span></span>${all.map((x, s) => half(s, x)).join('')}</button>`;
  }

  // ---------- Fenster ----------
  const show = (v, html, keep) => {
    const y = keep ? sheet().scrollTop : 0; view = v; run++;
    A.open(`<button class="shut" data-do="close" aria-label="Schließen">${A.CROSS}</button>${html}`, `game te te-${v}`, 'team'); sheet().scrollTop = y;
  };
  function wer(keep) {
    if (!late && on()) return stand();
    const ps = [...S().players].filter(p => !late || !d.players.some(x => x.id === p.id)).sort((a, b) => (b.id === S().me) - (a.id === S().me) || a.name.localeCompare(b.name, 'de')), k = ps.filter(p => here.has(p.id)).length;
    show('wer', `<h2>${late ? 'Wer kommt noch dazu?' : 'Wer ist heute dabei?'}</h2>
      <p class="te-hin">${late ? 'Das Team wird gelost. Das kleinste bekommt zuerst Verstärkung.' : 'Tippe alle an, die gerade auf der Party sind.'}</p>
      ${ps.length ? '' : '<p>Alle aus der Runde sind schon in einem Team.</p>'}
      <div class="te-wer">${ps.map(p => `<button data-do="team" data-v="da" data-p="${A.esc(p.id)}" aria-pressed="${here.has(p.id)}">${A.disc(p)}<span>${A.nam(p)}</span></button>`).join('')}</div>
      ${late || ps.length < 3 ? '' : `<button class="te-text" data-do="team" data-v="alle">${k === ps.length ? 'Auswahl aufheben' : 'Alle auswählen'}</button>`}
      <div class="te-fuss">${late ? '' : `<div class="te-wieviel" role="group" aria-labelledby="te-wv"><span id="te-wv">Teams</span>${[...Array(MAX - 1).keys()].map(i => `<button data-do="team" data-v="anzahl" data-n="${i + 2}" aria-pressed="${many === i + 2}">${i + 2}</button>`).join('')}</div>`}<p class="err" id="te-err" role="alert"></p><button class="go" data-do="team" data-v="${late ? 'dazu' : 'los'}" ${k < (late ? 1 : many) ? 'disabled' : ''}>${late ? (k ? `${n(k, 'Person', 'Leute')} dazulosen` : 'Noch niemand ausgewählt') : k < many ? `Mindestens ${many} Leute auswählen` : `${k} Leute in ${many} Teams losen`}</button></div>`, keep);
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Alle Bilder liegen als Stapel in der Mitte und fliegen nacheinander auf ihre Seite
  async function losen() {
    mark(seen = `${d.id}-${d.draw}`);
    const order = []; for (let i = 0; i < d.players.length; i++) for (const s of teams()) if (side(s)[i]) order.push(side(s)[i]);
    const col = s => `<div class="te-spalte s${s}"><span class="te-rund">${klein(s)}<b class="f${FARBE[s].length}">${FARBE[s]}</b></span><ul>${side(s).map(p => `<li data-p="${A.esc(p.id)}">${A.disc(person(p.id))}<span>${A.nam(person(p.id))}</span></li>`).join('')}</ul></div>`;
    show('losen', `<h2 id="te-titel" aria-live="polite">Die Teams werden gelost</h2><div class="te-feld ${teams().length > 2 ? 'reihen' : order.length > 14 ? 'viele' : ''}">${teams().map(col).join('')}</div><div class="te-mitte" aria-hidden="true"></div>
      <div class="te-fuss" id="te-fertig" hidden><p class="err" id="te-err" role="alert"></p><button class="go" data-do="close">Los geht’s</button>${lead() && !lage().top ? '<button class="te-text" data-do="team" data-v="neu">Neu mischen</button>' : ''}</div>`);
    const my = run, el = sheet(), li = id => [...el.querySelectorAll('li[data-p]')].find(x => x.dataset.p === id), alive = () => my === run && isOpen();
    const done = () => {
      if (!alive()) return;
      el.querySelectorAll('li[data-p]').forEach(x => x.classList.add('da')); const m = mine();
      el.querySelector('.te-mitte').remove(); A.$('#te-titel').textContent = m === undefined ? 'Die Teams stehen' : `Du bist in ${NAME[m]}`;
      if (m !== undefined) el.querySelector(`.te-spalte.s${m}`).classList.add('meins');
      A.$('#te-fertig').hidden = false; el.scrollTop = 0; A.ton('gong');
    };
    if (A.calm()) return done();
    const mid = el.querySelector('.te-mitte'); let skip = false; mid.onclick = () => { skip = true; };
    const step = Math.min(620, Math.max(150, 9000 / order.length));
    await wait(500);
    for (const p of order) {
      if (!alive()) return; if (skip) break;
      const q = person(p.id), goal = li(p.id); mid.innerHTML = `<span class="te-karte">${A.disc(q)}<b>${A.nam(q)}</b></span>`;
      goal.scrollIntoView({ block: 'nearest' });
      const c = mid.firstChild, pic = c.querySelector('.disc'), from = pic.getBoundingClientRect(), to = goal.querySelector('.disc').getBoundingClientRect();
      c.animate([{ transform: 'scale(.4) rotate(-20deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: step * .35, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      await wait(step * .6); if (!alive()) return;
      c.querySelector('b').style.opacity = 0;
      const x = to.left + to.width / 2 - from.left - from.width / 2, y = to.top + to.height / 2 - from.top - from.height / 2;
      const fly = pic.animate([{ transform: 'none' }, { transform: `translate(${x}px,${y}px) rotate(${p.side % 2 ? 360 : -360}deg) scale(${to.width / from.width})` }], { duration: step * .55, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      await fly.finished.catch(() => {}); if (!alive()) return;
      goal.classList.add('da'); mid.innerHTML = ''; A.ton('flipklack');
      const r = el.querySelector(`.te-spalte.s${p.side} .te-rund`); r.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }, { transform: 'scale(1)' }], 220);
    }
    await wait(300); done();
  }

  // Der Krug des führenden Teams ist voll, der andere im Verhältnis dazu
  const krug = (s, x, top) => `<span class="te-krug l${top ? Math.round(x / top * 20) : 0}" aria-hidden="true"><img alt="" src="picolo-krug-leer.webp"><img class="voll" alt="" src="picolo-krug-voll.webp">${x ? '<img class="schaum" alt="" src="picolo-krug-schaum.webp">' : ''}</span>`;
  const tafel = () => { const { x, top } = lage(); return `<div class="te-tafel t${x.length}">${teams().map(s => `<div class="s${s}">${krug(s, x[s], top)}<span class="te-rund">${klein(s)}<b class="te-zahl ${A.lang(x[s])}">${A.zahl(x[s])}</b></span><b class="te-name">${x.length > 2 ? FARBE[s] : NAME[s]}</b></div>`).join('')}</div>`; };
  const chips = p => (d.end && d.chips?.[p.id]) || 0;      // Siegerteam und Bester des Abends: eigene Punkte auch als Chips, rechnet die Datenbank ab
  const liste = () => `<div class="te-listen">${teams().map(s => `<ul class="s${s}" aria-label="${NAME[s]}">${teams().length > 2 ? `<li class="te-wem">${NAME[s]}</li>` : ''}${side(s).sort((a, b) => score(b) - score(a)).map(p => `<li>${A.disc(person(p.id))}<span><b>${A.nam(person(p.id))}</b><small>${[p.pts && n(p.pts, 'Punkt', 'Punkte'), p.wins && n(p.wins, 'Sieg', 'Siege')].filter(Boolean).join(', ') || 'Noch nichts'}</small>${chips(p) ? `<small class="te-chips"><img alt="" src="gambeln-chip10.webp">+${n(chips(p), 'Chip', 'Chips')}</small>` : ''}</span><strong class="${A.lang(score(p))}">${A.zahl(score(p))}</strong></li>`).join('')}</ul>`).join('')}</div>`;
  const regeln = () => `<details class="te-regeln"><summary>So wird gezählt</summary><ul><li>Jedes Getränk zählt mit seinen normalen Punkten fürs Team.</li><li>Jeder Sieg in einem Spiel bringt ${d.win} Punkte extra.</li><li>Wer im Siegerteam ist, bekommt seine eigenen Punkte vom Abend zusätzlich als Chips fürs Casino. Bei Gleichstand aller Teams gewinnt keins.</li><li>Wer die meisten Punkte von allen hat, bekommt sie immer als Chips, auch wenn das eigene Team nicht gewinnt.</li><li>Gezählt wird ab der Auslosung bis 6 Uhr morgens.</li><li>In der allgemeinen Rangliste bekommt jeder seine Punkte und Siege wie immer.</li><li>Starten und Nachzügler dazulosen darf jeder. Beenden und neu mischen darf, wer gestartet hat, und Tom.</li></ul></details>`;
  function stand(keep) {
    if (!on()) return over() ? ende() : wer();
    const { top, wer: vorn } = lage();
    show('stand', `<h2>${vorn.length > 1 ? (top ? 'Gleichstand' : 'Wer macht den Anfang?') : `${NAME[vorn[0]]} führt`}</h2><p class="te-hin">Läuft bis 6 Uhr morgens</p>${tafel()}${liste()}
      <button class="alt" data-do="team" data-v="spaet">Nachzügler dazulosen</button>${regeln()}<p class="err" id="te-err" role="alert"></p>
      ${lead() ? `${top ? '' : '<button class="te-text" data-do="team" data-v="neu">Neu mischen</button>'}<button class="te-text" data-do="team" data-v="frage">Team-Abend beenden</button>` : ''}`, keep);
  }
  function ende(keep) {
    mark(seen = `${d.id}-ende`);
    const { x, wer: vorn } = lage(), w = vorn.length > 1 ? -1 : vorn[0], best = [...d.players].filter(p => person(p.id)).sort((a, b) => score(b) - score(a))[0];
    show('ende', `<h2>${w < 0 ? (vorn.length < x.length ? `${und(vorn.map(s => FARBE[s]))} teilen sich den Sieg` : 'Unentschieden!') : `${NAME[w]} gewinnt!`}</h2>
      ${w < 0 ? '' : `<div class="te-sieg"><img class="te-kranz" alt="" src="pferde-kranz.webp"><span class="te-rund s${w}">${klein(w)}<b class="te-zahl ${A.lang(x[w])}">${A.zahl(x[w])}</b></span></div>`}
      ${x.length > 2 ? `<ol class="te-plaetze">${[...teams()].sort((a, b) => x[b] - x[a]).map(s => `<li class="s${s}"><i>${1 + x.filter(v => v > x[s]).length}.</i>${klein(s)}<b>${NAME[s]}</b><strong>${A.zahl(x[s])}</strong></li>`).join('')}</ol>` : `<p class="te-gegen"><b>${A.zahl(x[0])}</b> Rot<i>gegen</i>Blau <b>${A.zahl(x[1])}</b></p>`}
      ${chips({ id: S().me }) ? `<p class="te-best te-lohn"><img alt="" src="gambeln-chip100.webp"><span>${vorn.length < x.length && vorn.includes(mine()) ? 'Du hast gewonnen' : 'Du hast die meisten Punkte'} und bekommst <b>${n(chips({ id: S().me }), 'Chip', 'Chips')}</b> fürs Casino.</span></p>` : ''}
      ${best && score(best) ? `<p class="te-best">${A.disc(person(best.id))}<span>Am meisten beigetragen hat <b>${A.nam(person(best.id))}</b> mit ${n(score(best), 'Punkt', 'Punkten')}.</span></p>` : ''}
      ${liste()}<div class="te-fuss"><button class="go" data-do="close">Fertig</button><button class="te-text" data-do="team" data-v="wer">Neuen Team-Abend starten</button></div>`, keep);
    if (!keep && w >= 0 && !A.calm()) { A.confetti(A.sheet); A.ton('flipprost'); }
  }

  async function play(v, b) {
    if (v === 'wer') { late = false; many = over() ? d.teams || 2 : 2; here = new Set(over() ? d.players.map(p => p.id) : []); here.add(S().me); wer(); }
    if (v === 'da') { const id = b.dataset.p; here.has(id) ? here.delete(id) : here.add(id); wer(true); [...sheet().querySelectorAll('[data-p]')].find(x => x.dataset.p === id)?.focus({ preventScroll: true }); }
    if (v === 'anzahl') { many = +b.dataset.n; wer(true); sheet().querySelector(`[data-n="${many}"]`)?.focus({ preventScroll: true }); }
    if (v === 'alle') { const all = S().players; here = new Set(all.every(p => here.has(p.id)) ? [] : all.map(p => p.id)); wer(true); }
    if (v === 'los') { if (await tell('los', [...here].join(','), many)) losen(); }
    if (v === 'neu') { if (await tell('neu') && mark() !== `${d.id}-${d.draw}`) losen(); }
    if (v === 'spaet') { late = true; here = new Set(); wer(); }
    if (v === 'dazu') { const add = [...here], names = () => add.map(id => `${person(id).name} spielt für ${NAME[d.players.find(p => p.id === id).side]}`); if (await tell('dazu', add.join(','))) { late = false; stand(); A.toast(add.length > 2 ? `${add.length} Leute sind dazugelost` : names().join(', ')); A.ton('flipklack'); } }
    if (v === 'stand') stand();
    if (v === 'frage') show('frage', `<div class="mid"><h2>Team-Abend beenden?</h2><p>Danach steht das Ergebnis fest. Alle behalten ihre Punkte und Siege.</p></div><div class="te-fuss"><p class="err" id="te-err" role="alert"></p><button class="go" data-do="team" data-v="aus">Beenden</button><button class="te-text" data-do="team" data-v="stand">Weiterspielen</button></div>`);
    if (v === 'aus') { if (await tell('aus')) ende(); }
  }

  return {
    card, knopf, play, poll, nimm, gruss: greet, kennt,
    start(ctx) {
      A = ctx;
      A.sheet.addEventListener('close', () => { run++; if (!A.sheet.classList.contains('te')) return; view = ''; late = false; A.sheet.className = ''; A.sheet.innerHTML = ''; if (S()) A.render(); });
      
    },
  };
})();
