# Frugio – aktueller Stand der Screens

Stand: 27.11.2026. Alle Bilder sind im Browser in Handygrösse (390 × 844) aufgenommen, mit `npm run web`, dem Demo-Konto (`demo@frugio.ch`) sowie Mock-Backend und Mock-KI.

**Grenzen der Bilder:** Im Browser gibt es keine Kamera, kein Mikrofon und keine Benachrichtigungen. Die Kamera-Screens zeigen deshalb den Zustand «Zugriff erlauben», erfasst wird mit «Beispielfoto verwenden». Auf dem Handy erscheint dort das Kamerabild. Ob Schrift, Abstände und Tastatur auf iPhone und Android gleich aussehen, ist noch nicht geprüft.

## Einloggen und Home

| Login | Home | Artikel antippen |
|---|---|---|
| <img src="screenshots/01-login.png" alt="Login" width="240"> | <img src="screenshots/02-home.png" alt="Home" width="240"> | <img src="screenshots/03-product-sheet.png" alt="Produkt-Detail" width="240"> |
| E-Mail und Passwort (Nr. 15). Der Hinweis zum Demo-Konto erscheint nur mit dem Mock. | Wie Figma «02»: «Bald verbrauchen» (nächste 3 Tage), beim ersten Artikel direkt «Gegessen» / «Weggeworfen» (Nr. 13), darunter eine Rezeptidee. | Wie Figma «11 · Artikeldetail»: Datumsfeld in der Farbe der Dringlichkeit, Quelle, «Bearbeiten», «Datum scannen», «Entfernen». |

## Vorrat nach Lagerort (Nr. 14)

| Kühlschrank | Tiefkühler | Vorrat |
|---|---|---|
| <img src="screenshots/04-fridge.png" alt="Kühlschrank" width="240"> | <img src="screenshots/05-freezer.png" alt="Tiefkühler" width="240"> | <img src="screenshots/06-pantry.png" alt="Vorrat" width="240"> |
| Wie Figma «08 · Kühlschrank»: Fächer pro Kategorie, Status wie «1 heute» oder «1 in 2 Tagen». | Noch kein Figma-Design; dieselben Fächer als Schubladen. | Noch kein Figma-Design; dieselben Fächer als Regal. |

| Ein Fach | Suche |
|---|---|
| <img src="screenshots/07-compartment.png" alt="Fach Milchprodukte & Eier" width="240"> | <img src="screenshots/08-search.png" alt="Suche" width="240"> |
| Wie Figma «09»: nach Datum sortiert, «Frisch» oder Datum in Amber/Rot. Nach links wischen zeigt «Entfernen». | «Alle Artikel durchsuchen» über alle Lagerorte. |

| Entfernen |
|---|
| <img src="screenshots/23-remove-sheet.png" alt="Was ist damit passiert?" width="240"> |
| Wie Figma «10»: «Gegessen» oder «Weggeworfen» wählen, erst dann ist «Eintragen» aktiv (Nr. 13). |

## Einkauf per Foto (Nr. 1, 4, 10, 11, 16)

| Kamera | Prüfen (oben) | Prüfen (unten) |
|---|---|---|
| <img src="screenshots/09-camera.png" alt="Kamera" width="240"> | <img src="screenshots/10-review-top.png" alt="Prüfen oben" width="240"> | <img src="screenshots/11-review-bottom.png" alt="Prüfen unten" width="240"> |
| Im Browser ohne Kamera: «Zugriff erlauben» oder «Beispielfoto verwenden». | Wie Figma «04 · Prüfen»: ausgeblendete Nicht-Lebensmittel, «Datum scannen» für heikle Produkte mit «zu verbrauchen bis». Die Dauer-Anzeige gibt es nur im Entwicklungsmodus. | «Datum geschätzt» mit Hinweis «Du hast davon noch …», dann «Erkannt». |

| Artikel bearbeiten | Datum scannen | Datum gelesen |
|---|---|---|
| <img src="screenshots/12-edit-item.png" alt="Bearbeiten" width="240"> | <img src="screenshots/13-label.png" alt="Etikett" width="240"> | <img src="screenshots/14-label-result.png" alt="Datum gelesen" width="240"> |
| Karte antippen: korrigieren oder «Aus dem Einkauf entfernen» (Nr. 10). | Etikett-Scanner (Nr. 12), hier mit Beispielfoto. | Gelesenes Datum übernehmen ersetzt die Schätzung. |

## Manuell erfassen (Nr. 3)

| Formular | Kalender |
|---|---|
| <img src="screenshots/15-manual.png" alt="Manuell erfassen" width="240"> | <img src="screenshots/16-calendar.png" alt="Kalender" width="240"> |
| Wie Figma «06»: Kategorie «vorgeschlagen», «Mit KI schätzen», Warnung für heikle Kategorien. | Datum im Kalender wählen. |

## Einkauf per Sprache (Nr. 2, 9)

| Start | Ergebnis |
|---|---|
| <img src="screenshots/17-voice-start.png" alt="Sprechen" width="240"> | <img src="screenshots/18-voice-result.png" alt="Sprechen Ergebnis" width="240"> |
| Wie Figma «07 · Sprechen»: Frugio als Mikrofon, darunter «Oder schreiben …». | Schweizerdeutscher Beispielsatz; «Genannt» = gesagtes Datum, «Hinzufügen» speichert, «Bearbeiten» öffnet «Prüfen». |

## Rezepte (Nr. 7)

| Vorschläge | Rezept |
|---|---|
| <img src="screenshots/19-recipes.png" alt="Rezepte" width="240"> | <img src="screenshots/20-recipe.png" alt="Rezept" width="240"> |
| Wie Figma «12»: «Rettet …», Dauer, «Nutzt N deiner Artikel», «Fehlt: …». Fotos aus Figma bei passenden Gerichten (Suppe, Poulet-Pfanne), sonst die Topf-Illustration. | Wie Figma «13»: «In deiner Küche», «Du brauchst», Zubereitung; «Ich habe das gekocht» trägt die Artikel als gegessen aus. |

## Menü und Fehlerfall

| Menü | KI nicht erreichbar |
|---|---|
| <img src="screenshots/21-menu.png" alt="Menü" width="240"> | <img src="screenshots/22-ai-offline.png" alt="KI nicht erreichbar" width="240"> |
| Seitenmenü von rechts: Erinnerungszeit (Nr. 6), Schalter für Tests, Abmelden. Im Browser ist der Hintergrund grau statt durchsichtig, und Benachrichtigungen sind aus. | Mit «KI-Ausfall simulieren»: «Nochmals versuchen» oder «Manuell erfassen», die App stürzt nicht ab. |

## Noch nicht wie in Figma

- Rezeptfotos nur für Suppen und Poulet-/Pfannengerichte (Figma hat nur zwei), Portionen, Schwierigkeit, Filter
- Bewusst nicht gebaut (keine Anforderung): Einkaufsliste, Meine Bilanz, Familie, Einfrieren, Geöffnet, Verschenkt, «Warum?»
