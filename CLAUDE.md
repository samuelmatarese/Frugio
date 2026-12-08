# Frugio – Projektkontext für Claude Code

Frugio ist ein **Prototyp** einer Mobile-App (iOS und Android), die Lebensmittel im Haushalt mit ihren Ablaufdaten erfasst und rechtzeitig erinnert, damit weniger weggeworfen wird. Erfassen geht per Foto (Kassenbon oder Einkauf), per Sprache oder manuell. Eine KI liest die Produkte aus und schätzt Ablaufdaten.

Der Prototyp dient dazu, die Anforderungen mit echten Nutzenden zu testen. Er muss auf zwei Handys im Team zuverlässig vorführbar sein, nicht in einen App Store.

Die Phasen und Aufgaben stehen in `ROADMAP.md`. Arbeite immer nur an der Phase, die dort als nächste offen ist.

## Arbeitsweise

- Lies vor jeder Phase `ROADMAP.md` und die betroffenen Anforderungen (Nr. in der Tabelle unten).
- Plane zuerst, schreibe dann Code. Zeige den Plan, bevor du mehr als 5 Dateien änderst.
- **Prototyp heisst:** funktionierende Abläufe vor Vollständigkeit. Kein CI, keine Store-Vorbereitung, keine Optimierung auf Vorrat. Unit-Tests nur für die Fachlogik in `src/domain/`.
- Eine Phase ist fertig, wenn ihre Abnahme auf einem echten Handy klappt und `npm run lint`, `npm run typecheck` und `npm test` ohne Fehler laufen.
- Hake erledigte Aufgaben in `ROADMAP.md` ab (`- [x]`) und committe pro Aufgabe, Commit-Nachricht auf Englisch (`feat(phase-N): add receipt capture`).
- Erfinde keine Anforderungen. Unklares unter «Offene Fragen» in `ROADMAP.md` notieren und nachfragen.
- Annahmen im Code mit `// ASSUMPTION:` markieren.

## Sprache

- **Code auf Englisch:** Bezeichner (Variablen, Funktionen, Typen, Dateien, Ordner, Routen), Kommentare, Datenbanktabellen und -spalten, Commit-Nachrichten, Prompts an die KI.
- **Oberfläche auf Deutsch** (Schweizer Schreibweise, «ss» statt «ß»): alle sichtbaren Texte stehen in `src/strings/de.ts`, nie direkt in Komponenten.
- **Projektdokumente** (`CLAUDE.md`, `ROADMAP.md`, `docs/`) bleiben auf Deutsch, damit das ganze Team sie lesen kann.
- Fachbegriffe immer nach dem Glossar unten übersetzen, nie frei.

## Drittsysteme: nur kostenlos oder bereits vorhanden

Jedes Drittsystem muss ohne zusätzliche Kosten nutzbar sein und seine Nutzungsbedingungen müssen den Einsatz mit Testpersonen in der Schweiz erlauben. Füge keine neue Bibliothek oder API hinzu, ohne diese zwei Punkte in `ROADMAP.md` unter «Entscheide» festzuhalten.

**Nicht verwenden:** kostenpflichtige KI-APIs (Claude API, OpenAI usw.) und die Gratis-Stufe der Gemini-API. Deren Nutzungsbedingungen verlangen für Apps mit Nutzenden in der Schweiz, der EU oder Grossbritannien die bezahlte Stufe.

| Bereich | Wahl | Kosten | Anforderung |
|---|---|---|---|
| App | Expo (React Native) mit TypeScript, Expo Router, **Development Build** (nicht Expo Go), lokal gebaut mit Xcode und Android Studio | gratis | Nr. 18 |
| Login, Datenbank, KI-Proxy | Supabase, Free Plan: Auth, Postgres, Edge Functions | gratis; Projekt pausiert nach einer Woche ohne Aktivität, dann im Dashboard wieder starten | Nr. 15 |
| KI (Bild, Text, evtl. Audio) | **CSCS Inference API (Swiss AI)**, Hochschulzugang, OpenAI-kompatibel, Modelle der Familie Apertus 1.5 (Eingabe: Text, Bild, Audio). Startmodell `swiss-ai/Apertus-v1.5-8B`, bei schlechter Qualität `swiss-ai/Apertus-v1.5-70B` | Hochschulzugang, keine Zusatzkosten | Nr. 1, 4, 5, 7, 8 |
| Spracherkennung | Variante A: Audio direkt an Apertus. Variante B: Spracherkennung des Handys über `expo-speech-recognition` mit `de-CH`. Beide in Phase 5 vergleichen | gratis bzw. vorhandener Schlüssel | Nr. 2, 9 |
| Erinnerungen | `expo-notifications`, lokal geplant | gratis | Nr. 6 |
| Tests | Jest | gratis | |

