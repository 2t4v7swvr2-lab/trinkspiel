'use strict';
const b = document.getElementById('b'), t = document.getElementById('t');
const get = f => fetch(`${f}?v=51`).then(r => { if (!r.ok) throw 0; return r.text(); });
Promise.all(['update-karten.sql', 'update-bus.sql'].map(get)).then(s => { t.value = s.join('\n'); b.disabled = false; b.textContent = '1. Text kopieren'; }).catch(() => { b.textContent = 'Laden ging nicht, Seite neu öffnen'; });
b.onclick = async () => {
  try { await navigator.clipboard.writeText(t.value); b.textContent = 'Kopiert ✓'; }
  catch { t.focus(); t.select(); b.textContent = 'Bitte den markierten Text kopieren'; }
};
