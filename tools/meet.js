#!/usr/bin/env node
/* Meettest voor Zenderhopper: hoe zwaar is de site voor de computer?

   Start een eigen webservertje voor deze map, opent een aparte test-Chrome (eigen tijdelijk profiel, geluid uit) en meet:
   1. eerste bezoek: hoeveel er wordt binnengehaald (zonder radiostream), ingepakt zoals GitHub Pages het stuurt
   2. per Beweging-stand (Vol, Licht, Uit), op het gewone en het volledige scherm, terwijl Radio 538 speelt (geluid op 0):
      - beelden per seconde die Chrome tekent. Dit is de maat die telt: elk getekend beeld kost vast werk, en hij is
        stabiel en op elke computer gelijk. Afspraak: Vol ~60, Licht hooguit 30, Uit (bijna) 0.
      - processortijd van Chrome in procenten van één kern, ter indicatie: die schommelt met wat de computer verder doet.
   3. fouten in de console
   Daarna vergelijkt hij met tools/meet-basis.json (als die er is). Met --bewaar wordt deze meting de nieuwe basis.
   Klaar met 0 als alles goed is; met 1 bij fouten, te veel beelden per seconde of een veel zwaarder eerste bezoek.

   Gebruik:   node tools/meet.js [--sec 6] [--rondes 2] [--bewaar] [--url <adres>] [--chrome <pad>] [--breed 1440] [--hoog 900]
     --sec     seconden per meting (standaard 6); elke stand wordt --rondes keer gemeten en de laagste telt
     --bewaar  deze meting opslaan als basis om later mee te vergelijken
     --url     een ander adres meten, bv. https://luka-f.github.io/zenderhopper/?tel=uit (de live site, telt niet mee)
     --chrome  pad naar Chrome als hij niet op de gewone plek staat (of zet CHROME)

   Nodig: Node 22 of nieuwer en Google Chrome. Laat het scherm aan en het testvenster zichtbaar zolang hij meet:
   bij een vergrendeld of uitgeschakeld scherm tekent Chrome niets en klopt de meting niet (de test waarschuwt dan).
   De uitkomst hangt af van de computer: vergelijk alleen metingen van dezelfde computer. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BASIS = path.join(__dirname, 'meet-basis.json');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const SEC = Number(arg('sec', 6)), ROUNDS = Number(arg('rondes', 2));
const W = Number(arg('breed', 1440)), H = Number(arg('hoog', 900));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- webservertje: deze map, ingepakt (gzip) zoals GitHub Pages ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      const type = TYPES[path.extname(f)] || 'application/octet-stream', pack = /text|javascript|json|svg/.test(type) && /gzip/.test(q.headers['accept-encoding'] || '');
      r.writeHead(200, Object.assign({ 'content-type': type, 'cache-control': 'no-store' }, pack ? { 'content-encoding': 'gzip' } : {}));
      const s = fs.createReadStream(f);
      (pack ? s.pipe(zlib.createGzip()) : s).pipe(r);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

/* ---------- test-Chrome ---------- */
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
  const args = [`--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    /* blijf tekenen, ook als het venster (deels) achter een ander venster staat */
    '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--window-position=40,40', `--window-size=${W},${H}`, 'about:blank'];
  const proc = spawn(chromePath(), args, { stdio: 'ignore' });
  const file = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 80; i++) {
    if (fs.existsSync(file)) { const [port, p] = fs.readFileSync(file, 'utf8').trim().split('\n'); if (p) return { proc, url: `ws://127.0.0.1:${port}${p}` }; }
    await sleep(250);
  }
  throw new Error('test-Chrome start niet (geen DevToolsActivePort)');
}

