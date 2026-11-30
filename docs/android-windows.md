# Android-Build unter Windows schneller machen

## Warum es langsam ist

1. **Jeder `npm run android` baut die ganze App neu mit Gradle.** Dabei werden React Native und alle nativen Module (Kamera, Audio, Spracherkennung, Benachrichtigungen …) in Kotlin, Java und C++ kompiliert. Das dauert beim ersten Mal 10–20 Minuten, danach meist 1–5 Minuten.
2. **Windows Defender prüft jede Datei**, die Gradle, Metro und npm schreiben oder lesen (`node_modules`, `android/`, `~/.gradle`). Das ist unter Windows oft der grösste einzelne Faktor.
3. **Langsamer Emulator:** ohne Hardware-Beschleunigung oder mit einem ARM-Image läuft er stark gebremst; ein Kaltstart dauert ebenfalls lange.
4. **Erstes Bündeln mit Metro** nach dem Start, besonders mit leerem Cache.

## Was im Projekt schon eingestellt ist

- **Lokaler Build-Cache** (`buildCacheProvider` in `app.json`): Nach einem Build legt Expo das APK unter `.expo/build-cache/` ab. Hat sich am nativen Teil nichts geändert (gleicher Fingerprint: gleiche native Pakete, gleiche `app.json`), installiert der nächste `npm run android` dieses APK und überspringt Gradle ganz. Änderungen an JS/TS-Code ändern den Fingerprint nicht.
- **Plugin `plugins/withFastAndroidBuild.js`**: mehr Speicher für Gradle (4 GB), Gradle-Build-Cache, parallele Tasks, nur die Architekturen `arm64-v8a` und `x86_64` (Handys und Emulator). `expo run:android` baut im Debug ohnehin nur die Architektur des verbundenen Geräts.

## Täglicher Ablauf

- **Nur bei nativen Änderungen neu bauen** (neues Paket mit nativem Code, Änderung an `app.json` oder Plugins): `npm run android`.
- **Sonst nur Metro starten**: `npm start`, dann im Emulator die installierte Frugio-App öffnen (oder in Metro `a` drücken). Code-Änderungen kommen per Fast Refresh in Sekunden an.
- Den **Emulator laufen lassen**, statt ihn jedes Mal zu schliessen.

## Einmal auf dem Windows-Rechner einrichten

1. **Defender-Ausnahmen** (Windows-Sicherheit → Viren- & Bedrohungsschutz → Einstellungen verwalten → Ausschlüsse), als Ordner:
   - Projektordner (z. B. `C:\dev\frugio`)
   - `%USERPROFILE%\.gradle`
   - `%LOCALAPPDATA%\Android\Sdk`
   - `%USERPROFILE%\.android`
   - optional den Ordner von Android Studio und `%APPDATA%\npm-cache`
2. **Kurzer Projektpfad ohne Leerzeichen**, z. B. `C:\dev\frugio`, nicht im OneDrive-Ordner. Lange Pfade machen den C++-Build langsam oder brechen ihn ab, OneDrive synchronisiert jede Build-Datei mit.
3. **Emulator:** in Android Studio (Device Manager) ein Gerät mit **x86_64**-Systemabbild (Google APIs) anlegen, nicht ARM. Hardware-Beschleunigung prüfen: In «Windows-Features aktivieren» **Windows Hypervisor Platform** einschalten (oder den «Android Emulator hypervisor driver» im SDK Manager installieren). Unter *Advanced Settings* «Quick Boot» und *Graphics: Hardware* wählen, 4 GB RAM reichen.
4. **Genug RAM:** Gradle (4 GB), Emulator (2–4 GB), Android Studio und Metro zusammen brauchen 12–16 GB. Android Studio schliessen, wenn nur mit `npm run android` gebaut wird.

## Wenn etwas klemmt

- Nach einem Wechsel der Expo- oder React-Native-Version: `npx expo prebuild --platform android --clean`, dann `npm run android`.
- Metro-Cache leeren: `npx expo start --dev-client --clear`.
- Den Build-Cache von Expo umgehen: Ordner `.expo/build-cache/` löschen.
