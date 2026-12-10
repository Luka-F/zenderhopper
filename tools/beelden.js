#!/usr/bin/env node
/* Beelden voor de GitHub-pagina (README) en de deelplaatjes, opnieuw te maken na een wijziging in het ontwerp.

   Start een eigen webservertje voor deze map en een onzichtbare test-Chrome (eigen tijdelijk profiel, geluid uit), met
   de instellingen en Mijn lijst uit tools/beelden-instellingen.json. Er spelen echte zenders, dus titels en hoezen zijn
   die van dat moment. Maakt in beelden/:
     radio-licht.jpg, radio-donker.jpg  het gewone scherm, voor de lichte en de donkere stand van GitHub
     draaiknop.webp                     volledig scherm, drie keer naar de volgende zender op de schaal (bewegende WebP)
     stuiteren.webp                     de stuiterende rustige stand van de tv-stand, tot hij een hoek raakt (met ?tvsnel)
     zenders-kiezen.jpg                 het scherm Zenders kiezen
     uiterlijk.jpg                      de drie spelers onder elkaar: Plaat, Kaart en Sfeer
     telefoon.jpg                       de QR-code op de radio en de bediening op een telefoon (via de echte Worker,
                                        die localhost toelaat); de koppeling wordt daarna gestopt
     github-preview.png                 1280 x 640, voor GitHub: Settings > Social preview (alleen met de hand in te stellen)
   en deelplaatje.png (1200 x 630, Open Graph van de site), allebei uit tools/deelplaatje.html.

   Gebruik:  node tools/beelden.js [--alleen radio,draaiknop,stuiteren,kiezen,uiterlijk,telefoon,deelplaatje] [--ruw]
     --alleen  maak alleen deze beelden
     --ruw     bewaar de losse schermafbeeldingen en beelden van de GIF's (de map staat aan het eind in de uitvoer)
     --chrome  pad naar Chrome (of zet CHROME); --python  pad naar Python (of zet PYTHON)
   Nodig: Node 22 of nieuwer, Google Chrome en Python 3 met Pillow (pip install pillow). */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'beelden');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const ALLES = ['radio', 'draaiknop', 'kiezen', 'uiterlijk', 'telefoon', 'stuiteren', 'deelplaatje'];
const DOEN = arg('alleen') ? String(arg('alleen')).split(',') : ALLES;
const PY = arg('python', process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-beelden-'));
const BG = '#0C0F12';

/* ---------- instellingen en Mijn lijst: ids uit het bestand, de rest uit de catalogus ---------- */
const CONF = JSON.parse(fs.readFileSync(path.join(__dirname, 'beelden-instellingen.json'), 'utf8'));
const ZH = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'zenders-data.js'), 'utf8'))(w); return w.ZH_DATA; })();
const CAT = (ZH.stations || []).concat(ZH.intStations || []);
const lijst = ids => ids.map(x => {
  const id = x.replace(/^-/, ''), c = CAT.find(s => s.id === id);
  if (!c) throw new Error('zender ' + id + ' staat niet in zenders-data.js');
  return { id, name: c.name, url: c.url, on: !x.startsWith('-') };
});

/* ---------- webservertje voor deze map ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(r);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

/* ---------- test-Chrome en DevTools-protocol ---------- */
function chromePath() {
  const eigen = arg('chrome', process.env.CHROME);
  if (eigen) return eigen;
  const c = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'
  ].filter(Boolean);
  const f = c.find(p => fs.existsSync(p));
  if (!f) throw new Error('Chrome niet gevonden; geef het pad mee met --chrome');
  return f;
}
async function startChrome(prof) {
  const proc = spawn(chromePath(), [`--user-data-dir=${prof}`, '--remote-debugging-port=0', '--headless=new', '--no-first-run',
    '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const file = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 80; i++) {
    if (fs.existsSync(file)) { const [port, p] = fs.readFileSync(file, 'utf8').trim().split('\n'); if (p) return { proc, url: `ws://127.0.0.1:${port}${p}` }; }
    await sleep(250);
  }
  throw new Error('Chrome start niet');
}
function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const wait = new Map(), on = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); }
    else if (d.method) on.forEach(h => h(d));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const i = ++id; wait.set(i, { ok, no }); ws.send(JSON.stringify(Object.assign({ id: i, method, params }, sessionId ? { sessionId } : {}))); });
  return new Promise((res, rej) => { ws.onopen = () => res({ send, on: h => on.push(h), close: () => ws.close() }); ws.onerror = () => rej(new Error('geen verbinding met Chrome')); });
}

