# Backlog Zenderhopper

## Tv-stand: gebouwd
Instelling onder Instellingen → Op de tv (standaard uit). Wie 2 uur luistert krijgt één keer de vraag: Ja, aanzetten / Nee (een week niet vragen) / Vraag het niet meer. Aan: afstandsbediening (← → zender, ↑ ↓ volume, OK spelen of pauze, Terug), bij openen meteen spelen en volledig scherm, rustige stand na 15 of 60 minuten (of uit), toetsentest, en Als app installeren via `manifest.webmanifest` (zonder service worker, zodat een tv nooit op een oude versie blijft hangen). Testen met `?tvsnel`: vraag en rustige stand na 20 s. Kost 8 KB extra bij het eerste bezoek.

## Rustige stand stuiteren: gebouwd
Keuze Beweging in de rustige stand: Elke minuut (standaard) of Stuiteren. Stuiteren: het blok glijdt schuin over het scherm en kaatst terug van de randen, zoals het dvd-logo van vroeger. Net als bij dat logo raakt wat je ziet de schermrand precies: zwart en minimaal, zonder rand: klok, hoes en titel raken zelf de schermrand, zonder ruimte ertussen. Elke baan is één CSS-overgang (geen script per beeld). Eens per 5 tot 15 minuten (gemiddeld 10,5, gemeten met een simulatie van 24 uur op 7 schermmaten) komt hij precies in een hoek: alleen dan verschijnen dunne witte hoekjes die dichtlopen tot een kader over de buitenste 2 px van klok, hoes en titel (klaargezet bij het begin van de baan, zodat het op dezelfde klok loopt als de beweging); daartussen laat een bijna-hoek een duidelijke kier. De hoek is 42 tot 48° in plaats van precies 45°: anders wordt de baan bij sommige scherm- en blokmaten een vaste lus die de hoeken urenlang mist, of juist elke 1 à 2 minuten een hoek raakt. Volgt Beweging: Vol vloeiend (60 beelden/s), Licht 30 stapjes per seconde, Uit (of minder beweging in Windows) toch Elke minuut. Met `?tvsnel` komt de hoek meestal binnen een minuut.

## Zenderlijst via een link: gebouwd
De knop Delen bij Mijn lijst (naast Zenders toevoegen) zet Mijn lijst in een link (achter `#lijst=`, dus nooit naar een server), om op de mini-pc of een ander apparaat te openen. De kant die je gebruikt gaat altijd mee, de andere kant alleen als die afwijkt van de standaardlijst; locatie en instellingen niet. Wie de link opent kiest Vervangen, Toevoegen of Niet nu, en kan daarna 15 s lang Ongedaan maken. Een ander venster van de radio (bv. de geïnstalleerde app) neemt een gewijzigde lijst vanzelf over. Kost 4 KB extra bij het eerste bezoek.

## Bedienen met je telefoon: gebouwd
Knop met een telefoon bij de speler (gewoon en volledig scherm). Die opent een kaart met een QR-code (eigen encoder, zonder bibliotheek) en de link naar `bedien.html#k=<code>`. Op de telefoon: spelen of pauze, vorige en volgende zender, volume, en wat er speelt (hoes, titel, zender). Werkt via wifi en 4G: radio en telefoon verbinden allebei met de Worker, die per koppelcode een kamertje heeft (Durable Object `Kamer` in `worker/src/kamer.js`, met de hibernation-API, bewaart niets). De koppelcode (24 tekens) blijft op de radio bewaard, dus de telefoon werkt ook later weer; *Koppeling stoppen* gooit hem weg. Eén radio per code: het venster dat het laatst verbindt is de radio; het andere zegt dat en verbindt pas weer als je daar het koppelvenster opent. De radio stuurt alleen iets als er een telefoon verbonden is en er iets verandert; een ping elke 40 s beantwoordt Cloudflare zelf, zonder de kamer te wekken. Grenzen: alleen vanaf de site of localhost, 8 telefoons per kamer, 40 berichten per 10 s per verbinding. Beperking van browsers: de eerste keer spelen moet op de radio zelf een klik of toets zijn geweest; anders zegt de telefoon dat.
Ook op het vergrendelscherm (schakelaar op de telefoon, standaard uit): het mediavenster van een telefoon toont alleen wat de pagina zelf afspeelt, dus de pagina speelt dan 60 s stilte in een lus (een wav die hij zelf maakt) zolang de radio speelt, en geeft via de Media Session door wat er speelt. Spelen, pauze, vorige en volgende gaan naar de radio; spelen en pauze worden pas omgezet in toggle als de stand van de radio bekend is, zodat ze nooit het omgekeerde doen. Komt een knop na de slaapstand en is de verbinding stil (langer dan 50 s geen bericht, terwijl er elke 40 s een ping gaat), dan eerst opnieuw verbinden. Het geluidje volgt de radio alleen bij een wissel, zodat een andere app die het geluid overnam het niet bij elk nieuw nummer kwijtraakt. De tijdlijn in het mediavenster is die van het echte nummer: de radio stuurt begin en lengte mee (als de zender die meldt, zoals Talpa, Qmusic/JOE, Radioplayer en Classic) plus zijn eigen klok, zodat een andere klok op de telefoon niet uitmaakt. Zonder tijd geen tijdlijn: lengte oneindig (live), en in Safari, dat alleen een eindige lengte aanneemt, lengte 0. Safari zet de tijdlijn terug zodra het stille geluidje opnieuw begint; de pagina zet hem dan meteen weer goed. Eerst stond er altijd oneindig: dat weigert Safari, en dan toonde de iPhone de 20 s van het geluidje, een balk die steeds vooruit rende.

