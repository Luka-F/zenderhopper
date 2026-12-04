# Backlog Zenderhopper

## Tv-stand: gebouwd
Instelling onder Instellingen → Op de tv (standaard uit). Wie 2 uur luistert krijgt één keer de vraag: Ja, aanzetten / Nee (een week niet vragen) / Vraag het niet meer. Aan: afstandsbediening (← → zender, ↑ ↓ volume, OK spelen of pauze, Terug), bij openen meteen spelen en volledig scherm, rustige stand na 15 of 60 minuten (of uit), toetsentest, en Als app installeren via `manifest.webmanifest` (zonder service worker, zodat een tv nooit op een oude versie blijft hangen). Testen met `?tvsnel`: vraag en rustige stand na 20 s. Kost 8 KB extra bij het eerste bezoek.

## Later
- **Zenderlijst via een link:** je lijst op de laptop als link openen op de mini-pc (idee van Gemini), in plaats van een bestandje exporteren en importeren. Hoorde bij de tv-stand, nog niet gebouwd.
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
- Tv-stand op de mini-pc: welke knoppen de afstandsbediening stuurt (Instellingen → Op de tv → Toetsen testen), welke Windows-schaal, of de geïnstalleerde app na de eerste toets echt schermvullend is, en of hij als app meteen met geluid start (en via `chrome://apps` → Starten bij inloggen).

## Afspraken
- De mockup (ontwerp D) wordt bij elke wijziging mee bijgewerkt.
- De wachttijd bij een nummerwissel blijft uit (`NP_LAG` 0): Qmusic en JOE wisselen de titel zo'n 24 s vóór het geluid.
- De hoezenroute "In de browser" blijft: dezelfde zoekfuncties zijn ook de reserve als Cloudflare niets vindt of niet bereikbaar is.
- Na een wijziging die de snelheid kan raken: `node tools/meet.js` (zie README).
