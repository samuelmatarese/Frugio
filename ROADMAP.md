# Frugio – Roadmap Prototyp

Acht Phasen (0 bis 7) bis zu einem Prototyp, der sich mit Testpersonen auf zwei Handys durchspielen lässt. Jede Phase endet mit einem Ablauf, den man auf dem Handy vorführen kann. Zuerst funktioniert der Kern ohne KI («erfassen → prüfen → im Inventar sehen»), danach kommen Foto, Ablaufdaten, Erinnerung, Sprache und Rezepte dazu.

Regeln und Technik stehen in `CLAUDE.md`. Die KI läuft über den Hochschulzugang zur CSCS Inference API (Swiss AI, Apertus 1.5), alles andere ist gratis.

**Mock zuerst (Entscheid 2026-11-26):** Die Phasen 1–6 laufen mit einem Mock-Backend (Daten nur auf dem Handy) und einer Mock-KI. Supabase und die echte KI bindet eine andere Person in Phase S an (`docs/supabase-handover.md`). Aufgaben mit «(Mock)» sind im Code fertig, aber noch nicht mit Supabase oder der echten KI geprüft. Die Abnahmen auf dem Handy sind überall noch offen.

| Phase | Inhalt | Anforderungen |
|---|---|---|
| 0 | Projekt aufsetzen, Swiss AI anbinden | 18 |
| 1 | Login, Inventar, manuelles Erfassen | 3, 10, 11, 13, 14, 15 |
| 2 | Einkauf per Foto | 1, 4, 8, 16, 17 |
| 3 | Ablaufdaten schätzen und von der Packung eingeben | 5, 11, ~~12~~, 17 |
| 4 | Tägliche Erinnerung | 6, 11 |
| 5 | Spracheingabe | 2, 9, 17 |
| 6 | Rezeptvorschläge | 7 |
| S | Supabase und echte KI anbinden | 4, 5, 8, 15, 16 |
| 7 | Testlauf vorbereiten | alle |

---

## Phase 0 – Projekt aufsetzen, Swiss AI anbinden (Nr. 18)

**Ziel:** Eine leere App läuft als Development Build auf einem iPhone und einem Android-Handy, und die Edge Function bekommt eine Antwort von Apertus.

- [x] Expo-Projekt mit TypeScript (strict) und Expo Router; Skripte `lint`, `typecheck`, `test`
- [ ] Development Build lokal bauen (`npx expo run:ios`, `npx expo run:android`) und auf beiden Handys installieren
- [ ] Supabase-Projekt im Free Plan → verschoben in Phase S. `.env.example` ist vorbereitet (`EXPO_PUBLIC_BACKEND`, `EXPO_PUBLIC_AI`, Supabase-URL und -Schlüssel; kein KI-Schlüssel in der App)
- [ ] `GET https://api.inference.cscs.ch/v1/models` mit dem Hochschulschlüssel aufrufen; verfügbare Apertus-Modelle und ob sie Bild und Audio annehmen unter «Entscheide» eintragen
- [ ] Beim Schlüssel-Verantwortlichen der Hochschule erfragen, ob ein Token-Kontingent gilt; Kontingent unter «Entscheide» notieren
- [x] Edge Function `ai` mit Aktion `status`: ruft das Modell mit einer kurzen Frage auf; Schlüssel als Secret (`SWISSAI_API_KEY`, `SWISSAI_BASE_URL`, `SWISSAI_MODEL`). Deployen und Testen → Phase S
- [x] Fachtypen gemäss Glossar, `isCritical()` und `src/strings/de.ts` in `src/domain/` bzw. `src/strings/`, mit Unit-Tests

**Abnahme**
- Die App zeigt auf beiden Handys «KI verbunden» und den Modellnamen
- `git grep` findet den API-Schlüssel nirgends im Repository
- `isCritical()` ist wahr für Fleisch, Fisch, Milchprodukte, Fertiggerichte, sonst falsch

## Phase 1 – Login, Inventar, manuelles Erfassen (Nr. 3, 10, 11, 13, 14, 15)

**Ziel:** Der Kernablauf funktioniert ohne KI.

- [x] Login und Registrierung mit E-Mail und Passwort (Nr. 15); Ausloggen im Menü (Mock; Supabase Auth in Phase S)
- [x] Tabellen `users`, `purchases`, `products` gemäss Fachmodell (Spalten in snake_case, z. B. `storage_location`), mit Row Level Security (jeder sieht nur seine Daten) – Entwurf in `supabase/migrations/`, ausführen in Phase S; der Mock trennt die Daten pro Konto gleich
- [x] Screen «Manuell erfassen»: Name, Kategorie, Lagerort, Menge, Datum, Datumsart (Nr. 3); leeres Datum = Schätzung aus der Tabelle
- [x] Prüfübersicht (`capture/review.tsx`), die alle Erfassungsarten gemeinsam nutzen: korrigieren, ergänzen, löschen; «X Artikel hinzufügen» speichert (Nr. 10). Seit 2026-12-07 vereinfacht (siehe «Entscheide»)
- [x] Heikle Produkte stehen in der Prüfübersicht zuoberst, mit Warnsymbol und «Bitte das Datum auf der Packung prüfen» (Nr. 11)
- [x] Inventar mit Umschalter Kühlschrank / Tiefkühler / Vorrat, nach Datum sortiert (Nr. 14); Fächer pro Kategorie wie in Figma
- [x] Austragen: «Gegessen» oder «Weggeworfen» (Nr. 13); ab 2026-12-08 auch «Verschenkt» und optional «Warum?»
- [x] Home: Liste «Bald verbrauchen» (nächste 3 Tage)

**Abnahme (auf dem Handy)**
- Registrieren, Produkt manuell erfassen, prüfen, speichern, im richtigen Lagerort finden, als gegessen austragen
- Ein zweites Konto sieht die Produkte des ersten nicht

## Phase 2 – Einkauf per Foto (Nr. 1, 4, 8, 16, 17)

**Ziel:** Ein Foto des Kassenbons oder des Einkaufs füllt in unter 30 Sekunden die Prüfübersicht.

