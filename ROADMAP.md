# Frugio – Roadmap Prototyp

Acht Phasen (0 bis 7) bis zu einem Prototyp, der sich mit Testpersonen auf zwei Handys durchspielen lässt. Jede Phase endet mit einem Ablauf, den man auf dem Handy vorführen kann. Zuerst funktioniert der Kern ohne KI («erfassen → prüfen → im Inventar sehen»), danach kommen Foto, Ablaufdaten, Erinnerung, Sprache und Rezepte dazu.

Regeln und Technik stehen in `CLAUDE.md`. Die KI läuft über den Hochschulzugang zur CSCS Inference API (Swiss AI, Apertus 1.5), alles andere ist gratis.

| Phase | Inhalt | Anforderungen |
|---|---|---|
| 0 | Projekt aufsetzen, Swiss AI anbinden | 18 |
| 1 | Login, Inventar, manuelles Erfassen | 3, 10, 11, 13, 14, 15 |
| 2 | Einkauf per Foto | 1, 4, 8, 16, 17 |
| 3 | Ablaufdaten schätzen und vom Etikett lesen | 5, 11, 12, 17 |
| 4 | Tägliche Erinnerung | 6, 11 |
| 5 | Spracheingabe | 2, 9, 17 |
| 6 | Rezeptvorschläge | 7 |
| 7 | Testlauf vorbereiten | alle |

---

## Phase 0 – Projekt aufsetzen, Swiss AI anbinden (Nr. 18)

**Ziel:** Eine leere App läuft als Development Build auf einem iPhone und einem Android-Handy, und die Edge Function bekommt eine Antwort von Apertus.

- [x] Expo-Projekt mit TypeScript (strict) und Expo Router; Skripte `lint`, `typecheck`, `test`
- [ ] Development Build lokal bauen (`npx expo run:ios`, `npx expo run:android`) und auf beiden Handys installieren
- [ ] Supabase-Projekt im Free Plan; `.env.example` mit `EXPO_PUBLIC_SUPABASE_URL` und `EXPO_PUBLIC_SUPABASE_ANON_KEY` (kein KI-Schlüssel in der App)
- [ ] `GET https://api.inference.cscs.ch/v1/models` mit dem Hochschulschlüssel aufrufen; verfügbare Apertus-Modelle und ob sie Bild und Audio annehmen unter «Entscheide» eintragen
- [ ] Beim Schlüssel-Verantwortlichen der Hochschule erfragen, ob ein Token-Kontingent gilt; Kontingent unter «Entscheide» notieren
- [ ] Edge Function `ai` mit Aktion `status`: ruft das Modell mit einer kurzen Frage auf; Schlüssel als Secret (`SWISSAI_API_KEY`, `SWISSAI_BASE_URL`, `SWISSAI_MODEL`)
- [x] Fachtypen gemäss Glossar, `isCritical()` und `src/strings/de.ts` in `src/domain/` bzw. `src/strings/`, mit Unit-Tests

**Abnahme**
- Die App zeigt auf beiden Handys «KI verbunden» und den Modellnamen
- `git grep` findet den API-Schlüssel nirgends im Repository
- `isCritical()` ist wahr für Fleisch, Fisch, Milchprodukte, Fertiggerichte, sonst falsch

## Phase 1 – Login, Inventar, manuelles Erfassen (Nr. 3, 10, 11, 13, 14, 15)

**Ziel:** Der Kernablauf funktioniert ohne KI.