const fouten = [];
/* een tabblad met een vaste maat; ev = JavaScript in de pagina, shot = schermafbeelding, rec = beelden opnemen */
async function tab(cdp, base, { w, h, dsf = 1, mobile = false }) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: S } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => cdp.send(m, p, S);
  let frames = null;
  cdp.on(d => {
    if (d.sessionId !== S) return;
    if (d.method === 'Runtime.exceptionThrown') fouten.push(d.params.exceptionDetails.exception?.description?.split('\n')[0] || d.params.exceptionDetails.text);
    if (d.method === 'Page.screencastFrame') {
      if (frames) frames.push({ t: d.params.metadata.timestamp * 1000, data: d.params.data });
      send('Page.screencastFrameAck', { sessionId: d.params.sessionId }).catch(() => {});
    }
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('in de pagina: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const nav = async (url, ms = 3500) => { await send('Page.navigate', { url: url.startsWith('http') ? url : base + url }); await sleep(ms); };
  const shot = async file => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; };
  const key = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk }); };
  const click = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('niet gevonden: ' + ${JSON.stringify(sel)}); e.click(); })()`);
  const rect = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })()`);
  const rec = {
    start: async (maxWidth, maxHeight) => { frames = []; await send('Page.startScreencast', { format: 'png', maxWidth, maxHeight, everyNthFrame: 1 }); },
    stop: async (dir, mid) => {
      await send('Page.stopScreencast');
      const f = frames; frames = null;
      fs.mkdirSync(dir, { recursive: true });
      f.forEach((x, i) => fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '_' + Math.round(x.t) + '.png'), Buffer.from(x.data, 'base64')));
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ mid: mid || (f[0].t + f[f.length - 1].t) / 2 }));
      return f.length;
    }
  };
  return { send, ev, nav, shot, key, click, rect, rec, close: () => cdp.send('Target.closeTarget', { targetId }) };
}