- [x] Kamera (`expo-camera`) und Galerie (`expo-image-picker`), nur PNG und JPEG (Nr. 1)
- [x] Bild vor dem Senden verkleinern (lange Seite max. 1600 px, JPEG-Qualität 0.7), damit es schnell bleibt
- [x] Aktion `recognizeProducts` in der Edge Function: Bild an Apertus, Antwort als JSON nach festem Schema (Bildtyp, Händler, Produkte mit ausgeschriebenem Namen, Kategorie, Lagerort, Menge). Prompt erklärt typische Kassenbon-Abkürzungen und filtert Nicht-Lebensmittel (Tragtasche, Putzmittel, Depot, Rabatte). Antwort mit zod prüfen – geschrieben, **nicht getestet** (Phase S); Mock liefert den Bon aus Figma
- [x] Ungültige Antwort oder KI nicht erreichbar: Meldung mit «Nochmals versuchen» oder «Manuell erfassen» (im Menü «KI offline simulieren»)
- [x] Ergebnis als `Purchase` mit `status: 'inReview'` in die Prüfübersicht aus Phase 1
- [x] Löschen (Nr. 17): lokales Foto in einem `finally`-Block; die Edge Function speichert und loggt das Bild nicht
- [ ] `testdata/receipts/`: je mind. 5 eigene Bon-Fotos von Coop, Migros und Denner mit von Hand erstellter Soll-Liste
- [ ] `npm run test:receipts`: Anteil korrekt erkannter Lebensmittel-Zeilen pro Händler, für das 8B- und das 70B-Modell
- [x] Dauer vom Auslösen bis zur Prüfübersicht in der App anzeigen (nur im Entwicklungsmodus)

**Abnahme**
- Je ein echter Kassenbon von Coop, Migros und Denner sowie ein Foto von Produkten auf dem Tisch landen in der Prüfübersicht
- `test:receipts` zeigt die Erkennungsrate pro Händler und Modell; Ziel mind. 80 % (ANNAHME: Wert aus der Vision, Nr. 8 nennt keinen). Liegt sie darunter: Ergebnis festhalten, nicht blockieren
- Dauer unter 30 Sekunden bei einem Bon mit bis zu 15 Artikeln (Nr. 16); Modell wählen, das Qualität und Zeit am besten erfüllt, und unter «Entscheide» begründen
- Nach der Erfassung ist kein Foto mehr im App-Speicher

## Phase 3 – Ablaufdaten schätzen und von der Packung eingeben (Nr. 5, 11, 17)

**Ziel:** Jedes Produkt hat ein Datum; heikle Produkte werden geprüft.

- [x] Aktion `estimateExpiry`: Produkt, Kategorie, Lagerort, Kaufdatum → Datum und Datumsart; in der App mit `source: 'estimate'` und Hinweis «Schätzung» (Nr. 5). Für mehrere Produkte eines Einkaufs in einem Aufruf (Mock; Edge Function nicht getestet)
- [x] Ausweg ohne KI: Tabelle mit typischer Haltbarkeit pro Kategorie und Lagerort in `src/domain/shelfLife.ts`, Werte im Code mit `// ASSUMPTION:` markieren
- [x] Bei heiklen Produkten Button «Datum eingeben» (Nr. 11)
- [x] ~~Etikett-Scanner mit Aktion `readLabel`~~ – entfernt am 2026-12-07 (siehe «Entscheide»), ersetzt durch:
- [x] Datumseingabe (`src/components/DateInputSheet.tsx`): Datum tippen (TT.MM.JJJJ) oder per Mikrofon sagen; `parseEnteredDate` in `src/domain/dateInput.ts` versteht z. B. «16.10.», «16. Oktober», «morn», «bis Friitig», «in drü Täg» (Unit-Tests)
- [x] Plausibilität prüfen: höchstens 3 Jahre in der Zukunft; ein vergangenes Datum ist erlaubt, mit Hinweis
- [x] Eingegebenes Datum ersetzt die Schätzung, `source: 'manual'`

**Abnahme**
- «zu verbrauchen bis 16.10.2026» getippt oder gesagt ersetzt die Schätzung, der Hinweis «Schätzung» verschwindet
- Ein von Hand geändertes Datum wird nie von einer Schätzung überschrieben (Unit-Test)

## Phase 4 – Tägliche Erinnerung (Nr. 6, 11)

**Ziel:** Einmal pro Tag kommt eine Benachrichtigung mit allem, was bald abläuft.

- [x] Berechtigung für Benachrichtigungen mit kurzer Begründung (Karte auf Home und im Menü)
- [x] Einstellung «Erinnerungszeit» (Standard 18:00) im Menü
- [x] Lokal geplante Benachrichtigung, bei jedem App-Start und nach jeder Änderung am Inventar neu berechnet: Produkte der nächsten 2 Tage; heikle Produkte ab 1 Tag vorher mit «Datum prüfen» (für 7 Tage im Voraus geplant)
- [x] Keine Benachrichtigung an Tagen ohne fällige Produkte
- [x] Tippen öffnet den Home-Screen
- [x] Bekannte Grenze dokumentieren: Wird die App tagelang nicht geöffnet, kann die Liste veraltet sein. Für den Prototyp genügt das (Kommentar in `src/services/notifications.ts`)

**Abnahme**
- Mit einem Produkt, das morgen abläuft, und Erinnerungszeit «in 2 Minuten» kommt die Benachrichtigung
- Unit-Tests für die Auswahl der fälligen Produkte

## Phase 5 – Spracheingabe (Nr. 2, 9, 17)

**Ziel:** «Ich ha Milch, zwöi Öpfel und Hackfleisch kauft» füllt die Prüfübersicht.

- [x] Screen «Sprechen»: Mikrofon-Button, Transkript sichtbar, Texteingabe als Ausweg
- [x] Variante A: Aufnahme mit `expo-audio`, Audio an Aktion `transcribe` (Apertus mit Audio-Eingabe) – Mock; Audio-Format der API offen
- [x] Variante B: `expo-speech-recognition` mit Sprache `de-CH`; vorher mit `getSupportedLocales()` prüfen, sonst `de-DE` mit Hinweis. Umschalten A/B im Menü. Auf beiden Handys noch prüfen
- [ ] Testset: 10 Sätze, je auf Hochdeutsch und Schweizerdeutsch eingesprochen, mit Soll-Liste. Beide Varianten messen, die bessere als Standard setzen, Ergebnis unter «Entscheide»
- [x] Transkript an `recognizeProducts` (Text); ein gesagtes Datum wird mit `source: 'manual'` übernommen (Mock versteht eine kleine Wortliste auf Hoch- und Schweizerdeutsch)
- [x] Ergebnis in derselben Prüfübersicht
- [x] Audiodatei nach der Auswertung löschen, auch bei Fehlern (Nr. 17)