- [ ] Login und Registrierung mit E-Mail und Passwort über Supabase Auth (Nr. 15); Ausloggen im Menü
- [ ] Tabellen `users`, `purchases`, `products` gemäss Fachmodell (Spalten in snake_case, z. B. `storage_location`), mit Row Level Security (jeder sieht nur seine Daten)
- [ ] Screen «Manuell erfassen»: Name, Kategorie, Lagerort, Menge, Datum, Datumsart (Nr. 3)
- [ ] Prüfübersicht (`capture/review.tsx`), die alle Erfassungsarten gemeinsam nutzen: korrigieren, ergänzen, löschen; «X Produkte hinzufügen» speichert (Nr. 10)
- [ ] Heikle Produkte stehen in der Prüfübersicht zuoberst, mit Warnsymbol und «Bitte das Datum auf der Packung prüfen» (Nr. 11)
- [ ] Inventar mit Umschalter Kühlschrank / Tiefkühler / Vorrat, nach Datum sortiert (Nr. 14)
- [ ] Austragen: «Gegessen» oder «Weggeworfen» (Nr. 13)
- [ ] Home: Liste «Bald verbrauchen» (nächste 3 Tage)

**Abnahme (auf dem Handy)**
- Registrieren, Produkt manuell erfassen, prüfen, speichern, im richtigen Lagerort finden, als gegessen austragen
- Ein zweites Konto sieht die Produkte des ersten nicht

## Phase 2 – Einkauf per Foto (Nr. 1, 4, 8, 16, 17)

**Ziel:** Ein Foto des Kassenbons oder des Einkaufs füllt in unter 30 Sekunden die Prüfübersicht.

- [ ] Kamera (`expo-camera`) und Galerie (`expo-image-picker`), nur PNG und JPEG (Nr. 1)
- [ ] Bild vor dem Senden verkleinern (lange Seite max. 1600 px, JPEG-Qualität 0.7), damit es schnell bleibt
- [ ] Aktion `recognizeProducts` in der Edge Function: Bild an Apertus, Antwort als JSON nach festem Schema (Bildtyp, Händler, Produkte mit ausgeschriebenem Namen, Kategorie, Lagerort, Menge). Prompt erklärt typische Kassenbon-Abkürzungen und filtert Nicht-Lebensmittel (Tragtasche, Putzmittel, Depot, Rabatte). Antwort mit zod prüfen
- [ ] Ungültige Antwort oder KI nicht erreichbar: Meldung mit «Nochmals versuchen» oder «Manuell erfassen»
- [ ] Ergebnis als `Purchase` mit `status: 'inReview'` in die Prüfübersicht aus Phase 1
- [ ] Löschen (Nr. 17): lokales Foto in einem `finally`-Block; die Edge Function speichert und loggt das Bild nicht
- [ ] `testdata/receipts/`: je mind. 5 eigene Bon-Fotos von Coop, Migros und Denner mit von Hand erstellter Soll-Liste
- [ ] `npm run test:receipts`: Anteil korrekt erkannter Lebensmittel-Zeilen pro Händler, für das 8B- und das 70B-Modell
- [ ] Dauer vom Auslösen bis zur Prüfübersicht in der App anzeigen (nur im Entwicklungsmodus)

**Abnahme**
- Je ein echter Kassenbon von Coop, Migros und Denner sowie ein Foto von Produkten auf dem Tisch landen in der Prüfübersicht
- `test:receipts` zeigt die Erkennungsrate pro Händler und Modell; Ziel mind. 80 % (ANNAHME: Wert aus der Vision, Nr. 8 nennt keinen). Liegt sie darunter: Ergebnis festhalten, nicht blockieren
- Dauer unter 30 Sekunden bei einem Bon mit bis zu 15 Artikeln (Nr. 16); Modell wählen, das Qualität und Zeit am besten erfüllt, und unter «Entscheide» begründen
- Nach der Erfassung ist kein Foto mehr im App-Speicher

## Phase 3 – Ablaufdaten schätzen und vom Etikett lesen (Nr. 5, 11, 12, 17)

**Ziel:** Jedes Produkt hat ein Datum; heikle Produkte werden geprüft.

