'use strict';
// Anonymes Feedback im Profil: Alle können schreiben, nur Tom sieht die Liste (update-feedback.sql).
// Der Server merkt sich nicht, von wem etwas kommt. Deshalb hier auch nichts auf dem Handy ablegen, was es verraten könnte.
// app.js reicht über FEEDBACK.start(...) herein, was gebraucht wird.
const FEEDBACK = (() => {
  const KEY = 'deckel-feedback', MAX = 500;
  let A, liste = null, von = '', um = 0, holt = false, fehler = false, entwurf = '', kennung = '', gesendet = '', frisch = new Set(), mem = [];
  const da = () => A.state()?.admin && von === A.token() ? liste : null;
  const seen = () => { try { return JSON.parse(localStorage[KEY] || 'null') || mem; } catch { return mem; } };
  const neu = () => { const s = seen(); return (da() || []).filter(f => !s.includes(f.id)); };
  const gesehen = () => { neu().forEach(f => frisch.add(f.id)); mem = (da() || []).map(f => f.id); try { localStorage[KEY] = JSON.stringify(mem); } catch {} };
  const PUNKT = '<i class="punkt" role="img" aria-label="Noch nicht gelesen"></i>';
  const blase = () => A.line('<path d="M14 5c5.800 0 10 3.700 10 8.500S19.800 22 14 22c-1.200 0-2.400-.2-3.500-.5L5.500 24l1.200-4.300C5 18.100 4 16 4 13.500 4 8.700 8.200 5 14 5z"/><path d="M9.500 11.500h9M9.500 15.500h6"/>');
  const datum = t => { const d = new Date(`${t}T12:00`), h = new Date(), tage = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate(), 12) - d) / 864e5); return tage === 0 ? 'Heute' : tage === 1 ? 'Gestern' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(d.getFullYear() === h.getFullYear() ? {} : { year: 'numeric' }) }); };
  const zahlText = n => n === 1 ? '1 Nachricht' : `${n} Nachrichten`;
  const offen = () => A.offen();
  async function laden(force) {
    const t = A.token();
    if (!t || !A.state()?.admin || document.hidden || holt || (!force && von === t && Date.now() - um < 60000)) return;
    holt = true; fehler = false; let malen = false;
    try {
      const d = await A.api('feedback_liste', { p_token: t });
      if (t !== A.token() || !A.state()?.admin) return;
      const anders = von !== t || JSON.stringify(d) !== JSON.stringify(liste);
      liste = d; von = t; um = Date.now();
      if (offen()) gesehen();
      malen = anders;
    } catch { if (von !== t) { liste = null; von = t; } um = Date.now() - 45000; fehler = true; malen = offen() && !liste; }      // in 15 Sekunden nochmal
    finally { holt = false; }
    if (malen) A.render();
  }
  function schreiben() {
    A.open(`<div class="top"><h2>Feedback</h2><button data-do="close">Abbrechen</button></div>
      <p class="dim">Was nervt, was fehlt, was ist gut? Nur Tom liest es, und auch Tom sieht nicht, von wem es kommt.</p>
      <label>Deine Nachricht<textarea id="fb-text" maxlength="${MAX}" rows="5">${A.esc(entwurf)}</textarea></label>
      <p class="small dim fb-rest" id="fb-rest"></p><p class="err" id="fb-err" role="alert"></p>
      <button class="go" id="fb-go">Anonym abschicken</button>`);
    const f = A.$('#fb-text'), b = A.$('#fb-go');
    const stand = () => { entwurf = f.value; b.disabled = !entwurf.trim(); A.$('#fb-rest').textContent = `Noch ${MAX - f.value.length} Zeichen`; };
    f.oninput = stand; stand();
    b.onclick = async () => {
      const text = f.value.trim(); if (!text) return;
      b.disabled = f.disabled = true; A.$('#fb-err').textContent = '';
      if (gesendet !== text) { gesendet = text; kennung = A.uuid(); }        // beim Wiederholen nicht doppelt
      try { await A.api('feedback', { p_token: A.token(), p_id: kennung, p_text: text }); entwurf = gesendet = kennung = ''; if (f.isConnected) A.sheet.close(); A.toast('Danke! Dein Feedback ist anonym angekommen.'); }
      catch (e) { if (f.isConnected) { A.$('#fb-err').textContent = A.say(e); b.disabled = f.disabled = false; } else A.toast(A.say(e)); }
    };
  }
  return {
    start: a => { A = a; }, laden, punkt: () => neu().length > 0,
    knopf: () => { const n = neu().length, l = da();
      return `<button class="korken fb-knopf" data-do="feedback"><span class="fb-bild">${blase()}</span><span><b>Feedback</b><small>${!A.state().admin ? 'Anonym an Tom' : n ? `${n} neu` : l ? (l.length ? zahlText(l.length) : 'Noch nichts da') : 'Nur du siehst die Liste'}</small></span>${n ? PUNKT : ''}<i aria-hidden="true">›</i></button>`; },
    seite: () => { const l = da(); let t = '';
      return `<button class="pill back" data-do="unalbum">‹ Profil</button><h2 class="news-kopf">Feedback</h2><p class="dim fb-info">Alles ist anonym. Nur du siehst diese Liste.</p>${!A.state().admin ? '' : !l ? `<div class="empty${fehler ? '' : ' laedt'}"><p class="dim">${fehler ? A.netz : 'Wird geladen …'}</p></div>` : !l.length ? '<div class="empty"><p class="dim">Noch hat niemand etwas geschrieben.</p></div>' :
        `<div class="news fb-liste">${l.map(f => `${f.tag === t ? '' : `<h3 class="titel-kopf">${datum(t = f.tag)}</h3>`}<article><p>${A.esc(f.text)}</p>${frisch.has(f.id) ? PUNKT : ''}<button class="kick" data-do="feedbackweg" data-v="${A.esc(f.id)}" aria-label="Feedback löschen">${A.CROSS}</button></article>`).join('')}</div>`}`; },
    DO: {
      feedback: () => { if (!A.state().admin) return schreiben(); frisch = new Set(); gesehen(); A.zeigen(); laden(true); },
      feedbackweg: v => A.ask('Feedback löschen?', 'Es verschwindet für immer aus deiner Liste.', 'Löschen', async () => { await A.api('feedback_weg', { p_token: A.token(), p_id: v }); liste = (liste || []).filter(f => f.id !== v); A.render(); }),
    },
  };
})();