## Vindbaarheid en deelplaatje: gebouwd
In de kop van `index.html`:
- een titel die zegt wat de site is ("Zenderhopper · Radio online luisteren en vanzelf wisselen", 57 tekens; tijdens het spelen staat de zender ervoor);
- een beschrijving van 147 tekens;
- een canonical-adres, zodat links met `?tel=uit` of `#lijst=` als dezelfde pagina tellen;
- Open Graph en `twitter:card`, met `deelplaatje.png` (1200 x 630, 253 KB, onder de grens van ongeveer 300 KB die WhatsApp aanhoudt).

Het plaatje is gemaakt in de stijl van de site: het icoon, de naam, een regel uitleg en de FM-schaal met de naald. Bij een eigen domein moeten de adressen in canonical en `og:` mee veranderen. `bedien.html` had al `noindex`.

## GitHub-pagina met beelden: gebouwd
De README is een lopend verhaal: wat mensen willen weten dat Zenderhopper kan, met Shuffle voorop, en bij elk hoofdstuk een beeld (bewegende beelden van de draaiknop en het stuiteren). Wat nieuw is staat bij Releases (v1.0 tot en met v1.4, met tags op de commits van toen). De beelden staan in `beelden/` en komen uit `node tools/beelden.js`. Dat script gebruikt de instellingen en Mijn lijst uit `tools/beelden-instellingen.json`, overgenomen uit de eigen Chrome. De animaties zijn bewegende WebP: een GIF gaf ringen in de wazige hoes van Sfeer en was drie keer zo groot. De repo heeft een website-link, een beschrijving, onderwerpen, de MIT-licentie, een wiki met handleidingen (die staat in een eigen git-repo, `zenderhopper.wiki.git`), formulieren voor Issues (Zender werkt niet, Idee, met de labels `zender` en `idee`), privé melden van kwetsbaarheden (`SECURITY.md`) en Discussies met een welkomstbericht. Projects staat uit. Het deelplaatje van GitHub (`beelden/github-preview.png`) staat bij Settings → Social preview.

## Slim wisselen: gebouwd
In Shuffle wisselt hij nooit midden in een nummer. Is de wisseltijd om terwijl er een nummer speelt, dan wacht hij tot het uit is; bij Hierna staat dan *Na dit nummer*, met de resterende tijd als die bekend is (`shufAt` in `index.html`).
- **Zender meldt begin en lengte** (Talpa, Qmusic/JOE, Radioplayer, Classic): wisselen 1 s voordat het nummer afloopt in wat je hoort. Het geluid loopt achter op de begintijd: Talpa 10 s, Qmusic/JOE 26 s (`NP_HEAR`, gemeten; los van `NP_LAG`, dat voor de titel blijft uitstaan). Bij Radioplayer en Classic is dat niet gemeten en rekent hij met 0: daar kan hij een paar seconden te vroeg wisselen. Meldt de zender het volgende nummer al terwijl je het vorige nog hoort, dan wisselt hij als dat volgende begint.
- **Alleen een titel** (NPO en andere streams, KEXP, Arrow, onlineradiobox): wisselen zodra de titel verandert. Vanaf 10 s voor de wisseltijd vraagt hij de titel daarvoor om de 6 s op (Data sparen: 15 s), in plaats van om de 25 s.
- **Meteen wisselen:** bij een programma, reclame, een zender zonder titels, een nummer dat net begonnen is (hooguit 15 s), of een nummer dat nog meer dan 8 minuten duurt. Langer dan 8 minuten wacht hij nooit.
- Zelf op Volgende drukken wisselt altijd meteen.

Getest met een nagebootste klok en nagebootste titels van 538, Qmusic en NPO Radio 2 (zeven gevallen, ook op 375 px breed).

