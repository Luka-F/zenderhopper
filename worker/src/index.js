import { Kamer } from './kamer.js';
export { Kamer };

/* Zenderhopper hoezen-Worker: zoekt de hoes bij een nummer op en onthoudt het antwoord.
   GET /hoes?a=<artiest>&t=<titel>  geeft { url, src }  (url leeg als er geen hoes is)
   POST /tel?w=bezoek|luister        anonieme teller (zie onderaan)
   GET /tellers                      overzicht van de teller: bezoeken en luisteraars per land en per dag
   GET /kamer?k=<code>&rol=radio|tel  WebSocket naar de kamer van een koppelcode: bedienen met je telefoon (kamer.js)

   Volgorde: Deezer, dan MusicBrainz met de Cover Art Archive. Weigert een dienst even (403, 429, 503), dan nog een
   keer na een korte pauze. Antwoorden worden een week bewaard (Workers Caching), "geen hoes" een dag.
   iTunes zit hier bewust niet in: Apple weigert zoekvragen vanaf Cloudflare (gemeten: 5 van de 5 keer 429 of 403).
   Op een pc vraagt de site iTunes daarom zelf, voor deze Worker. Met ?diagnose is iTunes wel te testen. */

const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const MB_UA = 'Zenderhopper/1.0 (+https://luka-f.github.io/zenderhopper/)';
const WEEK = 7 * 24 * 3600, DAG = 24 * 3600;

const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
/* alle artiesten bij een nummer ("Annie Lennox & Al Green"): de hoes telt als een van hen klopt */
const artists = a => String(a).split(/\s+(?:feat\.?|ft\.?|featuring|&|x|met|en|and|vs\.?)\s+|,\s*/i).map(s => s.trim()).filter(Boolean);
const artistOk = (P, name) => { const n = norm(name); return !P.length || (!!n && P.some(A => n.includes(A) || A.includes(n))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function json(url, headers, ms) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms || 4000) });
    if (r.ok) return r.json();
    if (i === 0 && [403, 429, 503].includes(r.status)) { await sleep(400); continue; }   /* even te druk: nog een keer */
    throw new Error(url + " " + r.status);
  }
}

async function itunes(a, t) {
  const j = await json('https://itunes.apple.com/search?media=music&entity=song&limit=8&country=NL&term=' + encodeURIComponent(((artists(a)[0] || a) + ' ' + t).trim()), { 'User-Agent': PC });
  const P = artists(a).map(norm), hit = (j.results || []).find(x => x.artworkUrl100 && artistOk(P, x.artistName));
  return hit ? hit.artworkUrl100.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, '/600x600bb.jpg') : null;
}

