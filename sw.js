'use strict';
// Legt die App auf dem Handy ab, damit sie auch ohne Empfang startet. Fotos und Anfragen an die Datenbank gehen hier nicht durch.
const BOX = 'app', HOME = new URL('./', self.registration.scope).href, DAY = 864e5;
const own = html => [...html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css|png)(?:\?v=\d+)?)"/g)].map(m => new URL(m[1], HOME).href);
const FONTS = ['alfa-slab', 'caveat', 'special-elite', 'overpass', 'doto', 'kreide', 'barlow', 'limelight'].map(n => `${HOME}schrift-${n}.woff2`);

// Erst alle Dateien der neuen Version, dann ihre Seite: Bricht das Netz dazwischen ab, bleibt die alte Version vollständig.
async function keep(res) {
  const html = await res.clone().text(), files = own(html), box = await caches.open(BOX);
  if (!files.some(f => /\/app\.js\?v=/.test(f))) return;                         // Anmeldeseite eines WLANs oder Ähnliches
  const old = await (await box.match(HOME))?.text();
  if (old === html) return;
  for (const f of [...files, ...FONTS]) if (!await box.match(f)) await load(box, f);
  await box.put(HOME, res);
  const stay = new Set([...files, ...own(old || '')]);
  for (const q of await box.keys()) if (/\.(js|css)\?v=/.test(q.url) && !stay.has(q.url)) await box.delete(q);
}
async function load(box, url, opt) {
  const r = await fetch(url, opt);
  if (!r.ok || r.type !== 'basic' || r.redirected) throw new Error(url);
  await box.put(url, r.clone());
  return r;
}

addEventListener('install', e => { skipWaiting(); e.waitUntil(fetch(HOME, { cache: 'reload' }).then(r => { if (!r.ok) throw new Error('seite'); return keep(r); })); });
addEventListener('activate', e => e.waitUntil(clients.claim()));

// Die Seite: aus dem Netz, damit neue Versionen sofort kommen. Dauert das zu lange, aus dem Speicher.
async function page(e) {
  const net = fetch(e.request), saved = await caches.match(HOME, { cacheName: BOX });
  e.waitUntil(net.then(r => r.ok && !r.redirected && r.type === 'basic' ? keep(r.clone()) : 0).catch(() => {}));
  if (!saved) return net;
  const slow = new Promise(r => setTimeout(r, 2500));
  return await Promise.race([net.then(r => r.ok ? r : null).catch(() => null), slow]) || saved;
}
// Alles andere: aus dem Speicher. Dateien ohne ?v= werden höchstens einmal am Tag im Hintergrund geprüft.
async function file(e) {
  const box = await caches.open(BOX), url = e.request.url, hit = await box.match(url);
  if (!hit) return load(box, url).catch(() => fetch(e.request));
  if (!url.includes('?v=') && Date.now() - Date.parse(hit.headers.get('date') || 0) > DAY) e.waitUntil(load(box, url, { cache: 'no-cache' }).catch(() => {}));
  return hit;
}
// Benachrichtigung zum Start einer Happy Hour (update-push.sql). Das iPhone verlangt, dass jede Nachricht auch angezeigt wird.
addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(registration.showNotification(d.titel || 'Happy Hour!', { body: d.text || 'Ein Getränk zählt gerade doppelt.', icon: `${HOME}icon-192.png?v=28`, tag: 'happy', renotify: true }));
});
addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(HOME)); return c ? c.focus() : clients.openWindow(HOME); }));
});
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  if (u.origin + u.pathname === HOME) e.respondWith(page(e));
  else if (/\.(js|css|webp|png|svg|woff2)$/.test(u.pathname) && !u.pathname.endsWith('/sw.js')) e.respondWith(file(e));
});
