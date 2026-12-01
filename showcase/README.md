# Frugio Showcase

Interaktive Präsentation des Prototyps: eine Küche bei Nacht in Echtzeit-3D (three.js), dazu Kapitel zu Foto, Sprache, Prüfübersicht, heiklen Lebensmitteln, Zeitmaschine, Rezepten, Architektur und Stand.

- Online: https://samuelmatarese.github.io/Frugio/ (die App im Browser: https://samuelmatarese.github.io/Frugio/app/), veröffentlicht über GitHub Pages.
- Bedienung: `→` / Leertaste / Mausrad / Wischen, `N` zeigt Notizen für die Vortragenden, `F` Vollbild.
- Leistung: `P` zeigt FPS, Draw Calls und die GPU-Zeit pro Render-Schritt. Die Qualitätsstufe (hoch, mittel, niedrig) wählt die Seite beim Laden selbst, indem sie ein paar Frames misst; im Profiler mit `1`/`2`/`3` umschalten (`0` = wieder automatisch), oder fest über `?q=high|medium|low` in der URL.
- Vorberechnetes Licht: Boden und Wand bekommen ihr Licht beim Laden einmal in Texturen gerechnet (Lampe und Mond mit bis zu 128 verschobenen Schattenproben, weiche Halbschatten wie bei echten Flächenlichtern; Kühlschranklicht und Türschatten als zweiter Zustand, beim Öffnen überblendet). Im Betrieb rechnen diese Flächen keine Lichtschleife und keine Schattenkarten mehr. Die Anzahl Proben richtet sich nach einem Zeitbudget von rund 1,6 Sekunden.
- Lokal ansehen: `bash scripts/build-pages.sh` und dann `npx serve dist-pages` (die Seite lädt three.js r147 samt Postprocessing von jsDelivr und Figtree von Google Fonts).
- `world.js` baut die 3D-Küche: alle Modelle und PBR-Texturen (Farbe, Normalen, Rauheit) entstehen prozedural beim Laden; danach HDR-Rendering mit Bloom, Tiefenunschärfe und ACES-Farbabstimmung. Bei schwacher GPU senkt die Seite die Auflösung automatisch.
- `index.html` enthält nur den Seiteninhalt ohne `<!doctype>`-Gerüst, weil sie auch als claude.ai-Artifact veröffentlicht wird.
- Der Kassenbon ist frei erfunden; Abläufe mit KI sind mit der Mock-KI nachgestellt.
