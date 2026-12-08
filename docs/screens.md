# Frugio – aktueller Stand der Screens

Stand: 07.12.2026. Alle Bilder sind im Browser in Handygrösse (390 × 844) aufgenommen, mit `npm run web`, dem Demo-Konto (`demo@frugio.ch`) sowie Mock-Backend und Mock-KI.

**Grenzen der Bilder:** Im Browser gibt es keine Kamera, kein Mikrofon und keine Benachrichtigungen. Die Kamera-Screens zeigen deshalb den Zustand «Zugriff erlauben», erfasst wird mit «Beispielfoto verwenden». Auf dem Handy erscheint dort das Kamerabild. Ob Schrift, Abstände und Tastatur auf iPhone und Android gleich aussehen, ist noch nicht geprüft.

## Einloggen und Home

| Login | Home | Artikel antippen |
|---|---|---|
| <img src="screenshots/01-login.png" alt="Login" width="240"> | <img src="screenshots/02-home.png" alt="Home" width="240"> | <img src="screenshots/03-product-sheet.png" alt="Produkt-Detail" width="240"> |
| E-Mail und Passwort (Nr. 15). Der Hinweis zum Demo-Konto erscheint nur mit dem Mock. | Wie Figma «02»: «Bald verbrauchen» (nächste 3 Tage), beim ersten Artikel direkt «Gegessen» / «Weggeworfen» (Nr. 13), darunter eine Rezeptidee. | Ruhiger als Figma «11» ursprünglich: Bild, Name, darunter Kategorie · Lagerort · Menge; eine Datumskarte mit Datumsart, Quelle und Status-Pille in der Farbe der Dringlichkeit; «Bearbeiten» (auch fürs Datum) und «Entfernen» nebeneinander. |

## Vorrat nach Lagerort (Nr. 14)

| Kühlschrank |
|---|
| <img src="screenshots/04-fridge.png" alt="Kühlschrank" width="240"> |
| Wie Figma «08 · Kühlschrank»: Fächer pro Kategorie, Status wie «1 heute» oder «1 in 2 Tagen». «Tiefkühler» und «Vorrat» sind sichtbar, aber ausgegraut (noch kein Figma-Design). |

| Ein Fach | Suche |
|---|---|
| <img src="screenshots/07-compartment.png" alt="Fach Milchprodukte & Eier" width="240"> | <img src="screenshots/08-search.png" alt="Suche" width="240"> |
| Wie Figma «09»: nach Datum sortiert, «Frisch» oder Datum in Amber/Rot. Nach links wischen zeigt «Entfernen». | «Alle Artikel durchsuchen» über alle Lagerorte. |

| Entfernen |
|---|
| <img src="screenshots/23-remove-sheet.png" alt="Was ist damit passiert?" width="240"> |
| Wie Figma «10»: «Gegessen», «Weggeworfen» oder «Verschenkt» wählen, erst dann ist «Eintragen» aktiv (Nr. 13). Bei «Weggeworfen» erscheint «Warum?» (optional) als Raster mit vier gleich breiten Gründen; nochmals antippen hebt die Wahl auf. |

## Einkauf per Foto (Nr. 1, 4, 10, 11, 16)

| Kamera | Prüfen (Daten fehlen) | Prüfen (alles geprüft) |
|---|---|---|
| <img src="screenshots/09-camera.png" alt="Kamera" width="240"> | <img src="screenshots/10-review-top.png" alt="Prüfen, Daten fehlen" width="240"> | <img src="screenshots/11-review-bottom.png" alt="Prüfen, alles geprüft" width="240"> |
| Im Browser ohne Kamera: «Zugriff erlauben» oder «Beispielfoto verwenden». Easter Egg: zeigt das Foto vor allem ein Gesicht, kommt statt «Prüfen» die Karte «1× Mensch erkannt» (Entscheid 2026-12-07). | Vereinfacht gegenüber Figma «04 · Prüfen» (Entscheid 2026-12-07): ein Banner nennt die fehlenden Daten, heikle Artikel zuoberst mit amberfarbener Datums-Pille, «Noch … zu Hause» unter dem Namen. Der Button führt durch die offenen Daten. Die Dauer-Anzeige gibt es nur im Entwicklungsmodus. | Banner grün, geprüfte Daten mit ✓; erst jetzt «6 Artikel hinzufügen». Übrige Schätzungen bleiben markiert. |

| Artikel bearbeiten | Datum eingeben | Datum übernommen |
|---|---|---|
| <img src="screenshots/12-edit-item.png" alt="Bearbeiten" width="240"> | <img src="screenshots/13-date-input.png" alt="Datum eingeben" width="240"> | <img src="screenshots/14-date-entered.png" alt="Datum übernommen" width="240"> |
| Zeile antippen: korrigieren oder «Aus dem Einkauf entfernen» (Nr. 10). | Datum im Kalender antippen, von der Packung tippen oder per Mikrofon sagen (z. B. «bis Friitig»), keine Kamera. «1 von 3» zeigt den Fortschritt. | «Übernehmen und weiter» springt zum nächsten offenen Datum; das eingegebene Datum ersetzt die Schätzung. |

## Manuell erfassen (Nr. 3)

| Formular |
|---|
| <img src="screenshots/15-manual.png" alt="Manuell erfassen" width="240"> |
| Ruhiger als Figma «06» (Entscheid 2026-12-07): Produkt oben, darunter eine Liste mit Kategorie («vorgeschlagen»), Lagerort und Menge; antippen öffnet die Auswahl. «Haltbarkeit» öffnet dieselbe Datumseingabe wie in «Prüfen». Warnung für heikle Kategorien und «Jetzt mit KI schätzen» als kurze Textzeilen. |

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
- Bewusst nicht gebaut (keine Anforderung): Einkaufsliste, Meine Bilanz, Familie, Einfrieren, Geöffnet, «Auf die Einkaufsliste setzen»