## Later
- **Net gedraaid-lijst:** de laatste nummers per zender, met een link naar Spotify of Apple Music.
- **Slaaptimer:** na een gekozen tijd zachtjes uit.
- **Kapotte streams vanzelf melden:** als een stream niet werkt, anoniem een tel per zender naar de bestaande teller in de Worker, zodat zichtbaar wordt welke zender aandacht nodig heeft. (Gemini stelde een knop naar GitHub Issues voor, maar daarvoor heeft de luisteraar een GitHub-account nodig.)
- **Search Console:** pas aanmelden als het adres vaststaat (zie Eigen domeinnaam). Op github.io kan alleen een URL-voorvoegsel (`https://luka-f.github.io/zenderhopper/`), en een `robots.txt` in deze repo telt daar niet mee (Google kijkt op `luka-f.github.io/robots.txt`).

## Lage prioriteit
- **Cloudflare:** de Worker alleen opnieuw bouwen bij wijzigingen in `worker/` (Build watch paths `worker/*` in het Cloudflare-dashboard). Nu bouwt elke push hem opnieuw; dat kan geen kwaad.
- **Automatisch zuiniger:** bij een drukke processor zelf naar Licht (Compute Pressure, Chrome 125+). Onderzocht en getest.
- **Kant-en-klare lijsten** (idee van Gemini), zoals Nieuws en praatradio of Rock. Er is al een standaardlijst en Zenders kiezen.

## Te beslissen
- **Eigen domeinnaam** (idee van Gemini, bv. zenderhopper.nl): kost een paar euro per jaar. Let op: lijst en instellingen staan per adres in de browser, dus na een verhuizing is iedereen zijn Mijn lijst kwijt, tenzij we een overstap bouwen (Delen bij Mijn lijst kan daarbij helpen: op het oude adres de link maken, op het nieuwe openen). Ook de Worker (welke adressen mogen) en de teller moeten mee.
- **Delen op Tweakers, Reddit en dergelijke** (idee van Gemini).

## Nog te controleren op echte apparaten
- iTunes-hoezen op een echte iPhone.
- Het streepje bij de balkjes weg op de mini-pc met de 4K-tv (live sinds caee794).
- Tv-stand op de mini-pc: welke knoppen de afstandsbediening stuurt (Instellingen → Op de tv → Toetsen testen), welke Windows-schaal, of de geïnstalleerde app na de eerste toets echt schermvullend is, en of hij als app meteen met geluid start (en via `chrome://apps` → Starten bij inloggen).
- Stuiteren op de mini-pc met de 4K-tv: glijdt het blok soepel en blijft de tekst scherp tijdens het bewegen.
- Zenderlijst via een link op de mini-pc: de link van de laptop openen, Vervangen kiezen, en kijken of de geïnstalleerde app de nieuwe lijst ook heeft.
- Bedienen met je telefoon op echte telefoons: de QR-code scannen met een iPhone en een Android-telefoon, en het via 4G proberen (wifi uit). De Worker zelf is na live gaan gecontroleerd (7 december): `/kamer` geeft zonder WebSocket 426, een andere website krijgt 403, en de volledige test (koppelen, spelen, zender, volume, opnieuw verbinden, koppeling stoppen) slaagt tegen de echte Worker.
- Ook op het vergrendelscherm op een echte iPhone en Android-telefoon: verschijnt Zenderhopper in het mediavenster met titel en hoes, werken spelen, pauze, vorige en volgende, ook nadat de telefoon een tijd vergrendeld was, en loopt de tijdlijn gelijk met het nummer (of is er geen als de zender geen tijd meldt). Getest is het in Chrome op deze computer (knoppen van het mediavenster nagebootst).
- Bedienen met je telefoon met de mini-pc als radio: blijft de verbinding staan als de tv uren aanstaat, en verbindt de telefoon vanzelf opnieuw na slaapstand.

## Afspraken
- De mockup (ontwerp D) wordt bij elke wijziging mee bijgewerkt.
- De wachttijd bij een nummerwissel blijft uit (`NP_LAG` 0): Qmusic en JOE wisselen de titel zo'n 24 s vóór het geluid.
- De hoezenroute "In de browser" blijft: dezelfde zoekfuncties zijn ook de reserve als Cloudflare niets vindt of niet bereikbaar is.
- Na een wijziging die de snelheid kan raken: `node tools/meet.js` (zie README).
- Iets nieuws komt in een release (v1.5, v1.6, …) met een kort verhaal, niet in de README. De README verandert alleen bij een belangrijk onderdeel, en vertelt wat je ermee kunt, zonder opsomming.