**Abnahme**
- Erkennungsrate für Hochdeutsch und Schweizerdeutsch getrennt gemessen und dokumentiert (Ziel mind. 80 %, ANNAHME)
- Ein auf Schweizerdeutsch gesprochener Einkauf landet in der Prüfübersicht

## Phase 6 – Rezeptvorschläge (Nr. 7)

**Ziel:** Die App schlägt Gerichte vor, die bald Ablaufendes aufbrauchen.

- [x] Aktion `suggestRecipes`: Produkte der nächsten 3 Tage plus übriges Inventar → 3 Rezepte (Titel, Dauer, Zubereitung, verwendete Produkte, fehlende Zutaten) (Mock; Edge Function nicht getestet)
- [x] Rezepte-Screen mit Karten und dem Hinweis, welche bald ablaufenden Produkte verwendet werden
- [x] Rezept-Detail: Zutaten «in deiner Küche» und «du brauchst», Schritte
- [x] Leerer Zustand und Zustand «KI nicht erreichbar»

**Abnahme**
- Jedes Rezept verwendet mind. ein Produkt, das in den nächsten 3 Tagen abläuft

## Phase S – Supabase und echte KI anbinden (Nr. 4, 5, 8, 15, 16)

**Ziel:** Die App läuft mit Supabase und Apertus statt mit den Mocks, ohne dass Screens geändert werden. Anleitung: `docs/supabase-handover.md`.

- [ ] Supabase-Projekt im Free Plan anlegen, Migration ausführen, Secrets setzen, Edge Function `ai` deployen
- [ ] Mit `EXPO_PUBLIC_AI=http` alle KI-Aktionen gegen Apertus testen (Prompts in `supabase/functions/ai/index.ts` sind Entwürfe)
- [ ] `supabase-js` hinzufügen (unter «Entscheide» festhalten) und `src/data/supabase/` gemäss `src/data/types.ts` umsetzen; Login-JWT an den KI-Client geben
- [ ] Dabei `discardReason` ↔ Spalte `discard_reason` und den Status `'givenAway'` abbilden (Migration `20261208000000_removal_outcome.sql`); der Grund darf nur bei `'discarded'` gesetzt sein, sonst lehnt die Datenbank ab
- [ ] Aus Phase 2: `testdata/receipts/` mit je mind. 5 eigenen Bon-Fotos von Coop, Migros und Denner und Soll-Liste; `npm run test:receipts` für das 8B- und 70B-Modell
- [ ] Aus Phase 5: Testset mit 10 Sätzen auf Hoch- und Schweizerdeutsch, Variante A und B messen

**Abnahme**
- Abnahmen der Phasen 1–6 auf beiden Handys mit Supabase und echter KI
- Ein zweites Konto sieht die Produkte des ersten nicht (Row Level Security)

## Phase 7 – Testlauf vorbereiten (alle)

**Ziel:** Das Team kann den Prototyp mit Testpersonen durchspielen.

- [ ] Demo-Konto mit Beispieldaten (Skript `npm run seed`), damit jeder Test gleich startet
- [ ] `docs/test-script.md` (Inhalt deutsch): 4 Aufgaben für Testpersonen (Kassenbon erfassen, Datum eingeben, Produkt austragen, per Sprache erfassen) mit Beobachtungsbogen
- [ ] `docs/acceptance.md` (Inhalt deutsch): für jede Anforderung Nr. 1–18 Status (erfüllt, teilweise, offen) und Beleg (Test, Messwert, Vorführung)
- [ ] Kurze Datenschutz-Info in der App: was gespeichert wird, dass Fotos und Audio zur Auswertung an Swiss AI in der Schweiz gehen und danach gelöscht werden
- [ ] Prüfen, dass beide Handys mit dem aktuellen Build laufen (Nr. 18)

**Abnahme**
- Ein Teammitglied, das nicht entwickelt hat, schafft alle 4 Aufgaben des Testskripts ohne Hilfe
- `docs/acceptance.md` ist vollständig

---

## Entscheide

