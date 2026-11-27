# Frugio – aktueller Stand der Screens

Stand: 26.11.2026 (Commit nach `33b2382`). Alle Bilder sind im Browser in Handygrösse (390 × 844) aufgenommen, mit `npm run web`, dem Demo-Konto (`demo@frugio.ch`) sowie Mock-Backend und Mock-KI.

**Grenzen der Bilder:** Im Browser gibt es keine Kamera, kein Mikrofon und keine Benachrichtigungen. Die Kamera-Screens zeigen deshalb den Zustand «Zugriff erlauben», erfasst wird mit «Beispielfoto verwenden». Auf dem Handy erscheint dort das Kamerabild. Ob Schrift, Abstände und Tastatur auf iPhone und Android gleich aussehen, ist noch nicht geprüft.

## Einloggen und Home

| Login | Home | Artikel antippen |
|---|---|---|
| ![Login](screenshots/01-login.png) | ![Home](screenshots/02-home.png) | ![Produkt-Detail](screenshots/03-product-sheet.png) |
| E-Mail und Passwort (Nr. 15). Der Hinweis zum Demo-Konto erscheint nur mit dem Mock. | Wie Figma «02»: «Bald verbrauchen» (nächste 3 Tage), beim ersten Artikel direkt «Gegessen» / «Weggeworfen» (Nr. 13), darunter eine Rezeptidee. | Wie Figma «11 · Artikeldetail»: Datumsfeld in der Farbe der Dringlichkeit, Quelle, «Bearbeiten», «Datum scannen», «Entfernen». |

## Vorrat nach Lagerort (Nr. 14)

| Kühlschrank | Tiefkühler | Vorrat |
|---|---|---|
| ![Kühlschrank](screenshots/04-fridge.png) | ![Tiefkühler](screenshots/05-freezer.png) | ![Vorrat](screenshots/06-pantry.png) |
| Wie Figma «08 · Kühlschrank»: Fächer pro Kategorie, Status wie «1 heute» oder «1 in 2 Tagen». | Noch kein Figma-Design; dieselben Fächer als Schubladen. | Noch kein Figma-Design; dieselben Fächer als Regal. |

| Ein Fach | Suche |
|---|---|
| ![Fach Milchprodukte & Eier](screenshots/07-compartment.png) | ![Suche](screenshots/08-search.png) |
| Wie Figma «09»: nach Datum sortiert, «Frisch» oder Datum in Amber/Rot. Nach links wischen zeigt «Entfernen». | «Alle Artikel durchsuchen» über alle Lagerorte. |

| Entfernen |
|---|
| ![Was ist damit passiert?](screenshots/23-remove-sheet.png) |
| Wie Figma «10»: «Gegessen» oder «Weggeworfen» wählen, erst dann ist «Eintragen» aktiv (Nr. 13). |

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
| Wie Figma «12»: «Rettet …», Dauer, «Nutzt N deiner Artikel», «Fehlt: …». Fotos aus Figma bei passenden Gerichten (Suppe, Poulet-Pfanne), sonst die Topf-Illustration. | Wie Figma «13»: «In deiner Küche», «Du brauchst», Zubereitung; «Ich habe das gekocht» trägt die Artikel als gegessen aus. |

## Menü und Fehlerfall

| Menü | KI nicht erreichbar |
|---|---|
| ![Menü](screenshots/21-menu.png) | ![KI nicht erreichbar](screenshots/22-ai-offline.png) |
| Seitenmenü von rechts: Erinnerungszeit (Nr. 6), Schalter für Tests, Abmelden. Im Browser ist der Hintergrund grau statt durchsichtig, und Benachrichtigungen sind aus. | Mit «KI-Ausfall simulieren»: «Nochmals versuchen» oder «Manuell erfassen», die App stürzt nicht ab. |

## Noch nicht wie in Figma

- Rezeptfotos nur für Suppen und Poulet-/Pfannengerichte (Figma hat nur zwei), Portionen, Schwierigkeit, Filter
- Bewusst nicht gebaut (keine Anforderung): Einkaufsliste, Meine Bilanz, Familie, Einfrieren, Geöffnet, Verschenkt, «Warum?»
