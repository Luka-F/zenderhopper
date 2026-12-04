# Zenderhopper

Online radio met een grote frequentieschaal. Luister gewoon naar één zender, of laat hem om de paar minuten willekeurig wisselen tussen de zenders die jij kiest.

**Openen:** https://luka-f.github.io/zenderhopper/

- **Nederland of Internationaal:** met de schakelaar bovenin wissel je de hele radio tussen Nederlandse zenders (met echte FM-frequenties) en een set bekende buitenlandse zenders zoals Studio Brussel, BBC Radio 6 Music, FIP en KEXP. Elke kant heeft een eigen Mijn lijst.
- **Radio of Shuffle:** in Radio kies je zelf een zender en blijft die spelen. In Shuffle wisselt hij tussen de zenders in Mijn lijst die in rotatie staan; je stelt zelf in na hoeveel minuten.
- **Nederland.FM of Alle zenders:** alle zenders van nederland.fm, of daarbovenop ook die van radio.nl, zoals de regionale omroepen.
- **Echte FM-frequenties:** de schaal toont wat je op jouw plek via FM ontvangt. Bij je eerste bezoek vraagt de site waar je luistert: gebruik je locatie of typ een woonplaats of postcode. Kies je niets, dan is Amsterdam de standaard en staat er een vraagteken achter MHz. Onder de zendernaam zie je via welke zendmast je luistert. Schuif voorbij 108 MHz en je komt bij de zenders die hier geen FM hebben en via internet spelen; helemaal links ga je terug naar FM.
- **Zenders kiezen:** tegels om zenders in Mijn lijst te zetten, plus zoeken in de open database van [radio-browser.info](https://www.radio-browser.info/) en een eigen stream-adres toevoegen.
- **Geluidskwaliteit:** per zender zijn alle streamvarianten getest (MP3 en AAC, hoog en laag). Met *Hoge kwaliteit* speelt de best klinkende, met *Data sparen* de lichtste. Werkt een stream niet, dan valt hij vanzelf terug op de volgende. Naast "LIVE" zie je welke stream speelt, bijvoorbeeld AAC 96.
- **Instellingen:** één knop op de radio met je locatie, de geluidskwaliteit en Nederland.FM / Alle zenders.
- **Volume:** tik op het luidsprekerknopje naast de afspeelknop en het schuift uit tot een volumebalk. Na een paar seconden, of als je ernaast tikt, gaat hij weer dicht. Op een iPhone regelt een website het volume niet; daar zet het knopje het geluid uit en aan en gebruik je de volumeknoppen van je telefoon.
- **Volledig scherm** met een draaiknop, en een zwevende mini-speler. In volledig scherm blijft het scherm aan, zodat je tv, monitor of tablet niet op zwart gaat.
- **Tv-stand:** voor een tv of een computer die aan blijft (Instellingen → Op de tv). Bedienen met de afstandsbediening (← → zender, ↑ ↓ volume, OK spelen of pauze, Terug naar het gewone scherm), bij het openen meteen spelen in volledig scherm, en na een tijd zonder bediening een rustig scherm met klok en titel dat elke minuut iets verschuift. Met *Als app installeren* zet Chrome hem als eigen app neer. Wie twee uur luistert krijgt één keer de vraag of de tv-stand aan moet.
- **Over deze site:** het vraagteken rechtsonder legt uit waar Zenderhopper voor is en hoe het technisch werkt.
- Je lijst en instellingen blijven in je eigen browser bewaard; met *Lijst exporteren* maak je een reservekopie.

Sneltoetsen: `spatie` afspelen/pauze, `N` volgende zender, `F` volledig scherm, `Esc` terug, `↑` `↓` volume.

Bronnen: zenderlijsten van nederland.fm en radio.nl, FM-zendmasten uit het Antenneregister van de RDI, plaatsen en postcodes via PDOK.

De site bestaat uit `index.html` en `zenders-data.js`, zonder server of account. Download je ze allebei naar dezelfde map en open je `index.html` lokaal, dan werken ook zenders die alleen een onbeveiligde http-stream hebben.

**Meettest (voor wie eraan werkt):** `node tools/meet.js` opent een aparte test-Chrome met de site uit deze map en meet per Beweging-stand hoeveel beelden per seconde Chrome tekent (Vol ~60, Licht hooguit 30, Uit bijna 0) en hoeveel processortijd dat kost, plus het eerste bezoek in KB en fouten in de console. Hij vergelijkt met `tools/meet-basis.json`; `--bewaar` maakt een nieuwe basis. Nodig: Node 22+ en Chrome. Laat het scherm aan en sluit andere tabbladen met geluid of animaties tijdens het meten.

**Tv-stand testen:** met `?tvsnel` achter het adres komen de vraag na 2 uur luisteren en de rustige stand al na 20 seconden.