| Datum | Entscheid | Begründung |
|---|---|---|
| | KI über die CSCS Inference API (Apertus 1.5), Hochschulzugang | Keine Zusatzkosten; Verarbeitung in der Schweiz, CSCS zeichnet Eingaben und Antworten laut Dokumentation nicht auf; Modelle nehmen Text, Bild und Audio an |
| | Keine Claude-, OpenAI- oder Gemini-API | Kostenpflichtig, bzw. Gemini-Gratisstufe laut Nutzungsbedingungen nicht für Apps mit Nutzenden in der Schweiz erlaubt |
| | API-Schlüssel nur in der Supabase Edge Function | Ein Schlüssel in der App kann ausgelesen werden |
| | Code auf Englisch, Oberfläche und Projektdokumente auf Deutsch | Vorgabe des Teams; Übersetzung der Fachbegriffe im Glossar in `CLAUDE.md` |
| 2026-11-24 | Expo SDK 58 mit Expo Router, `expo-dev-client` (Development Build) | Gratis, Open Source (MIT); keine Nutzungsbedingungen, die Testpersonen in der Schweiz ausschliessen; läuft lokal ohne Konto |
| 2026-11-24 | Jest mit `jest-expo`, ESLint mit `eslint-config-expo` (nur Entwicklung) | Gratis, Open Source (MIT); nur auf dem Entwicklungsrechner, kommt nicht in die App |
| 2026-11-24 | Supabase CLI als Dev-Abhängigkeit (`npx supabase`) | Gratis, Open Source (MIT); nur zum lokalen Testen und Deployen der Edge Function |
| 2026-11-24 | Edge Function ruft die KI ohne `supabase-js` mit `fetch` auf; die App ruft die Function vorerst ebenfalls mit `fetch` auf | Keine zusätzliche Bibliothek nötig für Phase 0; `supabase-js` kommt mit dem Login in Phase 1 |
| 2026-11-26 | Figma-Datei «UCD-Prototype» ist die Vorlage für die Oberfläche; Farben, Abstände, Radien und Schriftgrössen als Konstanten in `src/theme/` | Gleiche Namen wie die Figma-Variablen, damit Design und Code vergleichbar bleiben. Keine neue Bibliothek |
| 2026-11-26 | Ein Nutzer pro Konto, kein geteilter Haushalt | Entscheid des Teams; entspricht Fachmodell und Abnahme Phase 1 («jeder sieht nur seine Daten»). Haushalt-Elemente aus Figma werden nicht gebaut |
| 2026-11-26 | Schrift Figtree über `@expo-google-fonts/figtree` und `expo-font` | Gratis: Paket MIT, Schrift SIL Open Font License 1.1 (Nutzung in Apps erlaubt, auch mit Testpersonen in der Schweiz); Schrift liegt in der App, kein Netzwerkzugriff zur Laufzeit. `expo-font` ist ein natives Modul: Development Build danach neu bauen |
| 2026-11-26 | Supabase zuletzt anbinden: Login, Daten und KI zuerst als Mock hinter Schnittstellen in `src/data/` und `src/services/` | Entscheid des Teams; eine andere Person bindet Supabase am Ende an, ohne Screens zu ändern |
| 2026-11-26 | Kategorien wie die Fächer in Figma: «Fleisch & Geflügel», «Fisch & Meeresfrüchte», «Milchprodukte & Eier», «Reste & Fertiggerichte», «Gemüse», «Früchte», «Saucen» (`sauces`), «Getränke» (`drinks`), «Sonstiges» | Entscheid des Teams (ersetzt den ersten Entscheid mit 7 Kategorien), damit der Kühlschrank wie in Figma aussieht. Saucen und Getränke sind nicht heikel; Regel für heikle Lebensmittel (Nr. 11) bleibt unverändert |
| 2026-11-26 | Mock-Daten auf dem Handy mit `@react-native-async-storage/async-storage` | Gratis, MIT; speichert nur lokal, keine Weitergabe an Dritte. Wird auch für die Supabase-Session gebraucht |
| 2026-11-26 | `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-file-system` für Foto, Galerie, Verkleinern und Löschen | Gratis, MIT (Expo); laufen nur auf dem Handy, keine Dienste Dritter |
| 2026-11-26 | `expo-notifications` für die lokale Erinnerung | Gratis, MIT; nur lokal geplante Benachrichtigungen, kein Push-Dienst nötig |
| 2026-11-26 | `expo-audio` (Variante A) und `expo-speech-recognition` (Variante B, Community-Modul) | Gratis, MIT. Variante B nutzt die Spracherkennung von iOS bzw. Android (Apple bzw. Google verarbeiten die Sprache gemäss Handy-Einstellungen); für Tests mit Personen in der Schweiz im Testskript erwähnen |
| 2026-11-26 | Icons aus dem Figma Design System (46 Linien-Icons in `assets/icons/`, Komponente `Icon`) statt `@expo/vector-icons` | Gleiche Icons wie in Figma; `@expo/vector-icons` wurde wieder entfernt |
| 2026-11-26 | `zod` in der Edge Function (über `npm:zod@4`) | Gratis, MIT; läuft nur in der Edge Function, kommt nicht in die App |
| 2026-11-26 | `expo-image` für die SVG-Grafiken des Kühlschranks aus Figma (`assets/fridge/`) | Gratis, MIT (Expo); zeigt SVG-Dateien an und kann sie einfärben, keine Dienste Dritter. Natives Modul: Development Build neu bauen |
| 2026-11-26 | Prüfübersicht in drei Abschnitten nach Datumsart: «Datum eingeben» (bis 2026-12-07 «Datum scannen») = heikel mit geschätztem «zu verbrauchen bis»; «Datum geschätzt» = übrige heikle Schätzungen; «Erkannt» = Rest | Entscheid des Teams. Nach «zu verbrauchen bis» kann ein Lebensmittel unsicher sein, darum ist dort eine Schätzung zu riskant; heikle Produkte stehen weiterhin zuoberst (Nr. 11) |
| 2026-11-26 | Login wie Figma «01»: «Mit Apple anmelden» und «Mit Google anmelden» sind sichtbar, melden aber mit dem Demo-Konto an (kein echtes Apple- oder Google-Login). «Passwort vergessen?» zeigt nur einen Hinweis | Entscheid des Teams; Nr. 15 verlangt nur E-Mail und Passwort, keine zusätzlichen Dienste oder Kosten |
| 2026-11-26 | Auch manuell erfasste Artikel gehen zuerst in die Prüfübersicht; erst dort wird gespeichert | Entscheid des Teams; alle Erfassungsarten enden gleich (Nr. 10) |
| 2026-11-26 | Texte von Frugio im Chat (Begrüssung, Antworten) sind selbst formuliert, nicht aus Figma | Vom Team bestätigt |
| 2026-11-26 | Beispielfotos für Demos ohne Kamera (`assets/demo/`: fiktiver Kassenzettel, selbst erstellt; das Etikett-Foto ist seit 2026-12-07 entfernt), geladen mit `expo-asset` | `expo-asset` gratis, MIT (Expo), war schon indirekt dabei. Die Kamera bleibt der normale Weg; «Beispielfoto verwenden» ist eine zusätzliche Möglichkeit. Keine echten Kassenbons im Repository |
| 2026-11-26 | `react-native-web` und `@expo/metro-runtime` (nur Entwicklung, `npm run web`) | Gratis, MIT; nur um die Screens mit den Mocks im Browser anzuschauen. Kamera, Sprache und Erinnerungen gehen im Browser nicht; Abnahmen bleiben auf dem Handy |
| 2026-11-27 | «Tiefkühler» und «Vorrat» sind im Kühlschrank-Tab sichtbar, aber nicht anwählbar; nur «Kühlschrank» lässt sich öffnen | Entscheid des Teams; Figma gestaltet nur den Kühlschrank. Artikel im Tiefkühler und Vorrat bleiben über die Suche und auf Home erreichbar, der Lagerort wird weiterhin erfasst (Nr. 14) |
| 2026-11-27 | Rezeptbilder: die zwei Fotos aus Figma «12/13» (Poulet-Spinat-Pfanne, Linsensuppe) in `assets/recipes/`. Suppen und Eintöpfe zeigen die Suppe, Poulet-, Pfannen- und Fleischgerichte die Pfanne, alle anderen Rezepte die Topf-Illustration (`recipePhoto` in `src/domain/recipes.ts`) | Keine neue Bibliothek, kein Bilddienst; die KI liefert keine Bilder. Ein unpassendes Foto würde Testpersonen in die Irre führen, darum nur bei passenden Gerichten. Fotos von Unsplash (Angabe des Teams): Unsplash-Lizenz erlaubt die kostenlose Nutzung, auch in Apps und weltweit, ohne Quellenangabe; nicht erlaubt ist nur, die Bilder als Sammlung weiterzuverkaufen oder einen Konkurrenzdienst damit aufzubauen |
| 2026-11-30 | Schnellerer Android-Build: lokaler Build-Cache von Expo (`expo/local-build-cache-provider`, Teil von `expo`) und eigenes Plugin `plugins/withFastAndroidBuild.js` für `gradle.properties`. Anleitung für Windows in `docs/android-windows.md` | Keine neue Bibliothek, gratis (MIT, Expo), läuft nur lokal, kein Konto und kein Clouddienst; kommt nicht in die App |
| 2026-11-30 | «X Artikel hinzufügen» in der Prüfübersicht ist erst aktiv, wenn kein heikles Produkt mehr ein geschätztes Datum hat (Abschnitte «Datum eingeben» und «Datum geschätzt» leer). Ein getipptes oder gesagtes Datum zählt als geprüft. Ein Hinweis über dem Button nennt die offenen Produkte | Entscheid des Teams (verschärft Nr. 11). Von Hand eintragen bleibt möglich, damit der Einkauf auch ohne lesbares Etikett oder ohne KI gespeichert werden kann |
| 2026-12-01 | GitHub Actions und GitHub Pages veröffentlichen die Präsentation (`showcase/`, Wurzel der Seite) und die Web-Version der App (`/app/`, Mock-Backend und Mock-KI). Workflow `.github/workflows/pages.yml`, Build `scripts/build-pages.sh`, Unterpfad über `app.config.js` (`EXPO_BASE_URL`) | Auf Wunsch des Teams (Ausnahme zu «Kein CI» in `CLAUDE.md`: der Workflow baut und veröffentlicht nur, er prüft nichts). Keine neue Bibliothek. Kosten: für öffentliche Repositories gratis; das Repository ist privat, dafür braucht GitHub Pages GitHub Pro oder Team (für Studierende über das GitHub Student Developer Pack gratis). Die Seite ist öffentlich erreichbar, auch wenn das Repository privat ist. Die Web-App nutzt keine Schlüssel; Daten bleiben im Browser (localStorage) |
| 2026-12-01 | Die Präsentation zeigt im Kapitel «Prototyp» die Web-App live auf dem 3D-Handy (iframe, `CSS3DRenderer` aus three.js) und am Ende einen QR-Code aus Kaffeebohnen zur Web-App. Eingebettet mit `?embed=1` meldet sich die App selbst mit dem Demo-Konto an und lässt sich vom Kapitel auf einen Screen schicken (`src/components/EmbedBridge.tsx`) | Testpersonen und Publikum sollen den Prototyp ausprobieren können. Keine neue Bibliothek (QR-Encoder selbst geschrieben). Die Auto-Anmeldung gilt nur eingebettet, nur im Web und nur mit dem Mock-Backend; Nachrichten werden nur vom selben Ursprung angenommen |
| 2026-12-02 | Die Arbeitsplatte der Präsentation nutzt eine gescannte Marmortextur von ambientCG («Marble001», Farbe, Rauheit, Normalen; für das Web verkleinert in `showcase/img/marble001_*.jpg`) statt einer prozedural erzeugten | Realistischere Oberfläche auf Wunsch des Teams. Kosten: keine. Lizenz CC0 (gemeinfrei): Nutzung, Veränderung und Veröffentlichung ohne Bedingungen erlaubt, auch mit Testpersonen in der Schweiz. Keine Bibliothek, keine Laufzeitverbindung: die Bilder liegen im Repository |
| 2026-12-05 | Abhängigkeiten aktualisiert: Expo SDK 58.0.26 → 58.1.1 und die passenden Expo-Pakete laut `expo/bundledNativeModules.json`, dazu `expo-speech-recognition`, `@types/react` und die Supabase-CLI innerhalb ihrer Versionsbereiche. GitHub-Pages-Workflow auf die Node-24-Versionen der Actions (`checkout` v7, `setup-node` v7, `configure-pages` v6, `upload-pages-artifact` v5, `deploy-pages` v5), Build mit Node 24 | Beseitigt die Node-20-Warnungen der Runner. React, `react-native-screens` und AsyncStorage bleiben, wie Expo SDK 58 sie vorgibt. **Bewusst nicht aktualisiert:** ESLint 10 (das React-Plugin in `eslint-config-expo` stürzt damit ab) und TypeScript 7 (keine JavaScript-API mehr, die `typescript-eslint` in `npm run lint` braucht); wieder prüfen, wenn `eslint-config-expo` sie unterstützt. Keine neuen Drittsysteme, keine Kosten |
| 2026-12-05 | Folienbilder für die Notizen der Präsentation (`showcase/img/slides/`) werden mit Playwright erzeugt (`scripts/showcase-thumbs.cjs`) | Die Notizen zeigen die Folien, ohne die 3D-Szene ein zweites Mal zu rechnen. Playwright ist nur ein lokales Werkzeug, keine Projektabhängigkeit; gratis (Apache 2.0), keine Daten von Testpersonen |
| 2026-12-05 | Licht, Spiegelungen und Texturen der Präsentation werden einmal offline vorberechnet (`scripts/showcase-bake.cjs`, Path Tracer `showcase/bake.js`) und als Dateien in `showcase/img/bake/` mitgeliefert (verlustfreies PNG und gzip, kein KTX2) | Bessere Bildqualität und weniger Rechenarbeit auf schwachen Geräten. Keine neue Bibliothek: Path Tracer und BVH selbst geschrieben, Entpacken mit `DecompressionStream` des Browsers. KTX2 bewusst nicht: braucht einen zusätzlichen Encoder und Transcoder und verliert Qualität. Playwright wie bei den Folienbildern nur lokal. Die Dateien tragen einen Fingerabdruck der Szene; passt er nicht, rechnet die Seite wie bisher selbst |
| 2026-12-06 | Die Präsentation lädt three.js r187 (statt r147) als ES-Module von jsDelivr; die Lichteinheiten von r147 sind im Shader wiederhergestellt, der Bloom-Durchgang kommt weiter aus r147 | Neuere Shader (Spiegelungen als Würfelkarte, bessere Filterung) und Grundlage für die weiteren Verbesserungen am Realismus. Kosten: keine. Lizenz MIT, keine neue Bibliothek, nur eine neuere Version derselben |
| 2026-12-06 | Boden, Wandplatten und Fronten der Präsentation nutzen gescannte Materialien von ambientCG («WoodFloor051», «Tiles032», «PaintedWood009A»; verkleinert in `showcase/img/*_color/_rough/_normal.jpg`) statt prozedural erzeugter Texturen | Realistischere Oberflächen. Kosten: keine. Lizenz CC0 wie «Marble001»: ohne Bedingungen nutzbar, auch mit Testpersonen in der Schweiz. Keine Bibliothek, keine Laufzeitverbindung |
| 2026-12-07 | **Etikett-Scanner entfernt (Nr. 12 entfällt).** Statt das Datum von der Packung zu fotografieren, tippt man es ein oder sagt es (Mikrofon-Button, gleiche Spracherkennung wie «Sprechen», Variante A/B im Menü). Gilt in «Prüfen», «Manuell erfassen» und beim Bearbeiten; der Kalender ist durch dieselbe Eingabe ersetzt. Entfernt: `app/capture/label.tsx`, Aktion `readLabel` (App, Mock, Edge Function), Beispielfoto `assets/demo/label.jpg`, `DatePickerSheet`. `DateSource` behält `'label'` für bereits gespeicherte Daten | Entscheid des Teams: Scannen per Kamera ist langsam (Foto, Upload, KI-Antwort) und unnötig, das Datum ist schneller abgetippt oder gesagt. Weniger KI-Aufrufe (Token-Kontingent) und keine Fotos mehr, die gelöscht werden müssen. Keine neue Bibliothek, keine Kosten |
| 2026-12-07 | **Prüfübersicht vereinfacht** (weicht von Figma «04 · Prüfen» ab; ersetzt die drei Abschnitte vom 2026-11-26): eine Liste, heikle Artikel zuoberst in Einkaufsreihenfolge, übrige nach Datum. Ein Banner oben nennt die fehlenden Daten («3 Daten von der Packung fehlen», grün sobald alle geprüft). Pro Zeile Datums-Pille rechts («≈ 9. Dez.» + «Schätzung», amber solange ein heikles Datum fehlt); Pille antippen öffnet die Datumseingabe, Zeile antippen bearbeitet. Der Hauptbutton heisst «Nächstes Datum eingeben · N offen» und führt mit «Übernehmen und weiter» durch alle offenen Daten, erst danach «X Artikel hinzufügen». Kategorie und Lagerort stehen nicht mehr in der Zeile (sichtbar beim Bearbeiten) | Entscheid des Teams: der alte Screen wiederholte die Warnung bis zu sechs Mal und wirkte überladen. Gleiche Informationen und Aktionen, keine neue Bibliothek |
| 2026-12-07 | **«Manuell erfassen» ruhiger gestaltet** (weicht von Figma «06» ab): Produktname oben mit Bild der Kategorie; Kategorie, Lagerort und Menge als eine Liste, Kategorie und Lagerort werden in einem Auswahlfenster geändert. Datumsart, Schnellwahl und Mikrofon stecken in der Datumseingabe («Haltbarkeit»), die auch «Prüfen» nutzt. Warnung für heikle Lebensmittel und KI-Schätzung als Textzeilen statt Kasten und Button | Entscheid des Teams: der Screen wirkte überladen. Gleiche Eingaben, keine neue Bibliothek |
| 2026-12-07 | **Kalender in der Datumseingabe** (ergänzt den Entscheid zum Etikett-Scanner): über dem Textfeld steht ein Monatskalender, ein Tag ist mit einem Tipp gewählt; Eintippen und Sprechen bleiben und blättern den Kalender mit. Die Schnellwahl-Chips entfallen | Rückmeldung aus dem Team: ohne Kalender fehlte eine schnelle Eingabe. Eigener Kalender in React Native, keine neue Bibliothek, keine Kosten |
| 2026-12-07 | **Artikeldetail ruhiger gestaltet** (Figma «11» angepasst): Kopf mit Bild, Name und «Kategorie · Lagerort · Menge» statt drei Detailzeilen; Datum in einer umrandeten Karte mit kleiner Status-Pille statt farbiger Fläche; «Bearbeiten» und «Entfernen» als ruhige Knöpfe nebeneinander | Entscheid des Teams: der Screen wirkte laut (grosse Schrift, rote Fläche, roter Knopf). Gleiche Informationen und Aktionen, keine neue Bibliothek |
| 2026-12-07 | **Produktbilder mit Schattierung** (Figma «Illustration/…» angepasst): die flachen SVGs haben Licht von oben links, eine dunklere Seite, Glanzpunkte und etwas Struktur; Formen, Farben und Grössen bleiben. Spaghetti ist neu ein SVG statt aus Views gebaut. Ein Test mit 3D-Bildern (Ton-Look) wurde verworfen, er passte nicht zum ruhigen Stil | Entscheid des Teams. Selbst gezeichnet, keine Lizenzfragen, keine neue Bibliothek, keine Kosten |
| 2026-12-07 | **Easter Egg in der Kamera:** zeigt ein Foto vor allem ein Gesicht (mindestens ein Fünftel der kürzeren Bildseite), erscheint statt «Prüfen» eine Karte «1× Mensch erkannt · Mindestens haltbar bis 2071 · Schätzung». Erkannt wird auf dem Handy mit dem Algorithmus pico (eigene Portierung in `src/domain/faceDetection.ts`, Modell «facefinder» von 2013), ohne KI-Aufruf. Das Foto wird wie immer gelöscht, nichts kommt ins Inventar. Beim Beispielfoto wird nicht geprüft. Gemessen auf 240 px: 6 von 6 Gesichtsbildern erkannt, 14 von 14 Bildern ohne Gesicht (Kassenzettel, Textseite, Essen, Katze, Strukturen) nicht | Wunsch des Teams. pico: MIT-Lizenz (Nenad Markus), gratis, läuft lokal, keine Daten verlassen das Handy. `jpeg-js` (JPEG im JavaScript dekodieren, damit es auf iOS, Android und im Browser gleich läuft): BSD-3-Lizenz, gratis. Beide ohne Nutzungsbedingungen, die Tests mit Personen in der Schweiz einschränken. Das npm-Paket `picojs` wird bewusst nicht verwendet (ohne Autor und Quelle) |
| 2026-12-07 | **Easter Egg «Geheimer Stall»:** Wer sich mit «horse» anmeldet (Passwort egal), kommt ohne Backend-Aufruf zum Minigame «Hü, Ross!» (`app/(auth)/stable.tsx`, Logik in `src/domain/horseGame.ts`). Lebensmittel in der Krippe laufen im Zeitraffer ab; wer zuerst rettet, was zuerst abläuft (FEFO), erhöht den Multiplikator. Was das Ross fressen darf, entscheidet `isCritical()` (Nr. 11): Heikles muss verschenkt werden, ebenso Brot und Pasta (Stärke, Kolik-Gefahr). Auf Android ist jeder Spieltag als Hufschlag spürbar | Wunsch aus dem Team. Keine Anforderung betroffen, normale Anmeldungen bleiben gleich. Nur Bordmittel von React Native (`Animated`, `PanResponder`, `Vibration`), Rekord lokal in AsyncStorage. Keine neue Bibliothek, keine Kosten |
| 2026-12-07 | **Sound und Musik im «Geheimen Stall»:** Soundeffekte (Mampf, Verschenken, Combo-Arpeggio, Wiehern, Kompost, Spielende, Rekord-Fanfare) und ein «Stall-Ländler» im 6/8-Galopp als Schleife. Die Musik ist die Spieluhr: ihr Tempo folgt der Länge eines Spieltags (1,0 bis 1,6, ohne Tonhöhenkorrektur). Ton-Schalter in der Kopfzeile, Stumm-Schalter des iPhones wird respektiert, andere Musik läuft weiter | Wunsch aus dem Team. Alle Klänge sind selbst synthetisiert (`scripts/horse-sounds.py`, numpy und ffmpeg), also keine fremden Aufnahmen und keine Lizenzfragen. Abgespielt mit `expo-audio`, das schon für die Spracheingabe da ist. Keine neue Bibliothek, keine Kosten |
| 2026-12-08 | **Entfernen mit «Verschenkt» und «Warum?»:** dritter Ausgang «Verschenkt» (`ProductStatus` `'givenAway'`), bei «Weggeworfen» optional ein Grund (`DiscardReason`: Abgelaufen, Früher verdorben, Zu viel gekauft, Schmeckt nicht) als 2 × 2-Raster. Der Grund wird nur bei «Weggeworfen» gespeichert (`removalPatch()` in `src/domain/removal.ts`, Datenbank-Regel in der Migration `20261208000000_removal_outcome.sql`). «Auf die Einkaufsliste setzen» wird nicht gebaut und ist aus Figma entfernt, weil es keine Einkaufsliste gibt | Wunsch des Teams nach dem Redesign von Figma «10 · Entfernen». Geht über Nr. 13 hinaus; der Grund kann zeigen, warum Lebensmittel weggeworfen werden. Keine neue Bibliothek, keine Kosten |
| 2026-12-08 | **Übergang Kühlschrank → Fach («Fach wird zur Seite»):** Das angetippte Fach wächst zur ganzen Seite, sein Name wandert an die Stelle des Titels, die Artikel steigen nacheinander herein; zurück spielt es rückwärts. Ersetzt die Kamerafahrt mit grüner Farbfläche, die in drei Stufen ablief und flackerte. Bei «Bewegung reduzieren» ohne Animation (`src/components/CompartmentZoom.tsx`) | Entscheid des Teams aus fünf Varianten (`docs/transitions/fridge-transitions.html`). Nur React Native `Animated`, keine neue Bibliothek, keine Kosten |
| 2026-12-11 | Die Präsentation wird zum Abgeben als PDF erzeugt (`scripts/showcase-pdf.cjs`, Workflow `presentation-pdf.yml`, Release «presentation»): Folientexte bleiben echter Text, nur die 3D-Szene ist ein Bild (3200×1800, verfeinert). Seiten werden mit pdf-lib zusammengefügt | Immer aktuell, ohne Handarbeit. pdf-lib: gratis (MIT), läuft nur im Build, keine Daten von Testpersonen; Playwright wie bei den Folienbildern. Keine Projektabhängigkeit |
| 2026-12-18 | **Neues Design «gemalt»:** dunkler Grund, Lebensmittel als gemalte Bilder, Frische als gemalter Balken (Farbe und Länge nach Resttagen, `src/domain/freshness.ts`) mit Worten statt Datum («heute», «in 3 Tagen»), cremefarbene Hauptknöpfe, alles andere als unterstrichene Links. Austragen nach einer Regel: «Gegessen» ist der Hauptknopf, «Weggeworfen» und «Verschenkt» sind Links, Gründe erst nach «Weggeworfen», nichts vorausgewählt; Wischen öffnet dasselbe Blatt. Prüfübersicht in zwei Abschnitten («Datum von der Packung», «Geschätzt») statt Etiketten pro Zeile. Frugi spricht in EB Garamond, alles andere in Schibsted Grotesk | Entscheid des Teams aus den Entwürfen (`frugio-redesign.html`). Schriften: `@expo-google-fonts/schibsted-grotesk` und `@expo-google-fonts/eb-garamond`, gratis (SIL Open Font License), werden mit der App ausgeliefert, keine Daten an Dritte. Figtree entfernt. Gemalte Bilder (`assets/paint/`) und Frugi-Skizzen selbst erstellt, keine Lizenzkosten. Figma ist noch nicht nachgeführt |
| 2026-12-19 | **Login auf einem Screen (Variante C):** Anmelden und Registrieren auf einer Seite mit Stillleben und Frugi oben, Apple und Google nebeneinander, Umschalter darunter. **Mehr gemalte Lebensmittel:** Joghurt, Geflügel, Blattgemüse, Salat, Crevetten, Eier, Wurst, Kartoffeln, Konfitüre, Beeren, Trauben, Banane, Birne, Orange, Zitrone. Welches Bild ein Produkt zeigt, folgt aus Kategorie und Wörtern im Namen (`paintedFood()` in `src/components/assets.ts`), sonst das Bild der Kategorie | Entscheid des Teams (Login-Entwurf C, Wunschliste Lebensmittel). Bilder selbst erstellt, keine Lizenzkosten, keine neue Bibliothek |
| 2026-12-19 | **Kopfzeile E:** jeder Tab beginnt mit derselben 44 px hohen Leiste (Titel bzw. «Frugio» links an derselben Kante wie der Inhalt, Menü rechts). Auf Home steht Frugis Satz darunter auf einer eigenen, flachen Karte (gleiche Fläche wie «Rezeptidee», keine gemalte Textur). Schriftgrössen bleiben vorerst; über kleinere Grössen (Variante 1 oder 2) ist noch nicht entschieden | Entscheid des Teams aus den Entwürfen (`frugio-sizes.html`). Keine neue Bibliothek |