Der Schlüssel ist ein **Hochschulzugang zur CSCS Inference API** (Swiss AI). Basis-URL: `https://api.inference.cscs.ch/v1`, Authentifizierung mit `Authorization: Bearer <Schlüssel>`, Chat über `/v1/chat/completions` (OpenAI-Format). Es gelten die Nutzungsregeln von CSCS; pro Schlüssel kann ein Token-Kontingent gesetzt sein, und der Dienst kann zeitweise unterbrochen sein. In Phase 0 mit `GET /v1/models` prüfen, welche Modelle der Schlüssel nutzen darf, und das Ergebnis in `ROADMAP.md` unter «Entscheide» eintragen.

## Architektur

```
Handy (Expo-App)                          Supabase (Free Plan)
 ├─ Kamera: Kassenbon, Einkauf ─────────► Edge Function «ai» (hält den API-Schlüssel)
 ├─ Mikrofon ────────────────────────────►   ├─ recognizeProducts Bild oder Text → Produkte (JSON)
 ├─ Prüfübersicht, Inventar, Erinnerungen    ├─ estimateExpiry    Produkt → Datum
 └─ Login, Datenbank ◄──────────────────────  ├─ suggestRecipes    Produkte → Rezepte
                                             └─ transcribe        Audio → Text (Variante A)
                                                    │
                                                    ▼
                                         CSCS Inference API (Apertus 1.5)
```

- **Der API-Schlüssel steht nie in der App** und nie im Repository. Er liegt nur als Secret in der Supabase Edge Function (`supabase secrets set SWISSAI_API_KEY=…`, `SWISSAI_BASE_URL=https://api.inference.cscs.ch/v1`, `SWISSAI_MODEL=swiss-ai/Apertus-v1.5-8B`).
- Die Edge Function nimmt Bild oder Audio als Base64 entgegen, leitet sie an die API weiter und speichert sie nirgends.
- Ist die KI nicht erreichbar, zeigt die App das klar an und bietet «Manuell erfassen» an. Der Prototyp stürzt nie ab, weil die KI fehlt.

## Regeln

- **Fotos und Sprachaufnahmen werden nach der Auswertung gelöscht** (Nr. 17): lokale Datei in einem `finally`-Block löschen, auch bei Fehlern. Die Edge Function schreibt sie weder in den Storage noch in Logs.
- **KI-Ergebnisse sind Vorschläge.** Erkannte Produkte landen immer zuerst in der Prüfübersicht (Nr. 10). Geschätzte Daten sind als «Schätzung» markiert.
- **Heikle Lebensmittel** (Fleisch, Fisch, Milchprodukte, Fertiggerichte) werden per fester Regel aus der Kategorie bestimmt, nie durch die KI (Nr. 11).
- **Datumsbegriffe** in der Oberfläche: «zu verbrauchen bis» und «mindestens haltbar bis» (LIV, Art. 13).
- Für Tests nur eigene, anonymisierte Kassenbons; keine Daten echter Testpersonen ins Repository.

## Anforderungen

| Nr. | Beschreibung | Prio | Art |
|---|---|---|---|
| 1 | Einkauf per Foto (PNG, JPEG) erfassen | 1 | Funktional |
| 2 | Einkauf per Sprache erfassen | 1 | Funktional |
| 3 | Einkauf manuell erfassen | 1 | Funktional |
| 4 | KI liest die Produkte aus dem erfassten Einkauf aus | 1 | Funktional |
| 5 | KI schätzt die Ablaufdaten der erfassten Produkte | 2 | Funktional |
| 6 | Tägliche Erinnerung, was bald abläuft | 2 | Funktional |
| 7 | Rezeptvorschläge für bald ablaufende Lebensmittel | 3 | Funktional |
| 8 | Kassenbons von Coop, Migros und Denner werden korrekt ausgelesen | 1 | Qualität |
| 9 | Einkauf kann auf Schweizerdeutsch erfasst werden | 1 | Qualität |
| 10 | Erkannte Produkte werden vor dem Speichern angezeigt und können korrigiert, ergänzt oder gelöscht werden | 1 | Funktional |
| 11 | Heikle Lebensmittel werden markiert, die App fordert zur Prüfung des Datums auf | 1 | Funktional |
| 12 | ~~Ablaufdatum kann vom Etikett abfotografiert werden und ersetzt die Schätzung~~ – entfällt (Entscheid 2026-12-07): das Datum wird getippt oder gesagt | 2 | Funktional |
| 13 | Produkt kann als gegessen oder weggeworfen deklariert werden | 1 | Funktional |
| 14 | Produkte sind nach Lagerort geordnet | 2 | Funktional |
| 15 | Nutzer können sich einloggen | 1 | Funktional |
| 16 | Einkauf per Foto erfassen dauert unter 30 Sekunden | 1 | Qualität |
| 17 | Fotos und Sprachaufnahmen werden nach der Auswertung gelöscht | 1 | Randbedingung |
| 18 | Die App läuft auf iOS und Android | 1 | Randbedingung |

## Glossar (Klassendiagramm → Code)