/* de site openen met de instellingen uit het bestand (plus wat een beeld anders nodig heeft) */
async function open(p, extra = {}, query = '') {
  await p.nav('manifest.webmanifest', 300);   /* zelfde adres, zonder de radio: eerst de opslag vullen */
  const s = Object.assign({}, CONF.settings, extra, { tv: Object.assign({}, CONF.settings.tv, extra.tv || {}) });
  const set = { 'zenderhopper.settings': s, 'zenderhopper.list2': lijst(CONF.nl), 'zenderhopper.list2int': lijst(CONF.int), 'zenderhopper.last': CONF.last, 'zenderhopper.lastInt': CONF.lastInt };
  await p.ev(`(() => { localStorage.clear(); const s = ${JSON.stringify(set)}; for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); localStorage.setItem('zh-tel-uit', '1'); })()`);
  await p.nav('?tel=uit' + query);
}
/* spelen en wachten op een nummer met hoes; anders door naar de volgende zender */
async function speelNummer(p) {
  await p.click('[data-act="toggle"]');
  let st = null;
  for (let z = 0; z < 24; z++) {   /* rond het hele uur hebben veel zenders reclame of nieuws: dan rustig verder zoeken */
    for (let i = 0; i < 16; i++) {
      await sleep(700);
      /* een echte hoes: zonder hoes staat daar het logo van de zender (img.cv-logo), en dat telt niet */
      st = await p.ev(`(() => { const c = document.querySelector('[data-role="npCover"] img:not(.cv-logo)'); return { hoes: !!(c && c.complete && c.naturalWidth), wat: (document.querySelector('[data-role="npCap"]') || {}).textContent, titel: document.title }; })()`);
      if (st.hoes && st.wat === 'Nu' && !/^Zenderhopper/.test(st.titel)) { await sleep(2500); return st.titel; }
    }
    console.log('  (' + st.titel + ': ' + (st.wat || '-') + (st.hoes ? '' : ', geen hoes') + '; volgende zender)');
    await p.key('n', 'KeyN', 78);
  }
  throw new Error('geen zender met een nummer en hoes gevonden (laatste: ' + JSON.stringify(st) + ')');
}
const py = (...a) => process.stdout.write('  ' + execFileSync(PY, [path.join(__dirname, 'beelden.py'), ...a.map(String)], { encoding: 'utf8' }));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}/`;
  const prof = path.join(TMP, 'profiel');
  const chrome = await startChrome(prof), cdp = await connect(chrome.url);
  const raw = n => path.join(TMP, n);
  try {
    /* ---------- gewoon scherm, volledig scherm, Zenders kiezen, uiterlijk en telefoon: één tabblad van 1440 x 900 ---------- */
    if (DOEN.some(x => ['radio', 'draaiknop', 'kiezen', 'uiterlijk', 'telefoon'].includes(x))) {
      const p = await tab(cdp, base, { w: 1440, h: 900 });
      await open(p, { tv: { on: false } });   /* tv-stand uit: anders opent hij meteen in volledig scherm */
      console.log('speelt: ' + await speelNummer(p));
      const onder = async () => { const f = await p.rect('#lcdMain'); return Math.min(900, Math.round(f.b + 30)); };   /* net onder de stoffen rand */
      if (DOEN.includes('radio')) {
        for (const [scheme, naam] of [['light', 'radio-licht'], ['dark', 'radio-donker']]) {
          await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
          await sleep(1500);
          py('jpg', await p.shot(raw(naam + '.png')), path.join(OUT, naam + '.jpg'), 0, 0, 1440, await onder());
        }
      }
      await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
      if (DOEN.includes('uiterlijk')) {
        /* de drie spelers onder elkaar: alleen het bovenste deel van de radio, tot de schaal (daar verschillen ze) */
        const looks = [];
        for (const look of ['plaat', 'kaart', 'sfeer']) {
          await p.click(`[data-player="${look}"]`);
          await sleep(2500);
          const a = await p.rect('#lcdMain'), b = await p.rect('#dialMain');
          const f = await p.shot(raw('look-' + look + '.png'));
          const uit = raw('look-' + look + '-uit.png');
          execFileSync(PY, ['-c', `from PIL import Image; Image.open(r'${f}').crop((${Math.round(a.l)}, ${Math.round(a.t)}, ${Math.round(a.r)}, ${Math.round(b.t)})).save(r'${uit}')`]);
          looks.push(uit);
        }
        await p.click(`[data-player="${CONF.settings.player}"]`);
        await sleep(1500);
        py('onder', path.join(OUT, 'uiterlijk.jpg'), 1200, BG, ...looks);
      }
      if (DOEN.includes('kiezen')) {
        await p.click('[data-go="kiezen"]');
        await sleep(2500);
        await p.ev('scrollTo(0, 0)');
        await sleep(500);
        py('jpg', await p.shot(raw('kiezen.png')), path.join(OUT, 'zenders-kiezen.jpg'), 0, 0, 1440, 900);
        await p.click('[data-go="radio"]');
        await sleep(1500);
      }
      if (DOEN.includes('draaiknop')) {
        /* bewegende WebP: de wazige hoes van Sfeer geeft in een GIF ringen */
        await p.key('f', 'KeyF', 70);
        await sleep(6500);   /* de melding 'Volledig scherm' is dan weg */
        await p.rec.start(800, 500);
        await sleep(800);
        /* de kant op waar FM-zenders liggen (hoog op de schaal: terug), anders komt hij bij de online zenders zonder frequentie */
        const mhz = parseFloat(String(await p.ev(`document.querySelector('#screenFs [data-role="readout"]').textContent`)).replace(',', '.'));
        const knop = mhz > 98 ? '#screenFs [data-act="prev"]' : '#screenFs [data-act="next"]';
        for (let i = 0; i < 3; i++) { await p.click(knop); await sleep(3400); }
        await p.rec.stop(raw('draaiknop'));
        py('gif', raw('draaiknop'), path.join(OUT, 'draaiknop.webp'), 15, 5200, 5200, 800, 0, 'nee');
        await p.key('Escape', 'Escape', 27);
        await sleep(1500);
      }
      if (DOEN.includes('telefoon')) {
        /* als laatste: daarna wordt de koppeling gestopt, en die melding hoort in geen ander beeld */
        await p.click('[data-act="remote"]');
        await sleep(2500);
        const link = await p.ev(`document.getElementById('rmUrl').value`);
        /* zoals op de echte site: daar staat het adres van de site in het vakje, niet dat van deze test */
        await p.ev(`document.getElementById('rmUrl').value = ${JSON.stringify(link.replace(base, 'https://luka-f.github.io/zenderhopper/'))}`);
        const tel = await tab(cdp, base, { w: 390, h: 844, dsf: 2, mobile: true });
        await tel.nav(link, 7000);
        const radioShot = await p.shot(raw('qr.png'));
        const telShot = await tel.shot(raw('telefoon.png'));
        py('naast', path.join(OUT, 'telefoon.jpg'), 900, BG, radioShot, telShot);
        await tel.close();
        await p.click('[data-rm="stop"]');   /* deze koppelcode staat nu in een beeld: meteen weggooien */
        await sleep(800);
      }
      await p.close();
    }

    /* ---------- stuiteren: tv-stand, rustige stand meteen, opnemen tot hij een hoek raakt ---------- */
    if (DOEN.includes('stuiteren')) {
      const p = await tab(cdp, base, { w: 1280, h: 720 });
      await open(p, { tv: { on: true, start: 'wacht', scherm: 'gewoon', saver: 'stuiter' } }, '&tvsnel');
      console.log('speelt: ' + await speelNummer(p));
      await p.click('[data-act="tvRest"]');
      await sleep(1500);
      await p.ev(`(() => { window.__hoek = 0; document.querySelector('#tvRest .rest-b').addEventListener('animationstart', e => { if (e.animationName === 'restCorner' && !window.__hoek) window.__hoek = Date.now(); }); })()`);
      await p.rec.start(800, 450);
      const t0 = Date.now();
      let hoek = 0;
      while (!hoek && Date.now() - t0 < 180000) { await sleep(250); hoek = await p.ev('window.__hoek'); }
      if (hoek) await sleep(3500);
      const n = await p.rec.stop(raw('stuiteren'), hoek ? hoek : Date.now() - 3500);
      console.log(hoek ? `  hoek geraakt na ${Math.round((hoek - t0) / 1000)} s (${n} beelden)` : '  geen hoek in 3 minuten: gewoon de laatste seconden');
      py('gif', raw('stuiteren'), path.join(OUT, 'stuiteren.webp'), 15, 4200, 2800, 800, 0, 'nee');
      await p.close();
    }

    /* ---------- deelplaatjes ---------- */
    if (DOEN.includes('deelplaatje')) {
      for (const [w, h, f] of [[1200, 630, path.join(ROOT, 'deelplaatje.png')], [1280, 640, path.join(OUT, 'github-preview.png')]]) {
        const p = await tab(cdp, base, { w, h });
        await p.nav(`tools/deelplaatje.html?w=${w}&h=${h}`, 1500);
        /* de lettertypen komen van Google met display=block: tot ze er zijn is de tekst onzichtbaar. fonts.ready wacht alleen
           op wat al geladen wordt, dus elk lettertype zelf laden en nagaan dat het er is (anders mist de kop in het beeld) */
        const lt = await p.ev(`(async () => {
          const F = ['800 112px "Bricolage Grotesque"', '500 40px "IBM Plex Sans"', '500 26px "IBM Plex Mono"'];
          /* fonts.check zegt ook ja als het lettertype nog niet bekend is; daarom per familie een geladen lettertype zoeken */
          const er = fam => [...document.fonts].some(x => x.family.replace(/["']/g, '') === fam && x.status === 'loaded');
          for (let i = 0; i < 40; i++) {
            if (document.readyState === 'complete') { await Promise.all(F.map(f => document.fonts.load(f, 'Zenderhopper 0123456789 MHz'))); if (['Bricolage Grotesque', 'IBM Plex Sans', 'IBM Plex Mono'].every(er)) return true; }
            await new Promise(r => setTimeout(r, 250));
          }
          return false;
        })()`);
        if (!lt) throw new Error('de lettertypen van ' + path.basename(f) + ' laden niet (geen internet?)');
        await p.ev('document.fonts.ready.then(() => true)');
        await sleep(300);
        await p.shot(f);
        console.log(`  ${path.basename(f)}: ${w}x${h}, ${Math.round(fs.statSync(f).size / 1024)} KB`);
        await p.close();
      }
    }
    console.log(fouten.length ? 'Fouten in de console:\n  ' + fouten.join('\n  ') : 'Geen fouten in de console.');
  } catch (e) {
    console.log('FOUT ' + e.message);
    process.exitCode = 1;
  }
  try { await cdp.send('Browser.close'); } catch (e) {}
  cdp.close(); srv.close();
  await sleep(800);
  if (arg('ruw')) console.log('Losse beelden: ' + TMP);
  else try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
})();