- [ ] Aktion `estimateExpiry`: Produkt, Kategorie, Lagerort, Kaufdatum → Datum und Datumsart; in der App mit `source: 'estimate'` und Hinweis «Schätzung» (Nr. 5). Für mehrere Produkte eines Einkaufs in einem Aufruf
- [ ] Ausweg ohne KI: Tabelle mit typischer Haltbarkeit pro Kategorie und Lagerort in `src/domain/`, Werte im Code mit `// ASSUMPTION:` markieren
- [ ] Bei heiklen Produkten Button «Datum scannen» (Nr. 11)
- [ ] Etikett-Scanner: Nahaufnahme mit Rahmen; Aktion `readLabel` liefert Datum und Datumsart («zu verbrauchen bis» oder «mindestens haltbar bis»)
- [ ] In der App prüfen, ob das gelesene Datum plausibel ist (nicht in der Vergangenheit, höchstens 3 Jahre in der Zukunft); sonst manuelle Eingabe
- [ ] Gelesenes Datum ersetzt die Schätzung, `source: 'label'` (Nr. 12); Foto danach löschen (Nr. 17)

**Abnahme**
- Ein Etikett mit «zu verbrauchen bis 16.10.2026» ersetzt die Schätzung, der Hinweis «Schätzung» verschwindet
- Ein von Hand geändertes Datum wird nie von einer Schätzung überschrieben (Unit-Test)

## Phase 4 – Tägliche Erinnerung (Nr. 6, 11)

**Ziel:** Einmal pro Tag kommt eine Benachrichtigung mit allem, was bald abläuft.

- [ ] Berechtigung für Benachrichtigungen mit kurzer Begründung
- [ ] Einstellung «Erinnerungszeit» (Standard 18:00)
- [ ] Lokal geplante Benachrichtigung, bei jedem App-Start und nach jeder Änderung am Inventar neu berechnet: Produkte der nächsten 2 Tage; heikle Produkte ab 1 Tag vorher mit «Datum prüfen»
- [ ] Keine Benachrichtigung an Tagen ohne fällige Produkte
- [ ] Tippen öffnet den Home-Screen
- [ ] Bekannte Grenze dokumentieren: Wird die App tagelang nicht geöffnet, kann die Liste veraltet sein. Für den Prototyp genügt das

**Abnahme**
- Mit einem Produkt, das morgen abläuft, und Erinnerungszeit «in 2 Minuten» kommt die Benachrichtigung
- Unit-Tests für die Auswahl der fälligen Produkte

## Phase 5 – Spracheingabe (Nr. 2, 9, 17)

**Ziel:** «Ich ha Milch, zwöi Öpfel und Hackfleisch kauft» füllt die Prüfübersicht.

- [ ] Screen «Sprechen»: Mikrofon-Button, Transkript sichtbar, Texteingabe als Ausweg
- [ ] Variante A: Aufnahme mit `expo-audio`, Audio an Aktion `transcribe` (Apertus mit Audio-Eingabe)
- [ ] Variante B: `expo-speech-recognition` mit Sprache `de-CH`; vorher mit `getSupportedLocales()` auf beiden Handys prüfen
- [ ] Testset: 10 Sätze, je auf Hochdeutsch und Schweizerdeutsch eingesprochen, mit Soll-Liste. Beide Varianten messen, die bessere als Standard setzen, Ergebnis unter «Entscheide»
- [ ] Transkript an `recognizeProducts` (Text); ein gesagtes Datum wird mit `source: 'manual'` übernommen
- [ ] Ergebnis in derselben Prüfübersicht
- [ ] Audiodatei nach der Auswertung löschen, auch bei Fehlern (Nr. 17)

**Abnahme**
- Erkennungsrate für Hochdeutsch und Schweizerdeutsch getrennt gemessen und dokumentiert (Ziel mind. 80 %, ANNAHME)
- Ein auf Schweizerdeutsch gesprochener Einkauf landet in der Prüfübersicht

## Phase 6 – Rezeptvorschläge (Nr. 7)

**Ziel:** Die App schlägt Gerichte vor, die bald Ablaufendes aufbrauchen.

- [ ] Aktion `suggestRecipes`: Produkte der nächsten 3 Tage plus übriges Inventar → 3 Rezepte (Titel, Dauer, Zubereitung, verwendete Produkte)
- [ ] Rezepte-Screen mit Karten und dem Hinweis, welche bald ablaufenden Produkte verwendet werden
- [ ] Rezept-Detail: Zutaten «in deiner Küche» und «du brauchst», Schritte
- [ ] Leerer Zustand und Zustand «KI nicht erreichbar»