async function deezer(a, t) {
  const P = artists(a).map(norm), T = norm(t), a0 = artists(a)[0] || a;
  for (const q of ['artist:"' + a0 + '" track:"' + t + '"', a + ' ' + t]) {
    const j = await json('https://api.deezer.com/search?limit=10&q=' + encodeURIComponent(q), { 'User-Agent': PC });
    const list = (j.data || []).filter(x => x.album && /^https:\/\/cdn-images\.dzcdn\.net\/images\/cover\//.test(x.album.cover_xl || '') && artistOk(P, x.artist && x.artist.name));
    const hit = list.find(x => { const n = norm(x.title); return n && (n.includes(T) || T.includes(n)); }) || list[0];
    if (hit) return hit.album.cover_xl;
  }
  return null;
}

async function musicbrainz(a, t) {
  const clean = s => String(s).replace(/["\\:()[\]{}^~*?!+\-&|/]/g, ' ').replace(/\s+/g, ' ').trim();
  const q = 'recording:"' + clean(t) + '" AND artist:"' + clean(artists(a)[0] || a) + '"';
  const j = await json('https://musicbrainz.org/ws/2/recording?fmt=json&limit=10&query=' + encodeURIComponent(q), { 'User-Agent': MB_UA, Accept: 'application/json' }, 5000);
  const P = artists(a).map(norm), groups = [];
  for (const rec of j.recordings || []) {
    const names = (rec['artist-credit'] || []).map(c => c.name || (c.artist && c.artist.name) || '');
    if (P.length && !names.some(n => artistOk(P, n))) continue;
    for (const rel of rec.releases || []) {
      const g = rel['release-group'];
      if (!g || !g.id || groups.some(x => x.id === g.id)) continue;
      const sec = g['secondary-types'] || [];
      groups.push({ id: g.id, p: (g['primary-type'] === 'Single' ? 0 : g['primary-type'] === 'Album' || g['primary-type'] === 'EP' ? 1 : 2) + (sec.length ? 2 : 0) });
    }
  }
  groups.sort((x, y) => x.p - y.p);
  for (const g of groups.slice(0, 6)) {
    const u = 'https://coverartarchive.org/release-group/' + g.id + '/front-500';
    const r = await fetch(u, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': MB_UA }, signal: AbortSignal.timeout(3000) }).catch(() => null);
    if (r && (r.status === 307 || r.status === 302 || r.status === 200)) return u;
  }
  return null;
}

/* Deezer eerst (scherp, tot 1000 px, goed in nieuwe hits), MusicBrainz als laatste */
export async function findCover(a, t) {
  const dz = await deezer(a, t).catch(() => null);
  if (dz) return { url: dz, src: 'Deezer' };
  const mb = await musicbrainz(a, t).catch(() => null);
  return mb ? { url: mb, src: 'MusicBrainz' } : { url: '', src: '' };
}

/* ---------- bedienen met je telefoon ----------
   GET /kamer?k=<koppelcode>&rol=radio|tel, als WebSocket: verbindt met de kamer van die code (zie kamer.js). Alleen
   vanaf de site zelf (of localhost om te testen), zodat andere sites dit doorgeefluik niet gebruiken. */
const KAMER_SITES = /^(https:\/\/luka-f\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
async function kamer(request, env, url) {
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Verwacht een WebSocket', { status: 426 });
  if (!KAMER_SITES.test(request.headers.get('Origin') || '')) return new Response('Alleen vanaf Zenderhopper', { status: 403 });
  if (!/^[A-Za-z0-9]{20,40}$/.test(url.searchParams.get('k') || '')) return new Response('Koppelcode ontbreekt', { status: 400 });
  if (!env.KAMER) return new Response('Bediening staat uit', { status: 503 });
  return env.KAMER.getByName(url.searchParams.get('k')).fetch(request);
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };

/* ---------- anonieme teller ----------
   De site meldt per browser hooguit één keer per dag 'bezoek' (de site geopend) en 'luister' (de eerste keer dat er
   iets speelt). De Worker bewaart alleen dag (UTC), land (dat weet Cloudflare al) en soort, met een aantal: geen
   IP-adres, geen cookies, geen browsergegevens. Alleen meldingen vanaf de site zelf tellen mee, zodat robots en
   scanners de cijfers niet vervuilen. Tabel: zie schema.sql. */
const SITE = ['https://luka-f.github.io'];
const SOORTEN = ['bezoek', 'luister'];
export async function tel(request, env, url) {
  const soort = url.searchParams.get('w') || '';
  if (env.DB && SITE.includes(request.headers.get('Origin') || '') && SOORTEN.includes(soort)) {
    const land = /^[A-Z]{2}$/.test(String(request.cf && request.cf.country || '')) ? request.cf.country : 'XX';
    const dag = new Date().toISOString().slice(0, 10);
    await env.DB.prepare('INSERT INTO tellers (dag, land, soort, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (dag, land, soort) DO UPDATE SET n = n + 1')
      .bind(dag, land, soort).run();
  }
  return new Response(null, { status: 204, headers: CORS });
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* overzicht van de laatste 30 dagen, met het land voorop: per land (vlag, aandeel, sinds wanneer) en per dag welke
   landen er waren */
export async function tellers(env) {
  const vanaf = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const { results: rows } = env.DB
    ? await env.DB.prepare('SELECT dag, land, soort, n FROM tellers WHERE dag >= ?1').bind(vanaf).all()
    : { results: [] };
  let naam = c => c;
  try { const dn = new Intl.DisplayNames(['nl'], { type: 'region' }); naam = c => (c === 'XX' ? 'onbekend' : dn.of(c) || c); } catch (e) {}
  const vlag = c => /^[A-Z]{2}$/.test(c) && c !== 'XX' ? String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) + ' ' : '';
  const land = c => vlag(c) + naam(c);
  let dagNaam = d => d;
  try { const f = new Intl.DateTimeFormat('nl', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); dagNaam = d => f.format(new Date(d + 'T00:00:00Z')); } catch (e) {}
  /* per land: totalen en de eerste dag; per dag: totalen en de landen van die dag */
  const L = new Map(), D = new Map();
  for (const r of rows) {
    const l = L.get(r.land) || { bezoek: 0, luister: 0, eerst: r.dag };
    l[r.soort] += r.n; if (r.dag < l.eerst) l.eerst = r.dag; L.set(r.land, l);
    const d = D.get(r.dag) || { bezoek: 0, luister: 0, landen: new Map() };
    d[r.soort] += r.n;
    const dl = d.landen.get(r.land) || { bezoek: 0, luister: 0 }; dl[r.soort] += r.n; d.landen.set(r.land, dl);
    D.set(r.dag, d);
  }
  const byBezoek = (a, b) => b[1].bezoek - a[1].bezoek || b[1].luister - a[1].luister;
  const landen = [...L].sort(byBezoek);
  const dagen = [...D].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const totB = landen.reduce((x, [, o]) => x + o.bezoek, 0), totL = landen.reduce((x, [, o]) => x + o.luister, 0);
  const pct = n => (totB ? Math.round(100 * n / totB) : 0);
  const buiten = landen.filter(([c]) => c !== 'NL');
  const head = '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Zenderhopper teller</title>'
    + '<style>body{font:15px/1.45 system-ui,sans-serif;margin:24px auto;max-width:680px;padding:0 16px;color:#1d2125;background:#f6f4ef}h1{font-size:22px;margin-bottom:6px}h2{font-size:17px;margin-top:30px}'
    + 'table{border-collapse:collapse;width:100%}td,th{padding:7px 8px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}th{font-size:13px;color:#666;font-weight:600}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'
    + '.bar{height:6px;border-radius:3px;background:#F4A21E;margin-top:5px;min-width:2px}.cards{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}.card{flex:1 1 140px;padding:12px 14px;border-radius:12px;background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.06)}'
    + '.card b{display:block;font-size:26px;line-height:1.1}.card span{font-size:13px;color:#666}.ll{font-size:14px;line-height:1.6}p.k{color:#666;font-size:13px}'
    + '@media (prefers-color-scheme:dark){body{background:#14181c;color:#e8e4da}td,th{border-color:#333}th,p.k,.card span{color:#9aa}.card{background:#1d2228}}</style></head><body>';
  const cards = '<div class="cards">'
    + '<div class="card"><b>' + landen.length + '</b><span>' + (landen.length === 1 ? 'land' : 'landen') + '</span></div>'
    + '<div class="card"><b>' + buiten.length + '</b><span>buiten Nederland</span></div>'
    + '<div class="card"><b>' + totB + '</b><span>bezoeken</span></div>'
    + '<div class="card"><b>' + totL + '</b><span>keer luisteren</span></div></div>';
  const perLand = '<h2>Per land</h2><table><tr><th>Land</th><th class="n">Bezoeken</th><th class="n">Luisteren</th><th class="n">Aandeel</th><th class="n">Sinds</th></tr>'
    + landen.map(([c, o]) => '<tr><td>' + esc(land(c)) + '<div class="bar" style="width:' + Math.max(1, pct(o.bezoek)) + '%"></div></td><td class="n">' + o.bezoek + '</td><td class="n">' + o.luister
      + '</td><td class="n">' + pct(o.bezoek) + '%</td><td class="n">' + esc(dagNaam(o.eerst)) + '</td></tr>').join('') + '</table>';
  const perDag = '<h2>Per dag</h2><table><tr><th>Dag</th><th class="n">Bezoeken</th><th class="n">Luisteren</th><th>Landen</th></tr>'
    + dagen.map(([d, o]) => '<tr><td class="n" style="text-align:left">' + esc(dagNaam(d)) + '</td><td class="n">' + o.bezoek + '</td><td class="n">' + o.luister + '</td><td class="ll">'
      + [...o.landen].sort(byBezoek).map(([c, x]) => esc(land(c)) + ' ' + (x.bezoek || x.luister)).join(' · ') + '</td></tr>').join('') + '</table>';
  const html = head + '<h1>Zenderhopper: anonieme teller</h1><p class="k" style="margin-top:0">Laatste 30 dagen</p>' + cards
    + (rows.length ? perLand + perDag : '<p>Nog niets geteld.</p>')
    + '<p class="k" style="margin-top:26px">Per browser hooguit één bezoek en één keer luisteren per dag (UTC). Alleen dag, land en aantal; geen IP-adressen of cookies. '
    + 'Je eigen bezoeken tellen mee, tenzij je de site één keer opent met ?tel=uit.</p></body></html>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function reply(body, maxAge) {
  return new Response(JSON.stringify(body), {
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': maxAge ? 'public, max-age=' + maxAge : 'no-store' }, CORS)
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/') return reply({ ok: true, gebruik: '/hoes?a=<artiest>&t=<titel>' }, 3600);
    if (url.pathname === '/tel' && request.method === 'POST') {
      try { return await tel(request, env || {}, url); } catch (e) { return new Response(null, { status: 204, headers: CORS }); }
    }
    if (url.pathname === '/tellers' && request.method === 'GET') return tellers(env || {});
    if (url.pathname === '/kamer') return kamer(request, env || {}, url);
    if (url.pathname !== '/hoes' || request.method !== 'GET') return new Response('Niet gevonden', { status: 404, headers: CORS });
    const a = (url.searchParams.get('a') || '').trim().slice(0, 120), t = (url.searchParams.get('t') || '').trim().slice(0, 160);
    if (!a || !t) return reply({ url: '', src: '', fout: 'artiest en titel nodig' }, 0);
    /* diagnose: elke bron los, met tijd en eventuele fout; wordt niet bewaard */
    if (url.searchParams.has('diagnose')) {
      const run = async (naam, f) => { const t0 = Date.now(); try { const u = await f(a, t); return { naam, ms: Date.now() - t0, url: u || '' }; } catch (e) { return { naam, ms: Date.now() - t0, fout: String(e && e.message || e).slice(0, 160) }; } };
      return reply({ bronnen: await Promise.all([run('iTunes', itunes), run('Deezer', deezer), run('MusicBrainz', musicbrainz)]) }, 0);
    }
    try {
      const r = await findCover(a, t);
      return reply(r, r.url ? WEEK : DAG);
    } catch (e) {
      return reply({ url: '', src: '', fout: 'zoeken mislukt' }, 0);
    }
  }
};
