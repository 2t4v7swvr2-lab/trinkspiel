// Verschickt die Benachrichtigung zum Start einer Happy Hour. Geweckt nur von deckel.push_los() (update-push.sql), alles Wissen steckt in der Datenbank.
import webpush from 'npm:web-push@3.6.7';
import postgres from 'npm:postgres@3.4.7';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false, idle_timeout: 20 });
const VON = 'https://2t4v7swvr2-lab.github.io/trinkspiel/';

async function schicken(an: { endpoint: string; keys: { p256dh: string; auth: string } }, inhalt: string, ttl: number, keys: { pub: string; priv: string }) {
  const r = webpush.generateRequestDetails(an, inhalt, { TTL: ttl, urgency: 'high', vapidDetails: { subject: VON, publicKey: keys.pub, privateKey: keys.priv } });
  for (let i = 0; ; i++) {
    let status = 0;
    try {
      const a = await fetch(r.endpoint, { method: 'POST', headers: r.headers as Record<string, string>, body: r.body, redirect: 'manual', signal: AbortSignal.timeout(8000) });
      status = a.status; const t = await a.text();
      if (status >= 400) console.log(new URL(r.endpoint).host, status, t.slice(0, 200));
    } catch (e) { console.log(new URL(r.endpoint).host, String(e)); }
    if ((status && status < 500 && status !== 429) || i) return status;
    await new Promise((f) => setTimeout(f, 1500));
  }
}

Deno.serve(async (req) => {
  let [k] = await sql`select geheim, pub, priv from deckel.push_schluessel`;
  if (!k || req.headers.get('x-deckel') !== k.geheim) return new Response('nein', { status: 403 });
  if (!k.pub) {
    const n = webpush.generateVAPIDKeys();
    await sql`update deckel.push_schluessel set pub = ${n.publicKey}, priv = ${n.privateKey} where pub is null`;
    [k] = await sql`select geheim, pub, priv from deckel.push_schluessel`;
  }
  const [{ r: runden }] = await sql`select deckel.push_faellig() r`;
  const alle = runden.flatMap((x: any) => x.an.map((an: any) => ({ an, x })));
  const status = await Promise.all(alle.map(({ an, x }: any) => schicken(an, JSON.stringify({ titel: x.titel, text: x.text }), x.ttl, k as any).catch((e) => (console.log(String(e)), 0))));
  // Abgemeldete Handys vergessen
  const tot = alle.filter((_: any, i: number) => status[i] === 404 || status[i] === 410).map((a: any) => a.an.endpoint);
  if (tot.length) await sql`delete from deckel.push where endpoint = any(${tot})`;
  return Response.json({ geschickt: status.filter((s) => s >= 200 && s < 300).length, von: alle.length, vergessen: tot.length });
});
