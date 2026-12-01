/* Zenderhopper hoezen-Worker: zoekt de hoes bij een nummer op en onthoudt het antwoord.
   GET /hoes?a=<artiest>&t=<titel>  geeft { url, src }  (url leeg als er geen hoes is)

   Volgorde: Deezer, dan MusicBrainz met de Cover Art Archive. Weigert een dienst even (403, 429, 503), dan nog een
   keer na een korte pauze. Antwoorden worden een week bewaard (Workers Caching), "geen hoes" een dag.
   iTunes zit hier bewust niet in: Apple weigert zoekvragen vanaf Cloudflare (gemeten: 5 van de 5 keer 429 of 403).
   Op een pc vraagt de site iTunes daarom zelf, voor deze Worker. Met ?diagnose is iTunes wel te testen. */

const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const MB_UA = 'Zenderhopper/1.0 (+https://luka-f.github.io/zenderhopper/)';
const WEEK = 7 * 24 * 3600, DAG = 24 * 3600;

const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
/* alle artiesten bij een nummer ("Annie Lennox & Al Green"): de hoes telt als een van hen klopt */
const artists = a => String(a).split(/s+(?:feat.?|ft.?|featuring|&|x|met|en|and|vs.?)s+|,s*/i).map(s => s.trim()).filter(Boolean);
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

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
function reply(body, maxAge) {
  return new Response(JSON.stringify(body), {
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': maxAge ? 'public, max-age=' + maxAge : 'no-store' }, CORS)
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/') return reply({ ok: true, gebruik: '/hoes?a=<artiest>&t=<titel>' }, 3600);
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