## Offene Fragen

- Gilt für den Hochschulschlüssel ein Token-Kontingent, und reicht es für die Tests in Phase 2 und 5 sowie den Testlauf?
- Erlauben die Nutzungsregeln von CSCS den Einsatz des Prototyps mit Testpersonen ausserhalb der Hochschule?
- Reicht das 8B-Modell für Kassenbons, oder braucht es das 70B-Modell, und bleibt es dann unter 30 Sekunden (Nr. 16)?
- Zielwerte für Nr. 8 und Nr. 9 bestätigen (Vorschlag 80 %)
- Versteht Apertus Schweizerdeutsch in Audio besser als die Spracherkennung des Handys?
- Wer im Team hat einen Mac mit Xcode für den iOS-Development-Build (Nr. 18)? Unter Windows geht nur Android (Android Studio nötig)
- GitHub Pages: Hat der Inhaber des privaten Repositories GitHub Pro (z. B. über das Student Developer Pack), oder soll das Repository öffentlich werden? Ohne eines davon lässt sich Pages nicht aktivieren. Und ist es in Ordnung, dass Präsentation und Web-App öffentlich erreichbar sind?
- Liefert das neue Supabase-Projekt noch einen «anon»-Schlüssel im JWT-Format? Die Edge Function prüft standardmässig ein JWT; mit dem neuen «publishable key» (`sb_publishable_…`) schlägt das fehl. Ab Phase 1 schickt die App das Login-JWT, dann ist das gelöst