/* ---------- DevTools-verbinding (één verbinding, de pagina via een sessie) ---------- */
function connect(url) {
  const ws = new WebSocket(url);
  let id = 0; const wait = new Map(), on = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); }
    else if (d.method) on.forEach(h => h(d));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const i = ++id; wait.set(i, { ok, no }); ws.send(JSON.stringify(Object.assign({ id: i, method, params }, sessionId ? { sessionId } : {}))); });
  return new Promise((res, rej) => { ws.onopen = () => res({ ws, send, on: h => on.push(h), off: h => { const i = on.indexOf(h); if (i >= 0) on.splice(i, 1); } }); ws.onerror = () => rej(new Error('geen verbinding met de test-Chrome')); });
}

/* processortijd per soort Chrome-proces, in procent van één kern, over SEC seconden */
async function cpu(cdp) {
  const snap = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const a = await snap(), t0 = performance.now();
  await sleep(SEC * 1000);
  const b = await snap(), el = (performance.now() - t0) / 1000;
  const r = { tot: 0 };
  for (const p of b) {
    const o = a.find(x => x.id === p.id); if (!o) continue;
    const d = 100 * (p.cpuTime - o.cpuTime) / el, t = String(p.type).toLowerCase() === 'gpu' ? 'gpu' : String(p.type).toLowerCase();
    r.tot += d; r[t] = (r[t] || 0) + d;
  }
  for (const k in r) r[k] = Math.round(r[k] * 10) / 10;
  return r;
}

/* beelden per seconde die Chrome echt tekent (alleen beelden waarin iets veranderde), via een klein meekijkbeeld.
   Dit is de stabiele maat: hij hangt niet af van hoe druk de computer toevallig is. */
async function fps(cdp, S, sec = 3) {
  let n = 0;
  const h = d => { if (d.sessionId === S && d.method === 'Page.screencastFrame') { n++; cdp.send('Page.screencastFrameAck', { sessionId: d.params.sessionId }, S).catch(() => {}); } };
  cdp.on(h);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 5, maxWidth: 160, maxHeight: 100, everyNthFrame: 1 }, S);
  await sleep(500); n = 0;
  const t0 = performance.now();
  await sleep(sec * 1000);
  const r = n / ((performance.now() - t0) / 1000);
  await cdp.send('Page.stopScreencast', {}, S);
  cdp.off(h);
  return Math.round(r);
}