| Klassendiagramm (Deutsch) | Code (Englisch) |
|---|---|
| Nutzer | `User` |
| Inventar | `Inventory` |
| Einkauf, FotoEinkauf, SprachEinkauf, ManuellerEinkauf | `Purchase` mit `captureMethod: 'photo' \| 'voice' \| 'manual'` |
| Produkt | `Product` |
| Ablaufdatum | `ExpiryDate` |
| Datumsart: zu verbrauchen bis / mindestens haltbar bis | `DateType`: `'useBy'` / `'bestBefore'` |
| DatumQuelle: Schätzung / Etikett / Manuell | `DateSource`: `'estimate'` / `'label'` (nur Altdaten) / `'manual'` |
| Kategorie | `Category` |
| Lagerort: Kühlschrank / Tiefkühler / Vorrat | `StorageLocation`: `'fridge'` / `'freezer'` / `'pantry'` |
| ProduktStatus: ImVorrat / Gegessen / Weggeworfen / Verschenkt | `ProductStatus`: `'inStock'` / `'eaten'` / `'discarded'` / `'givenAway'` |
| Grund (Warum weggeworfen?): Abgelaufen / Früher verdorben / Zu viel gekauft / Schmeckt nicht | `DiscardReason`: `'expired'` / `'spoiledEarly'` / `'boughtTooMuch'` / `'dislike'` |
| EinkaufStatus: InPrüfung / Gespeichert | `PurchaseStatus`: `'inReview'` / `'saved'` |
| Händler | `Retailer` |
| Erinnerung | `Reminder` |
| Rezept | `Recipe` |
| KIDienst | `AiService` |
| heikles Lebensmittel, `istHeikel()` | critical item, `isCritical()` |
| Prüfübersicht | review screen (`capture/review.tsx`) |

## Fachmodell

```ts
type StorageLocation = 'fridge' | 'freezer' | 'pantry';
type Category = 'meat' | 'fish' | 'dairy' | 'readyMeals' | 'vegetables' | 'fruit' | 'sauces' | 'drinks' | 'other';
type ProductStatus = 'inStock' | 'eaten' | 'discarded' | 'givenAway';
type DiscardReason = 'expired' | 'spoiledEarly' | 'boughtTooMuch' | 'dislike';
type DateSource = 'estimate' | 'label' | 'manual';
type DateType = 'useBy' | 'bestBefore';
type PurchaseStatus = 'inReview' | 'saved';
type CaptureMethod = 'photo' | 'voice' | 'manual';
type Retailer = 'coop' | 'migros' | 'denner' | 'other';

interface User { id: string; name: string; email: string; reminderTime: string /* "18:00" */ }
interface ExpiryDate { date: string /* ISO */; type: DateType; source: DateSource }
interface Product {
  id: string; userId: string; purchaseId: string | null;
  name: string; quantity: number; category: Category; storageLocation: StorageLocation;
  status: ProductStatus; expiry: ExpiryDate;
  discardReason?: DiscardReason | null; // only for 'discarded'
}
interface Purchase { id: string; userId: string; date: string; captureMethod: CaptureMethod; status: PurchaseStatus; retailer?: Retailer }
interface Recipe { title: string; durationMinutes: number; instructions: string; productIds: string[]; missingIngredients: string[] }

const CRITICAL_CATEGORIES: Category[] = ['meat', 'fish', 'dairy', 'readyMeals'];
const isCritical = (p: Pick<Product, 'category'>) => CRITICAL_CATEGORIES.includes(p.category);

type RecognizedProduct = Pick<Product, 'name' | 'quantity' | 'category' | 'storageLocation'>;

// App-side client for the «ai» edge function
interface AiService {
  recognizeProducts(input: { imageBase64: string; format: 'png' | 'jpeg' } | { text: string }): Promise<{
    imageType?: 'receipt' | 'groceries'; retailer?: Retailer; products: RecognizedProduct[];
  }>;
  estimateExpiry(products: RecognizedProduct[], purchaseDate: string): Promise<ExpiryDate[]>;
  suggestRecipes(products: Product[]): Promise<Recipe[]>;
  transcribe(audioBase64: string): Promise<string>;
}
```

## Ordnerstruktur

```
app/                       Screens (Expo Router)
  (auth)/login.tsx
  (tabs)/index.tsx         Home: use soon
  (tabs)/inventory.tsx     by storage location
  (tabs)/recipes.tsx
  capture/photo.tsx
  capture/voice.tsx
  capture/manual.tsx
  capture/review.tsx       review screen (Nr. 10)
src/
  domain/                  types, isCritical, pure logic (tested)
  data/                    Supabase access
  data/mock/               mock backend (data on the phone) until Supabase is connected
  services/                ai client (http + mock), speech, notifications, media
  state/                   app state (session, inventory) and review draft
  components/
  theme/                   design tokens from Figma
  strings/de.ts            all visible UI texts (German)
supabase/
  migrations/              tables users, purchases, products
  functions/ai/            edge function with prompts and response schemas
testdata/receipts/         own, anonymised receipt photos + expected list per receipt
```

## Befehle

```
npm run ios / npm run android   Development Build starten
npm run web                     Screens mit Mocks im Browser ansehen (ohne Kamera, Sprache, Erinnerung)
npx supabase functions serve ai Edge Function lokal testen
npm run lint
npm run typecheck
npm test
npm run test:receipts           Erkennungsrate auf testdata/receipts messen (ruft die echte API auf)
```
