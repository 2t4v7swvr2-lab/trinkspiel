'use strict';
// Verhalten wie in einer App: Fenster gleiten zu und lassen sich herunterziehen, Unterseiten schieben sich herein,
// Zurückwischen vom linken Rand. Ändert keine Funktion: alles läuft über die Knöpfe, die es schon gibt.
{
const app = document.getElementById('app'), sheet = document.getElementById('sheet'), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const alsApp = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;

// Android: mit Manifest wird aus der Verknüpfung eine richtige App ohne Browserleiste. Am iPhone darf keins stehen:
// Dort merkt sich das Symbol die Adresse mit dem Zugang (home() in app.js), ein Manifest würde sie ersetzen.
if (!IOS) document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'app.webmanifest' }));

document.addEventListener('contextmenu', e => { if (!e.target.closest?.('input,textarea,.code,.einladung .num')) e.preventDefault(); });
document.addEventListener('dragstart', e => e.preventDefault());
addEventListener('keydown', e => { if (e.key === 'Tab') root.dataset.tasten = ''; }, true);
addEventListener('pointerdown', () => { delete root.dataset.tasten; }, true);

// ---------- Fenster ----------
const zu = sheet.close.bind(sheet), auf = sheet.showModal.bind(sheet);
let geht = null, zug = 0;
const fertig = () => { if (!geht) return; const g = geht; geht = null; g.a.cancel(); g.dunkel.remove(); delete sheet.dataset.geht; };
sheet.showModal = () => { fertig(); auf(); };
// Das Fenster ist sofort zu, nur sein Bild gleitet noch hinaus. Vollbild (Spiele, großes Foto) räumt sich selbst auf und bleibt außen vor.
sheet.close = v => {
  const gleiten = sheet.open && !sheet.className && !calm.matches && !document.hidden, y = sheet.scrollTop, ab = zug;
  zug = 0; sheet.style.transform = ''; zu(v);
  if (!gleiten) return;
  sheet.dataset.geht = ''; sheet.scrollTop = y;
  const dunkel = document.createElement('div'); dunkel.id = 'gf-dunkel'; document.body.append(dunkel);
  const o = { duration: 240, easing: 'cubic-bezier(.4,0,.7,.4)', fill: 'forwards' };
  dunkel.animate({ opacity: [1, 0] }, o);
  geht = { dunkel, a: sheet.animate({ transform: [`translateY(${ab}px)`, 'translateY(calc(100% + 60px))'] }, o) };
  geht.a.onfinish = fertig;
};
// Herunterziehen nur, wo „Fertig“ oder „Abbrechen“ steht und nichts Getipptes oder Fotografiertes verloren gehen kann
const ziehbar = () => sheet.open && !sheet.className && !!sheet.querySelector('.top [data-do=close]') && !sheet.querySelector('input,textarea,canvas,.shot');
new MutationObserver(() => { sheet.toggleAttribute('data-griff', ziehbar() || (!sheet.open && !!geht && 'griff' in sheet.dataset)); }).observe(sheet, { childList: true, attributes: true, attributeFilter: ['open', 'class'] });

let f = null;                             // laufender Finger: { art, x, y, t, an }
const zurueck = () => app.querySelector('.pill.back');
const los = () => { delete app.dataset.zug; app.style.removeProperty('--zug'); };
document.addEventListener('touchstart', e => {
  if (f?.an) ende(false);
  f = null; if (e.touches.length > 1) return;
  const { clientX: x, clientY: y } = e.touches[0], t = e.target;
  if (sheet.open) { if (sheet.contains(t) && sheet.scrollTop <= 0 && ziehbar() && !t.closest('.wk-band,.chips')) f = { art: 'zu', x, y }; }
  else if (x < 26 && alsApp() && zurueck() && !t.closest('.chips')) f = { art: 'zurueck', x, y };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!f) return;
  const dx = e.touches[0].clientX - f.x, dy = e.touches[0].clientY - f.y, d = f.art === 'zu' ? dy : dx, quer = f.art === 'zu' ? dx : dy;
  if (!f.an) {
    if (!dx && !dy) return;
    if (d <= Math.abs(quer) || e.touches.length > 1 || !e.cancelable) { f = null; return; }
    f.an = true; f.t = e.timeStamp;
  }
  if (e.cancelable) e.preventDefault();
  f.d = Math.max(0, d); f.v = f.d / Math.max(1, e.timeStamp - f.t);
  if (f.art === 'zu') { zug = f.d; sheet.style.transform = `translateY(${zug}px)`; }
  else { app.dataset.zug = ''; app.style.setProperty('--zug', `${f.d}px`); }
}, { passive: false });
function ende(gilt) {
  const g = f; f = null; if (!g?.an) return;
  const weit = gilt && (g.d > 110 || (g.d > 36 && g.v > .55));
  if (g.art === 'zurueck') {
    los(); if (weit) return zurueck()?.click();
    schieb([`translateX(${g.d}px)`, 'none'], 200); return;
  }
  if (weit && sheet.open) return sheet.close();
  zug = 0; sheet.style.transform = '';
  if (!calm.matches) sheet.animate({ transform: [`translateY(${g.d}px)`, 'none'] }, { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
}
document.addEventListener('touchend', () => ende(true));
document.addEventListener('touchcancel', () => ende(false));

// ---------- Unterseiten ----------
const schieb = (transform, duration, ab = 0, opacity) => { if (!calm.matches) for (const k of app.children) if (k.tagName !== 'NAV') k.animate({ transform, ...(opacity && { opacity }) }, { duration, easing: 'cubic-bezier(.2,.8,.2,1)' }).currentTime = ab; };
const lage = () => ({ tief: { tab: 1, unalbum: 2 }[zurueck()?.dataset.do] || 0, tab: app.querySelector('nav [aria-current]')?.dataset.v });
let war = lage(), lauf = null, waechter = null;
new MutationObserver(() => {
  const ist = lage(), jetzt = performance.now();
  if (ist.tab !== war.tab) lauf = null;
  else if (ist.tief !== war.tief) lauf = { t: jetzt, x: ist.tief > war.tief ? 56 : -32 };
  war = ist;
  // Kommen währenddessen neue Daten, zeichnet die App neu: dann läuft die Bewegung dort weiter, wo sie war
  if (lauf && jetzt - lauf.t < 280) schieb([`translateX(${lauf.x}px)`, 'none'], 280, jetzt - lauf.t, [0, 1]); else lauf = null;
  // Android: die Zurück-Taste führt eine Seite zurück, statt die App zu schließen
  if (!ist.tief) { waechter?.destroy(); waechter = null; }
  else if (!waechter && !sheet.open && self.CloseWatcher && navigator.userActivation?.isActive) {
    waechter = new CloseWatcher(); waechter.onclose = () => { waechter = null; zurueck()?.click(); };
  }
}).observe(app, { childList: true });
}
