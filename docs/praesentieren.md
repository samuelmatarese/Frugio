# Frugio präsentieren

Anleitung für die Vortragenden: wie die Präsentation (https://samuelmatarese.github.io/Frugio/) geführt wird, welche Hilfen sie bietet und wozu sie da sind. Technische Details stehen in `showcase/README.md`.

**Grundidee:** Der Beamer zeigt nur die Präsentation. Gesteuert wird alles aus der **Notizenansicht** auf dem Laptop: Dort stehen die Notizen, die Stoppuhr, das Menü zum Springen, die Reserve-Folien und die bedienbare Kopie des Prototyps. Das Publikum sieht nie ein Menü, eine Liste oder einen Mauszeiger, den es nicht sehen soll.

Die Notizen öffnet `N` in der Präsentation als eigenes Fenster. Die beiden Fenster sind verbunden: Was in den Notizen passiert, passiert auch auf der Leinwand.

## Kurzübersicht der Tasten

| Taste | Präsentation | Notizen |
|---|---|---|
| `→` `↓` Leertaste `Bild↓` | weiter | weiter |
| `←` `↑` `Bild↑` | zurück | zurück |
| `B` oder `.` | Leinwand schwarz | Leinwand schwarz |
| `M` | – | Menü mit allen Folien |
| `Z` | – | zurück an die Stelle vor einem Sprung |
| `I` | Bedienmodus des Prototyps | Bedienmodus des Prototyps |
| `P` | Leistungsanzeige (Profiler) | Prototyp ein- oder ausklappen |
| `R` | – | Zurücksetzen (neuer Durchgang) |
| `F` | Vollbild | – |
| `N` | Notizen öffnen | – |

## 1. Folien springen über die Notizenansicht

**Wozu:** Bei Fragen will man schnell zu einer früheren Folie, ohne vor dem Publikum durch alle Folien zu blättern.

- **Notiz anklicken:** Alle Notizen stehen untereinander, die aktuelle leuchtet. Ein Klick auf eine blasse Notiz springt direkt zu dieser Folie und diesem Schritt.
- **Menü:** `M` oder der Knopf «Folien» öffnet eine Übersicht aller Kapitel mit Vorschaubild, Nummer und ihren Schritten (die runden Zahlen). Ein Klick springt dorthin, `Esc` schliesst das Menü.
- **Zurück in den Vortrag:** Nach einem Sprung nach hinten erscheint unten «↩ Zurück zu …» (oder `Z`). Das führt genau an die Stelle zurück, an der man vor der Frage war. Blättert man selbst wieder bis dorthin, verschwindet der Knopf.

## 2. Reserve-Folien (Backup-Folien)

**Wozu:** Folien für erwartbare Fragen (z. B. «Warum so viele Funktionen?»), die im normalen Vortrag nicht vorkommen sollen. Sie sollen sofort bereitstehen, wenn die Fragerunde beginnt, aber während des Vortrags nicht versehentlich auf der Leinwand landen.

- **Nur über die Notizen erreichbar.** Blättern in der Präsentation endet bei «Ende», auch mit `Ende`/`End` oder dem Presenter. Die Reserve-Folien zählen nicht in der Foliennummer («13 / 13») und nicht in der Fortschrittsleiste, und sie fehlen im PDF.
- **Gesperrt bis zum Schluss.** Während des Vortrags zeigt das Menü sie nur als gesperrte Kachel.
- **Automatisch frei auf der letzten Folie.** Sobald «Ende» erreicht ist, erscheint in den Notizen über der Fusszeile das Feld «Reserve-Folien für Fragen». Ein Klick zeigt die Folie auf der Leinwand. So ist man für die Fragen bereit, ohne etwas suchen zu müssen. Die Notiz der Reserve-Folie enthält die Antwort zum Vorlesen.
- **Bleiben frei bis zum Zurücksetzen.** Springt man für eine Frage zu einer alten Folie, bleiben die Reserve-Folien trotzdem erreichbar: Der grüne Knopf «Reserve» oben in den Notizen blendet das Feld auf jeder Folie wieder ein, «Ausblenden» blendet es aus. Auf einer Reserve-Folie führt «↩ Zur Schlussfolie» zurück zu «Ende».
- **Notfall: vorher freischalten.** Kommt eine passende Frage mitten im Vortrag: Menü öffnen (`M`), in der gesperrten Kachel «Gedrückt halten» rund 1,5 Sekunden lang gedrückt halten. Ein kurzer Klick tut nichts; das verhindert ein versehentliches Öffnen.
- **Wieder gesperrt** werden sie erst mit «Zurücksetzen» (`R`). Steht dabei gerade eine Reserve-Folie auf der Leinwand, springt die Präsentation zuerst zu «Ende».

Neue Reserve-Folien: ein Kapitel mit `backup: true` in `showcase/app.js` und eine passende `section` in `showcase/index.html`. Sie erscheinen im Menü als R1, R2 usw.

## 3. Den Prototyp aus den Notizen bedienen

**Wozu:** Im Kapitel «Prototyp» läuft auf dem 3D-Handy die echte App (Web-Version mit Beispieldaten). Sie soll live gezeigt werden, ohne dass man auf der Leinwand mit der Maus hantiert oder dem Publikum den Rücken zukehrt.

- **Zwei Kopien, gespiegelt.** Im Kapitel «Prototyp» erscheint rechts in den Notizen eine zweite Kopie der App in derselben Grösse wie auf dem Handy. Was man dort antippt, scrollt oder eintippt, passiert gleichzeitig auf dem 3D-Handy, und umgekehrt.
- **Zeiger für das Publikum.** Über dem 3D-Handy zeigt ein grüner Ring, wo gerade gezeigt und getippt wird. So sieht das Publikum, was die vortragende Person macht.
- **Bedienmodus (`I`):** «Bedienmodus» in den Notizen, `I` oder «App bedienen» auf der Folie. Dann wirken Scrollen und Pfeiltasten nur auf die App, die Folien bleiben stehen und die Kamera hält still. `I` oder `Esc` beendet ihn. Ohne Bedienmodus blättern die Pfeiltasten weiter, auch wenn der Fokus in der App ist.
- **Jeder Schritt öffnet einen Screen** (Home, Kühlschrank, Prüfen, Sprechen, Rezepte). Man kann also auch nur blättern und die passenden Screens zeigen.
- **Vorgeladen.** Beide Kopien starten schon beim Laden der Präsentation (Ladeschritt «Starting the live prototype»), damit beim Kapitel «Prototyp» nichts ruckelt. Jede Kopie beginnt mit frischen Beispieldaten, nichts bleibt gespeichert.
- Funktioniert nur, wo Präsentation und App unter derselben Adresse liegen (GitHub Pages). Sonst zeigt das Handy Screenshots.

## 4. Presenter (Klicker) und schwarze Leinwand

**Wozu:** Mit einem Presenter frei im Raum stehen, und die Aufmerksamkeit bei einer Diskussion vom Bild weg zu den Personen holen können.

- **Blättern:** Die üblichen Presenter-Tasten (`Bild↓`/`Bild↑`) blättern weiter und zurück, im Präsentations- wie im Notizenfenster.
- **Schwarze Leinwand:** Viele Presenter haben eine eigene Taste «Bildschirm schwarz» (sie sendet `B` oder `.`, die übliche Taste dafür in Präsentationsprogrammen). Darum reagiert auch diese Präsentation darauf und macht die Leinwand schwarz. Die Notizen zeigen dann ein Hinweisschild. Jede weitere Taste holt das Bild zurück, **ohne** weiterzublättern; man verliert also nie die Stelle.
- **Wozu schwarz?** Ohne Bild schaut das Publikum zu den Vortragenden statt auf die Folie. Das passt zum Beispiel:
  - bei Fragen und Diskussionen, damit man sich gegenseitig zuhört statt zu lesen;
  - bei einer Geschichte oder einem persönlichen Punkt, der nicht mit Text oder der bewegten Küche im Hintergrund konkurrieren soll;
  - bei einer Frage zu etwas, das nicht auf der aktuellen Folie ist: schwarz, antworten, Bild zurück, ohne eine unpassende Folie stehen zu lassen;
  - bei Pausen oder Pannen (Wechsel der vortragenden Person, Technik prüfen), damit kein eingefrorenes Bild ablenkt.
- **Start-Taste:** Die Taste, die bei vielen Presentern `F5` sendet, schaltet ins Vollbild, statt die Seite neu zu laden. Ein versehentlicher Druck setzt also nichts zurück.

## 5. Zeit im Blick, ohne Druck

**Wozu:** Orientierung, ob man im Plan ist, ohne dass eine Uhr hektisch macht.

- **Stoppuhr** oben rechts in den Notizen. Sie startet mit dem ersten Blättern per Taste, nicht beim Öffnen.
- **Plan pro Kapitel:** Über jeder Notiz steht die geplante Dauer und bis wann das Kapitel fertig sein sollte (z. B. «ca. 0:30 · bis 15:00»).
- **Ruhiger Hinweis unter der Stoppuhr:** Solange man weniger als eine Minute vom Plan abweicht, steht dort nichts. Ist man voraus, steht dezent grün «1:20 Luft». Ist man hinten, steht in grau «2 Min. über Plan». Bewusst keine roten Farben, kein Blinken, kein Countdown.
- **Mehrere Vortragende:** Jede Person hat eine Farbe; ihre Notizen, die Kopfzeile und das Menü tragen sie. Kurz vor einer Übergabe erscheint am Ende der Notiz «Übergabe an …» mit einem pulsierenden Punkt.
- **Vor jedem Durchgang «Zurücksetzen» (`R`):** Stoppuhr auf null und Reserve-Folien wieder gesperrt.

## 6. Wenn etwas schiefgeht

- **Falsch gesprungen:** «↩ Zurück zu …» oder `Z` (siehe oben).
- **Die beiden App-Kopien laufen auseinander** (z. B. nach einer Animation): «Neu starten» über der App in den Notizen startet beide frisch.
- **Die App in den Notizen ist im Weg:** «Zuklappen» oder `P` klappt sie zu einer schmalen Leiste. Sie läuft unsichtbar weiter und bleibt gespiegelt; der Bedienmodus klappt sie automatisch wieder auf.
- **Kein eigenes Notizenfenster möglich:** `Shift+N` blendet die Notizen in der Präsentation selbst ein.
- **Farben am Beamer zu dunkel oder flau:** In der Präsentation `P` (Leistungsanzeige), dann `G` wechselt zwischen Farbeinstellungen für den Beamer: «Beamer, abgedunkelter Raum», «Beamer, heller Raum», «schwacher Beamer, grosse Leinwand» und wieder normal.
- **Laptop zu langsam:** Die Qualitätsstufe wählt die Seite beim Laden selbst. Fest einstellen lässt sie sich mit `?q=medium` oder `?q=low` am Ende der Adresse.
- **Präsentation läuft gar nicht** (kein Internet, Beamer-PC ohne WebGL): Im Release «presentation» des Repos (https://github.com/samuelmatarese/Frugio/releases/tag/presentation) liegen das PDF der Folien (`Frugio-Praesentation.pdf`), das PDF mit Notizen (`Frugio-Praesentation-Notizen.pdf`) und eine Offline-Version (`Frugio-Praesentation-offline.zip`).
