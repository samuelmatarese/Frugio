# Supabase anbinden – Übergabe

Die App läuft vollständig mit einem **Mock-Backend** (Daten nur auf dem Handy) und einer **Mock-KI**. Supabase wird am Schluss angebunden, ohne Screens zu ändern: Die Screens kennen nur die Schnittstellen in `src/data/types.ts` und `src/services/ai/types.ts`.

## Was schon da ist

| Teil | Datei | Stand |
|---|---|---|
| Schnittstellen Login und Daten | `src/data/types.ts` (`AuthService`, `InventoryRepository`) | fertig |
| Mock-Backend | `src/data/mock/index.ts` | fertig, Vorlage für das Verhalten |
| Auswahl Mock / Supabase | `src/data/index.ts` (`EXPO_PUBLIC_BACKEND`) | Supabase-Zweig fehlt (`TODO(supabase)`) |
| KI-Client für die Edge Function | `src/services/ai/http.ts` | fertig, nicht gegen die echte Function getestet |
| Auswahl Mock-KI / echte KI | `src/services/ai/index.ts` (`EXPO_PUBLIC_AI`) | Login-JWT fehlt noch (`TODO(supabase)`) |
| Edge Function `ai` | `supabase/functions/ai/index.ts` | alle Aktionen geschrieben, **nicht getestet** |
| Tabellen und Row Level Security | `supabase/migrations/20261126000000_initial_schema.sql` | Entwurf, **nicht ausgeführt** |

## Schritte

1. **Supabase-Projekt** im Free Plan anlegen. In *Authentication → Providers → Email* die Bestätigung per E-Mail für den Prototyp ausschalten (sonst müssen Testpersonen erst ein Mail bestätigen).
2. **Migration ausführen:** `npx supabase link --project-ref <ref>`, dann `npx supabase db push`.
3. **Secrets setzen und Function deployen:**
   ```
   npx supabase secrets set SWISSAI_API_KEY=… SWISSAI_BASE_URL=https://api.inference.cscs.ch/v1 SWISSAI_MODEL=swiss-ai/Apertus-v1.5-8B
   npx supabase functions deploy ai
   ```
4. **`.env`** aus `.env.example` erstellen: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
5. **KI zuerst allein testen:** `EXPO_PUBLIC_AI=http` in `.env`, Rest bleibt Mock. Im Menü unter «Für Tests» muss «KI verbunden» mit dem Modellnamen stehen. Dann Kassenbon, Etikett, Sprache und Rezepte durchspielen.
6. **`supabase-js` hinzufügen** (MIT, gratis; unter «Entscheide» in `ROADMAP.md` eintragen) und `src/data/supabase/index.ts` schreiben:
   - `createSupabaseBackend(): Backend` mit `kind: 'supabase'`
   - `AuthService`: `signUp` mit `options.data.name` (der Trigger legt die Zeile in `users` an), `signIn` mit Passwort, `getCurrentUser` liest die Zeile aus `users`, `updateUser` schreibt `name` und `reminder_time`. Supabase-Fehler auf `AuthError`-Codes abbilden (`invalidCredentials`, `emailTaken`, `invalidEmail`, `weakPassword`, `unavailable`).
   - `InventoryRepository`: Spalten snake_case ↔ Felder camelCase umwandeln (`storage_location` ↔ `storageLocation`, `expiry_date/expiry_type/expiry_source` ↔ `expiry.{date,type,source}`). `savePurchase` legt zuerst den Einkauf mit `status: 'saved'` an, dann die Produkte mit `status: 'inStock'`.
   - Session in AsyncStorage speichern (`auth: { storage: AsyncStorage, persistSession: true }`); AsyncStorage ist schon installiert.
7. In `src/data/index.ts` den Supabase-Zweig aktivieren und in `src/services/ai/index.ts` das Login-JWT an `createHttpAiService` übergeben. Dann `EXPO_PUBLIC_BACKEND=supabase`.
8. **Demo-Konto anlegen:** `demo@frugio.ch` mit Passwort `frugio123` und dem Namen «Robin» registrieren. «Mit Apple / Google anmelden» auf dem Login meldet sich bewusst mit diesem Konto an (Platzhalter, kein echtes Apple- oder Google-Login).
9. **Abnahme Phase 1 erneut prüfen:** Zwei Konten anlegen, das zweite sieht die Produkte des ersten nicht.

## Wichtig

- Der KI-Schlüssel steht nie in `.env` der App und nie im Repository.
- Die Edge Function speichert und loggt keine Bilder oder Audios (Nr. 17). Bitte keine `console.log` mit dem Request-Body einbauen.
- Offene Punkte zur KI (Modelle, Kontingent, Audio-Format) stehen in `ROADMAP.md` unter «Offene Fragen».