**Abnahme**
- Jedes Rezept verwendet mind. ein Produkt, das in den nächsten 3 Tagen abläuft

## Phase 7 – Testlauf vorbereiten (alle)

**Ziel:** Das Team kann den Prototyp mit Testpersonen durchspielen.

- [ ] Demo-Konto mit Beispieldaten (Skript `npm run seed`), damit jeder Test gleich startet
- [ ] `docs/test-script.md` (Inhalt deutsch): 4 Aufgaben für Testpersonen (Kassenbon erfassen, Datum scannen, Produkt austragen, per Sprache erfassen) mit Beobachtungsbogen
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

## Offene Fragen

- Gilt für den Hochschulschlüssel ein Token-Kontingent, und reicht es für die Tests in Phase 2 und 5 sowie den Testlauf?
- Erlauben die Nutzungsregeln von CSCS den Einsatz des Prototyps mit Testpersonen ausserhalb der Hochschule?
- Reicht das 8B-Modell für Kassenbons, oder braucht es das 70B-Modell, und bleibt es dann unter 30 Sekunden (Nr. 16)?
- Zielwerte für Nr. 8 und Nr. 9 bestätigen (Vorschlag 80 %)
- Versteht Apertus Schweizerdeutsch in Audio besser als die Spracherkennung des Handys?
- Wer im Team hat einen Mac mit Xcode für den iOS-Development-Build (Nr. 18)? Unter Windows geht nur Android (Android Studio nötig)
- Liefert das neue Supabase-Projekt noch einen «anon»-Schlüssel im JWT-Format? Die Edge Function prüft standardmässig ein JWT; mit dem neuen «publishable key» (`sb_publishable_…`) schlägt das fehl. Ab Phase 1 schickt die App das Login-JWT, dann ist das gelöst

### Aus dem Figma-Abgleich (2026-11-26)

Die Figma-Datei «UCD-Prototype» enthält Punkte, die von `CLAUDE.md` abweichen oder über die Anforderungen 1–18 hinausgehen. Bis zum Entscheid wird nur gebaut, was die Anforderungen verlangen.

- **Datumsbegriffe:** Figma schreibt «Verbrauchen bis» und «Mind. haltbar bis», `CLAUDE.md` verlangt «zu verbrauchen bis» und «mindestens haltbar bis» (LIV, Art. 13). Vorschlag: gesetzliche Begriffe in der App, Figma anpassen
- **Kategorien:** Figma teilt den Kühlschrank in Fächer wie «Milchprodukte & Eier», «Fleisch & Geflügel», «Reste & Fertiggerichte», «Saucen», «Getränke», «Sonstiges». Das Fachmodell hat `meat`, `fish`, `dairy`, `readyMeals`, `vegetables`, `fruit`, `other`. Kategorien erweitern oder Fächer darauf abbilden? Die Regel für heikle Lebensmittel (Nr. 11) muss gleich bleiben
- **Austragen:** Figma bietet zusätzlich «Verschenkt», «Warum? (optional)», «Einfrieren» und den Zustand «Geöffnet» (ändert das Datum). `ProductStatus` kennt nur gegessen und weggeworfen (Nr. 13)
- **Screens ohne Anforderung:** Einkaufsliste, Meine Bilanz (gerettet, CHF gespart, Abfallquote), Einstellungen, Hilfe, Über Frugio. Vorschlag: nicht im Prototyp, als Idee für später
- **Login:** «oder» deutet auf Login mit Apple oder Google hin; Nr. 15 verlangt nur E-Mail und Passwort. «Passwort vergessen?» ist ebenfalls nicht verlangt
- **Rezepte:** Figma zeigt Bild, Portionen und Schwierigkeit; `Recipe` hat diese Felder nicht (Nr. 7)
