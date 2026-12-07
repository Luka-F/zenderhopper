/* Kamer (Durable Object): geeft de knoppen van een telefoon door aan de radio (een tv of computer met Zenderhopper) en
   wat er speelt terug. De radio maakt een koppelcode en laat die als QR-code zien; elke code is een eigen kamer.
   De kamer bewaart niets: hij kent alleen de open verbindingen, elk met een rol ('radio' of 'tel'). Wat een telefoon
   stuurt gaat naar de radio, wat de radio stuurt naar de telefoons; de inhoud bekijkt hij niet. Na elke verandering
   hoort iedereen hoe het ervoor staat: de telefoons of de radio er is ({t:'radio',on}), de radio hoeveel telefoons er
   zijn ({t:'tel',n}). Er is steeds één radio: komt er een nieuwe bij (een tweede venster met dezelfde code), dan sluit
   de oude met code 4001 en verbindt die niet vanzelf opnieuw.
   Met de hibernation-API slaapt de kamer zolang er niets gebeurt, ook met open verbindingen; 'ping' beantwoordt
   Cloudflare zelf met 'pong', zonder hem te wekken. Een gewone klasse (geen DurableObject uit cloudflare:workers),
   zodat hij ook buiten Cloudflare te testen is. */
const MAX_TEL = 8;            /* zoveel telefoons tegelijk in één kamer */
const MAX_BERICHT = 4096;     /* tekens; een status van de radio is zo'n 400 */
const MAX_PER_10S = 40;       /* berichten per verbinding per 10 seconden; daarboven worden ze weggegooid */
export const KAMER_ROLLEN = ['radio', 'tel'];

export class Kamer {
  constructor(state) {
    this.state = state;
    this.tel = new Map();     /* per verbinding: [begin van het venster, aantal] (alleen zolang de kamer wakker is) */
    try { state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } catch (e) {}
  }
  async fetch(request) {
    const rol = new URL(request.url).searchParams.get('rol');
    if (!KAMER_ROLLEN.includes(rol)) return new Response('rol ontbreekt', { status: 400 });
    if (rol === 'tel' && this.open('tel').length >= MAX_TEL) return new Response('te veel telefoons', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.verbind(server, rol);
    return new Response(null, { status: 101, webSocket: client });
  }
  /* een nieuwe verbinding aannemen (los van fetch, zodat een test het ook kan) */
  verbind(ws, rol) {
    const oud = rol === 'radio' ? this.open('radio') : [];
    this.state.acceptWebSocket(ws, [rol]);
    oud.forEach(o => { try { o.close(4001, 'andere radio'); } catch (e) {} });
    this.stand(oud);
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_BERICHT || msg === 'ping') return;
    const now = Date.now(), r = this.tel.get(ws);
    if (!r || now - r[0] > 10e3) this.tel.set(ws, [now, 1]);
    else if (++r[1] > MAX_PER_10S) return;
    const naar = this.rol(ws) === 'tel' ? 'radio' : 'tel';
    this.open(naar).forEach(o => { try { o.send(msg); } catch (e) {} });
  }
  webSocketClose(ws) { this.tel.delete(ws); this.stand([ws]); }
  webSocketError(ws) { this.tel.delete(ws); this.stand([ws]); }

  rol(ws) { const t = this.state.getTags(ws) || []; return t[0] || ''; }
  /* de open verbindingen met een rol, zonder de verbindingen die net dichtgaan */
  open(rol, zonder) { return this.state.getWebSockets(rol).filter(o => o.readyState < 2 && !(zonder && zonder.includes(o))); }
  /* iedereen laten weten hoe het ervoor staat */
  stand(zonder) {
    const radios = this.open('radio', zonder), tels = this.open('tel', zonder);
    const naarTel = JSON.stringify({ t: 'radio', on: radios.length > 0 }), naarRadio = JSON.stringify({ t: 'tel', n: tels.length });
    tels.forEach(o => { try { o.send(naarTel); } catch (e) {} });
    radios.forEach(o => { try { o.send(naarRadio); } catch (e) {} });
  }
}
