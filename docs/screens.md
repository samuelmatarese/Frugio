# Frugio – aktueller Stand der Screens

Stand: 26.11.2026 (Commit nach `a99e970`). Alle Bilder sind im Browser in Handygrösse (390 × 844) aufgenommen, mit `npm run web`, dem Demo-Konto (`demo@frugio.ch`) sowie Mock-Backend und Mock-KI.

**Grenzen der Bilder:** Im Browser gibt es keine Kamera, kein Mikrofon und keine Benachrichtigungen. Die Kamera-Screens zeigen deshalb den Zustand «Zugriff erlauben», erfasst wird mit «Beispielfoto verwenden». Auf dem Handy erscheint dort das Kamerabild. Ob Schrift, Abstände und Tastatur auf iPhone und Android gleich aussehen, ist noch nicht geprüft.

## Einloggen und Home

| Login | Home | Artikel antippen |
|---|---|---|
| ![Login](screenshots/01-login.png) | ![Home](screenshots/02-home.png) | ![Produkt-Detail](screenshots/03-product-sheet.png) |
| E-Mail und Passwort (Nr. 15). Der Hinweis zum Demo-Konto erscheint nur mit dem Mock. | «Bald verbrauchen»: alles, was in den nächsten 3 Tagen abläuft. Beim ersten Artikel direkt «Gegessen» / «Weggeworfen» (Nr. 13). | Detail mit Datum, Quelle, «Datum scannen», «Bearbeiten» und Austragen. |

## Vorrat nach Lagerort (Nr. 14)

| Kühlschrank | Tiefkühler | Vorrat |
|---|---|---|
| ![Kühlschrank](screenshots/04-fridge.png) | ![Tiefkühler](screenshots/05-freezer.png) | ![Vorrat](screenshots/06-pantry.png) |
| Wie Figma «08 · Kühlschrank»: Fächer pro Kategorie, Status wie «1 heute» oder «1 in 2 Tagen». | Noch kein Figma-Design; dieselben Fächer als Schubladen. | Noch kein Figma-Design; dieselben Fächer als Regal. |

| Ein Fach | Suche |
|---|---|
| ![Fach Milchprodukte & Eier](screenshots/07-compartment.png) | ![Suche](screenshots/08-search.png) |
| Artikel eines Fachs, nach Datum sortiert. | «Alle Artikel durchsuchen» über alle Lagerorte. |

## Einkauf per Foto (Nr. 1, 4, 10, 11, 16)

| Kamera | Prüfen (oben) | Prüfen (unten) |
|---|---|---|
| ![Kamera](screenshots/09-camera.png) | ![Prüfen oben](screenshots/10-review-top.png) | ![Prüfen unten](screenshots/11-review-bottom.png) |
| Im Browser ohne Kamera: «Zugriff erlauben» oder «Beispielfoto verwenden». | Wie Figma «04 · Prüfen»: ausgeblendete Nicht-Lebensmittel, «Datum scannen» für heikle Produkte mit «zu verbrauchen bis». Die Dauer-Anzeige gibt es nur im Entwicklungsmodus. | «Datum geschätzt» mit Hinweis «Du hast davon noch …», dann «Erkannt». |

| Artikel bearbeiten | Datum scannen | Datum gelesen |
|---|---|---|
| ![Bearbeiten](screenshots/12-edit-item.png) | ![Etikett](screenshots/13-label.png) | ![Datum gelesen](screenshots/14-label-result.png) |
| Karte antippen: korrigieren oder «Aus dem Einkauf entfernen» (Nr. 10). | Etikett-Scanner (Nr. 12), hier mit Beispielfoto. | Gelesenes Datum übernehmen ersetzt die Schätzung. |

## Manuell erfassen (Nr. 3)

| Formular | Kalender |
|---|---|
| ![Manuell erfassen](screenshots/15-manual.png) | ![Kalender](screenshots/16-calendar.png) |
| Wie Figma «06»: Kategorie «vorgeschlagen», «Mit KI schätzen», Warnung für heikle Kategorien. | Datum im Kalender wählen. |

## Einkauf per Sprache (Nr. 2, 9)

| Start | Ergebnis |
|---|---|
| ![Sprechen](screenshots/17-voice-start.png) | ![Sprechen Ergebnis](screenshots/18-voice-result.png) |
| Wie Figma «07 · Sprechen»: Frugio als Mikrofon, darunter «Oder schreiben …». | Schweizerdeutscher Beispielsatz; «Genannt» = gesagtes Datum, «Hinzufügen» speichert, «Bearbeiten» öffnet «Prüfen». |

## Rezepte (Nr. 7)

| Vorschläge | Rezept |
|---|---|
| ![Rezepte](screenshots/19-recipes.png) | ![Rezept](screenshots/20-recipe.png) |
| Rezepte für Lebensmittel, die bald ablaufen (Mock-Rezepte). | «In deiner Küche», «Du brauchst», Zubereitung. |

## Menü und Fehlerfall

| Menü | KI nicht erreichbar |
|---|---|
| ![Menü](screenshots/21-menu.png) | ![KI nicht erreichbar](screenshots/22-ai-offline.png) |
| Erinnerungszeit (Nr. 6), Abmelden, Schalter für Tests. Im Browser sind Benachrichtigungen ausgeschaltet. | Mit «KI-Ausfall simulieren»: «Nochmals versuchen» oder «Manuell erfassen», die App stürzt nicht ab. |

## Noch nicht wie in Figma

- Login mit Maskottchen und Hintergrund, Home mit konkreter Rezeptidee, Seitenmenü
- Kamera-Sucher mit animierter Scanlinie, Ecken und «Kassenzettel erkannt» (Figma «03 · Kamera»)
- Wischen zum Entfernen und getrennte Sheets in der Fachliste (Figma 09–11), Rezeptbilder
- Bewusst nicht gebaut (keine Anforderung): Einkaufsliste, Meine Bilanz, Einfrieren, Geöffnet, Verschenkt, Login mit Apple/Google
