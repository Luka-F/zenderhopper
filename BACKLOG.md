# Backlog Zenderhopper

## Eerstvolgende feature: tv-stand
Voor de mini-pc met de 4K-tv. Eerst uitzoeken en een voorstel in de mockup, dan bouwen.

- **Als app installeren (PWA):** een manifest, zodat Chrome de site als app installeert. Een geïnstalleerde app mag in Chrome meteen met geluid starten (geen klik nodig) en kan starten bij het inloggen (`chrome://apps` → rechtsklik → Starten bij inloggen). Samen: mini-pc aan → radio speelt. Geen service worker die bestanden bewaart: dan blijft een tv dagen op een oude versie hangen.
- **Starten zoals je hem achterliet:** keuze "Bij openen meteen spelen" en "Bij openen in volledig scherm".
- **Bediening met afstandsbediening of toetsenbord:** ← → vorige/volgende zender, ↑ ↓ volume (bestaat al), Enter/OK spelen/pauze, Terug = Esc. Mediaknoppen (spelen, volgende) werken al via de mediasessie. Duidelijk zichtbare focus op 3 meter afstand.
- **Rustige stand:** na een tijd zonder bediening het scherm rustiger en donkerder, langzaam verschuivend zodat er niet urenlang hetzelfde beeld staat; meteen terug bij een toets.
- **Zenderlijst via een link:** je lijst op de laptop als link openen op de mini-pc (idee van Gemini), in plaats van een bestandje exporteren en importeren.
- Uitzoeken op de mini-pc zelf: welke afstandsbediening of toetsen, welke Windows-schaal, opent de app echt schermvullend.

## Later
- **Net gedraaid-lijst:** de laatste nummers per zender, met een link naar Spotify of Apple Music.
- **Slaaptimer:** na een gekozen tijd zachtjes uit.
- **Kapotte streams vanzelf melden:** als een stream niet werkt, anoniem een tel per zender naar de bestaande teller in de Worker, zodat zichtbaar wordt welke zender aandacht nodig heeft. (Gemini stelde een knop naar GitHub Issues voor, maar daarvoor heeft de luisteraar een GitHub-account nodig.)
- **Delen en vindbaarheid:** een beschrijving en een deelplaatje (Open Graph), zodat een gedeelde link er netjes uitziet in WhatsApp en dergelijke. Klein werk.

## Lage prioriteit
- **Cloudflare:** de Worker alleen opnieuw bouwen bij wijzigingen in `worker/` (Build watch paths `worker/*` in het Cloudflare-dashboard). Nu bouwt elke push hem opnieuw; dat kan geen kwaad.
- **Automatisch zuiniger:** bij een drukke processor zelf naar Licht (Compute Pressure, Chrome 125+). Onderzocht en getest.
- **Kant-en-klare lijsten** (idee van Gemini), zoals Nieuws en praatradio of Rock. Er is al een standaardlijst en Zenders kiezen.

## Te beslissen
- **Eigen domeinnaam** (idee van Gemini, bv. zenderhopper.nl): kost een paar euro per jaar. Let op: lijst en instellingen staan per adres in de browser, dus na een verhuizing is iedereen zijn Mijn lijst kwijt, tenzij we een overstap bouwen. Ook de Worker (welke adressen mogen) en de teller moeten mee.
- **Delen op Tweakers, Reddit en dergelijke** (idee van Gemini).

## Nog te controleren op echte apparaten
- iTunes-hoezen op een echte iPhone.
- Het streepje bij de balkjes weg op de mini-pc met de 4K-tv (live sinds caee794).

## Afspraken
- De mockup (ontwerp D) wordt bij elke wijziging mee bijgewerkt.
- De wachttijd bij een nummerwissel blijft uit (`NP_LAG` 0): Qmusic en JOE wisselen de titel zo'n 24 s vóór het geluid.
- De hoezenroute "In de browser" blijft: dezelfde zoekfuncties zijn ook de reserve als Cloudflare niets vindt of niet bereikbaar is.
- Na een wijziging die de snelheid kan raken: `node tools/meet.js` (zie README).