(async () => {
  const srv = arg('url') ? null : await serve();
  const URL_ = arg('url') || `http://127.0.0.1:${srv.address().port}/`;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-meet-'));
  const chrome = await startChrome(prof);
  const cdp = await connect(chrome.url);
  const done = async code => {
    try { await cdp.send('Browser.close'); } catch (e) {}
    if (srv) srv.close();
    for (let i = 0; i < 10; i++) { try { fs.rmSync(prof, { recursive: true, force: true }); break; } catch (e) { await sleep(500); } }
    process.exit(code);
  };
  try {
    const page = (await cdp.send('Target.getTargets')).targetInfos.find(t => t.type === 'page');
    const { sessionId: S } = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    const send = (m, p) => cdp.send(m, p, S);
    const ev = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error('in de pagina: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
      return r.result.value;
    };
    const key = async (k, code, vk) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); };

    /* fouten en binnengehaalde bytes bijhouden */
    const errors = [], files = new Map();
    cdp.on(d => {
      if (d.sessionId !== S) return;
      if (d.method === 'Runtime.exceptionThrown') errors.push((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text).split('\n')[0]);
      /* netwerkmeldingen (een hoes die niet bestaat, een zoekdienst die even weigert) horen bij normaal gebruik; die tellen niet */
      if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && d.params.entry.source !== 'network') errors.push(d.params.entry.text.split('\n')[0]);
      if (d.method === 'Network.requestWillBeSent' && !d.params.request.url.startsWith('data:')) files.set(d.params.requestId, { url: d.params.request.url, bytes: 0 });
      if (d.method === 'Network.loadingFinished' && files.has(d.params.requestId)) files.get(d.params.requestId).bytes = d.params.encodedDataLength;
    });
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });

    /* 1. eerste bezoek */
    await send('Page.navigate', { url: URL_ });
    await sleep(6000);
    const loaded = [...files.values()].filter(f => f.bytes > 0);
    const weight = { kb: Math.round(loaded.reduce((s, f) => s + f.bytes, 0) / 1024), bestanden: loaded.length,
      grootste: loaded.sort((a, b) => b.bytes - a.bytes).slice(0, 4).map(f => decodeURIComponent(f.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]).slice(0, 48) + ' ' + Math.round(f.bytes / 1024) + ' KB') };
    await send('Network.disable');

    /* 2. spelen: geluid op 0, geen locatie, Radio 538 */
    await ev(`(() => { const n = [...document.querySelectorAll('button')].find(b => /Liever niet/.test(b.textContent)); if (n) n.click();
      document.querySelectorAll('[data-role="vol"]').forEach(x => { x.value = 0; x.dispatchEvent(new Event('input', { bubbles: true })); }); return true; })()`);
    let live = false;
    for (let i = 0; i < 3 && !live; i++) {
      await ev(`(() => { const b = [...document.querySelectorAll('#dialMain .lbl')].find(x => (x.getAttribute('aria-label') || '').startsWith('Stem af op Radio 538,')); if (b) b.click(); return !!b; })()`);
      for (let j = 0; j < 20 && !live; j++) { await sleep(1000); live = await ev(`!!document.querySelector('#screenRadio [data-role="status"][data-s="live"], [data-role="status"][data-s="live"]')`); }
    }
    if (!live) throw new Error('Radio 538 speelt niet (geen internet?)');
    await ev('Element.prototype.requestFullscreen = function () { return Promise.resolve(); }; true');   /* volledig scherm zonder echte klik */

    const state = () => ev(`({ fs: !document.getElementById('screenFs').hidden,
      echt: !!document.querySelector((document.getElementById('screenFs').hidden ? '#screenRadio' : '#screenFs') + ' [data-role="npEq"].live'),
      anim: document.getAnimations().filter(a => a.playState === 'running').length })`);
    await sleep(8000);   /* opwarmen: hoes zoeken, profiel wegschrijven en dergelijke eerst laten uitrazen */
    /* elke stand ROUNDS keer; de laagste telt (een toevallige uitschieter van Chrome zelf telt zo niet mee) */
    const rows = [];
    for (const view of ['gewoon', 'volledig']) {
      if (view === 'volledig') { await key('f', 'KeyF', 70); await sleep(2500); }
      for (const m of ['vol', 'licht', 'uit']) {
        await ev(`(() => { document.querySelector('[data-lite="${m}"]').click(); return true; })()`);
        let best = null, s;
        for (let k = 0; k < ROUNDS; k++) {
          await sleep(2500);
          s = await state();
          const c = await cpu(cdp);
          if (!best || c.tot < best.tot) best = c;
        }
        if ((view === 'volledig') !== s.fs) throw new Error('volledig scherm ging niet ' + (s.fs ? 'uit' : 'aan'));
        const f = await fps(cdp, S);
        rows.push({ scherm: view, beweging: m, beeldenPerSec: f, cpu: best, animaties: s.anim, echteBalkjes: s.echt });
        console.log(`  ${view.padEnd(9)} ${m.padEnd(6)} ${String(f).padStart(3)} beelden/s ${String(best.tot).padStart(6)} %   (pagina ${best.renderer || 0}, gpu ${best.gpu || 0}, browser ${best.browser || 0})   lopende animaties ${s.anim}${s.echt ? ', echte balkjes' : ''}`);
      }
    }
    await ev(`(() => { document.querySelector('[data-lite="vol"]').click(); return true; })()`);

    const run = { datum: new Date().toISOString().slice(0, 16).replace('T', ' '), url: arg('url') ? URL_ : 'lokaal', sec: SEC, venster: W + 'x' + H,
      processor: (os.cpus()[0] || {}).model, eersteBezoek: weight, metingen: rows, fouten: errors };

    /* 3. verslag */
    console.log('\nEerste bezoek: ' + weight.kb + ' KB in ' + weight.bestanden + ' bestanden (grootste: ' + weight.grootste.join(', ') + ')');
    console.log('Fouten in de console: ' + (errors.length ? errors.length + '\n  ' + [...new Set(errors)].join('\n  ') : 'geen'));
    const find = (r, v, m) => r.find(x => x.scherm === v && x.beweging === m);
    let warn = false;
    /* vaste afspraken, op elke computer gelijk: Licht hooguit 30 beelden per seconde, Uit (bijna) stil */
    const MAX = { licht: 33, uit: 5 };
    /* Vol hoort ~60 te halen. Lukt dat niet, dan was de computer te druk of tekende Chrome niet: dan zegt de meting niets.
       (Drukte kan het aantal beelden alleen omlaag duwen, dus 'te veel beelden' blijft ook dan een echte waarschuwing.) */
    const slow = rows.filter(r => r.beweging === 'vol' && r.beeldenPerSec < 40);
    if (slow.length) { warn = true; console.log('\nLet op: bij Vol haalt Chrome maar ' + slow.map(r => r.beeldenPerSec).join(' en ') + ' beelden per seconde. De computer was te druk (andere programma\'s, een ander tabblad met geluid of animaties?) of het scherm was uit. Meet opnieuw.'); }
    for (const r of rows) if (MAX[r.beweging] != null && r.beeldenPerSec > MAX[r.beweging]) { warn = true; console.log(`\nZWAARDER: ${r.scherm} scherm, ${r.beweging}: ${r.beeldenPerSec} beelden per seconde (afspraak: hooguit ${MAX[r.beweging]}). Er loopt iets mee dat de hartslag of de stilstand omzeilt.`); }
    if (fs.existsSync(BASIS)) {
      const b = JSON.parse(fs.readFileSync(BASIS, 'utf8'));
      console.log('\nVergeleken met de basis van ' + b.datum + (b.processor !== run.processor ? ' (ANDERE COMPUTER: ' + b.processor + ')' : '') + ':');
      for (const r of rows) {
        const o = find(b.metingen, r.scherm, r.beweging); if (!o) continue;
        /* ter indicatie. De beelden per seconde zijn hierboven al getoetst aan de vaste afspraken; bij Vol zijn meer beelden
           juist het doel. De processortijd schommelt met wat de computer verder doet (tot een factor twee tussen metingen). */
        console.log(`  ${r.scherm.padEnd(9)} ${r.beweging.padEnd(6)} ${String(o.beeldenPerSec ?? '?').padStart(3)} -> ${String(r.beeldenPerSec).padStart(3)} beelden/s   (processor ${o.cpu.tot} % -> ${r.cpu.tot} %)`);
      }
      const dk = run.eersteBezoek.kb - b.eersteBezoek.kb;
      if (dk > 30) warn = true;
      console.log(`  eerste bezoek ${b.eersteBezoek.kb} KB -> ${run.eersteBezoek.kb} KB (${dk >= 0 ? '+' : ''}${dk})${dk > 30 ? '  ZWAARDER' : ''}`);
    } else console.log('\nNog geen basis om mee te vergelijken. Bewaar deze meting met --bewaar.');
    if (arg('bewaar')) {
      if (slow.length || errors.length) console.log('\nNIET bewaard als basis: deze meting is niet betrouwbaar of had fouten.');
      else { fs.writeFileSync(BASIS, JSON.stringify(run, null, 2) + '\n'); console.log('\nBewaard als basis: ' + path.relative(ROOT, BASIS)); }
    }
    await done(errors.length || warn ? 1 : 0);
  } catch (e) {
    console.error('FOUT: ' + e.message);
    await done(2);
  }
})();