### Aus dem Figma-Abgleich (2026-11-26)

Die Figma-Datei «UCD-Prototype» enthält Punkte, die von `CLAUDE.md` abweichen oder über die Anforderungen 1–18 hinausgehen. Bis zum Entscheid wird nur gebaut, was die Anforderungen verlangen.

- **Datumsbegriffe:** Figma schreibt «Verbrauchen bis» und «Mind. haltbar bis», `CLAUDE.md` verlangt «zu verbrauchen bis» und «mindestens haltbar bis» (LIV, Art. 13). Vorschlag: gesetzliche Begriffe in der App, Figma anpassen
- **Austragen:** Figma bietet zusätzlich «Einfrieren» und den Zustand «Geöffnet» (ändert das Datum). «Verschenkt» und «Warum?» sind seit 2026-12-08 gebaut (siehe «Entscheide»)
- **Einkaufsliste:** Der Schalter «Auf die Einkaufsliste setzen» im Entfernen-Blatt ist nicht gebaut und aus Figma entfernt, weil die App keine Einkaufsliste hat. Idee für später
- **Screens ohne Anforderung:** Einkaufsliste, Meine Bilanz (gerettet, CHF gespart, Abfallquote), Einstellungen, Hilfe, Über Frugio. Vorschlag: nicht im Prototyp, als Idee für später
- **Rezepte:** Figma zeigt Bild, Portionen und Schwierigkeit; `Recipe` hat diese Felder nicht (Nr. 7)

### Aus der Mock-Umsetzung (2026-11-26)

- Welches Audio-Format nimmt Apertus 1.5 an? Die App nimmt m4a auf; falls die API nur wav oder mp3 nimmt, muss die Aufnahme angepasst werden (`src/services/speech.ts`)
- `Recipe` hat neu `missingIngredients` (für «du brauchst», Phase 6); auch in `CLAUDE.md` nachgeführt. Bitte bestätigen
- Erinnerung: «nächste 2 Tage» ist als heute bis übermorgen umgesetzt, Abgelaufenes wird nicht jeden Tag wiederholt (`// ASSUMPTION:` in `src/domain/reminders.ts`). Bitte bestätigen
- Haltbarkeitstabelle in `src/domain/shelfLife.ts` sind grobe Annahmen; jemand mit Fachwissen sollte sie prüfen
- Kühlschrank (Figma «08 · Kühlschrank»): Das Fach «Milchprodukte & Eier» ist in Figma dunkelgrün. Umgesetzt als Zustand beim Antippen. War etwas anderes gemeint (z. B. das Fach mit den meisten Artikeln hervorheben)?
- Tiefkühler und Vorrat haben noch kein Design in Figma; die App zeigt dieselben Fächer in einem einfachen Schrank (`// ASSUMPTION:` in `src/components/FridgeView.tsx`)
- Die Suche «Alle Artikel durchsuchen» steht im Figma, aber in keiner Anforderung. Umgesetzt als einfache Suche über alle Artikel im Vorrat

### Aus dem Nachbau von Prüfen, Manuell erfassen und Sprechen (2026-11-26)

- Haltbarkeitstabelle: Milchprodukte im Kühlschrank neu «mindestens haltbar bis» statt «zu verbrauchen bis» (Joghurt, Käse, Butter wie in Figma). Frische Milch hat in der Schweiz teils «zu verbrauchen bis»; die echte KI kann das pro Produkt unterscheiden
- Hinweis «Du hast davon noch …»: gleiches Produkt = gleiche Kategorie und ein Name enthält den anderen, ohne Mengenangaben (`// ASSUMPTION:` in `src/domain/inventory.ts`)
- Kategorie-Vorschlag beim manuellen Erfassen über eine feste Wortliste (`src/domain/categorySuggestion.ts`), nicht über die KI
- Sprechen: «Hinzufügen» im Chat speichert direkt (wie Figma). Die Artikel sind vorher sichtbar, «Bearbeiten» öffnet die Prüfübersicht (Nr. 10)
- Löschen eines Artikels vor dem Speichern: in Figma gibt es dafür kein Symbol auf der Karte. Umgesetzt als «Aus dem Einkauf entfernen» in der Bearbeitungsansicht (Karte antippen)
