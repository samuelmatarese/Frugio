// Supabase edge function «ai»: proxy to the CSCS Inference API (Swiss AI, Apertus).
// The API key is only available here as a secret. Request bodies (images, audio) are never
// stored or logged (Nr. 17): log only action names and status codes.
//
// NOT YET TESTED against the real API (mock-first decision, see ROADMAP.md). Prompts and
// timeouts are first drafts; check them with `npm run check-models` and test receipts.

import { z } from 'npm:zod@4';

const BASE_URL = Deno.env.get('SWISSAI_BASE_URL') ?? 'https://api.inference.cscs.ch/v1';
const API_KEY = Deno.env.get('SWISSAI_API_KEY');
const MODEL = Deno.env.get('SWISSAI_MODEL') ?? 'swiss-ai/Apertus-v1.5-8B';

// ASSUMPTION: timeouts per action; recognizeProducts must leave room for the 30 s limit (Nr. 16).
const TIMEOUT_MS = {
  status: 15_000,
  recognizeProducts: 22_000,
  estimateExpiry: 18_000,
  readLabel: 18_000,
  suggestRecipes: 35_000,
  transcribe: 25_000,
} as const;

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: unknown };

class InvalidAnswer extends Error {}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

async function chat(messages: ChatMessage[], maxTokens: number, timeoutMs: number) {
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0 }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`upstream ${response.status}`);
  }
  const data = await response.json();
  return {
    model: String(data.model ?? MODEL),
    content: String(data.choices?.[0]?.message?.content ?? ''),
  };
}

/** Takes the first JSON object from the answer (models sometimes wrap it in text or ```json). */
function parseJsonAnswer<T>(content: string, schema: z.ZodType<T>): T {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start < 0 || end <= start) throw new InvalidAnswer('no json');
  let raw: unknown;
  try {
    raw = JSON.parse(content.slice(start, end + 1));
  } catch {
    throw new InvalidAnswer('json parse');
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw new InvalidAnswer('schema');
  return result.data;
}

const image = (base64: string, format: 'png' | 'jpeg') => ({
  type: 'image_url',
  image_url: { url: `data:image/${format};base64,${base64}` },
});

// ---------- Schemas (same shape as src/domain/types.ts) ----------

const Category = z.enum(['meat', 'fish', 'dairy', 'readyMeals', 'vegetables', 'fruit', 'sauces', 'drinks', 'other']);
const StorageLocation = z.enum(['fridge', 'freezer', 'pantry']);
const DateType = z.enum(['useBy', 'bestBefore']);
const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const RecognizedProduct = z.object({
  name: z.string().min(1).max(80),
  quantity: z.number().int().min(1).max(99).catch(1),
  category: Category.catch('other'),
  storageLocation: StorageLocation.catch('pantry'),
});

const RecognitionAnswer = z.object({
  imageType: z.enum(['receipt', 'groceries']).optional(),
  retailer: z.enum(['coop', 'migros', 'denner', 'other']).optional(),
  products: z.array(RecognizedProduct).max(60),
  statedExpiry: z.array(z.object({ index: z.number().int().min(0), date: IsoDate, type: DateType })).optional(),
  ignoredItems: z.array(z.string().max(40)).max(20).optional(),
});

const ProductsInput = z.array(RecognizedProduct.pick({ name: true, quantity: true, category: true, storageLocation: true })).max(60);

// ---------- Prompts (English, see CLAUDE.md) ----------

const PRODUCT_RULES = `
Return only JSON. Each product: {"name": string, "quantity": integer, "category": one of
"meat","fish","dairy","readyMeals","vegetables","fruit","sauces","drinks","other", "storageLocation": one of "fridge","freezer","pantry"}.
- Write product names in full German as a shopper would say them (e.g. "Rindshackfleisch 500 g", not "RINDSHACK 500G").
- Swiss receipt abbreviations: "M-Budget", "Prix Garantie", "Naturaplan", "Bio", "Fr." are brands or prices, not products.
  Common short forms: "Vollm." = Vollmilch, "Joghurt nat." = Joghurt nature, "Rüebli" = Karotten, "Poulet" = chicken (meat).
- Include only food and drinks. Leave out bags (Tragtasche, Sack), cleaning products, cosmetics, deposit (Depot),
  discounts (Rabatt, Aktion), loyalty points (Cumulus, Supercard), totals and payment lines.
- If a line appears several times or has a quantity like "2 x", sum it up in "quantity".
- Eggs and cheese are "dairy". Ketchup, mustard, pesto, dressings are "sauces". Water, juice, soft drinks, beer, wine are "drinks".
  Bread, pasta, rice and everything else are "other".
- storageLocation: where the item is usually kept at home after shopping (frozen goods → "freezer").`;

const recognizeImagePrompt = `You read a photo from a Swiss supermarket: either a receipt from Coop, Migros, Denner or
another shop, or a photo of groceries on a table. Answer with
{"imageType": "receipt" | "groceries", "retailer": "coop" | "migros" | "denner" | "other", "products": [...],
"ignoredItems": [short German names of the non-food items you left out, e.g. "Abwaschmittel", "Tragtasche";
not discounts, deposit, totals or payment lines]}.
For a photo of groceries, set "retailer" to "other". ${PRODUCT_RULES}`;

const recognizeTextPrompt = (todayIso: string) => `You get a sentence in which a person in Switzerland lists what they bought,
in Standard German or Swiss German dialect (e.g. "Ich ha Milch, zwöi Öpfel und Hackfleisch kauft").
Answer with {"products": [...], "statedExpiry": [...]}. ${PRODUCT_RULES}
- Translate dialect to Standard German names (Öpfel → Äpfel, Rüebli → Karotten, Härdöpfel → Kartoffeln).
- If the person says a date for a product ("haltbar bis Freitag", "bis morn"), add
  {"index": position of the product in "products" starting at 0, "date": "YYYY-MM-DD", "type": "useBy" or "bestBefore"}
  to "statedExpiry". Today is ${todayIso}. "verbrauchen bis" = "useBy", "mindestens haltbar bis" = "bestBefore".
  A bare "haltbar bis" or "bis" does not say the type: then "useBy" for meat, fish, dairy and readyMeals,
  otherwise "bestBefore". Never invent dates.`;

const estimatePrompt = (purchaseDate: string) => `Estimate when each product expires if bought on ${purchaseDate} and stored
as given (unopened). Answer {"dates": [{"date": "YYYY-MM-DD", "type": "useBy" | "bestBefore"}, ...]} with exactly
one entry per product in the same order. "useBy" (zu verbrauchen bis) for perishable meat, fish, fresh dairy and ready
meals in the fridge; otherwise "bestBefore" (mindestens haltbar bis). Be conservative. Return only JSON.`;

const labelPrompt = `The photo shows a printed date on a food package in Switzerland. Read it.
Answer {"label": {"date": "YYYY-MM-DD", "type": "useBy" | "bestBefore"}} or {"label": null} if no date is readable.
"zu verbrauchen bis", "verbrauchen bis", "à consommer jusqu'au", "da consumare entro" = "useBy".
"mindestens haltbar bis", "mind. haltbar bis", "à consommer de préférence avant", "MHD" = "bestBefore".
If only a date without words is printed, use "bestBefore". Dates like 16.10.26 are day.month.year. Return only JSON.`;

const recipesPrompt = `Suggest 3 simple home-cooking recipes in German that use up the products marked "soon" first.
Answer {"recipes": [{"title": string, "durationMinutes": integer, "instructions": "one step per line",
"productIds": [ids of the given products used], "missingIngredients": [short German names of other ingredients needed]}]}.
Every recipe must use at least one product marked "soon". Only use ids from the list. Salt, pepper, oil and water
need not be listed. Return only JSON.`;

// ---------- Actions ----------

async function status() {
  const result = await chat([{ role: 'user', content: 'Reply with the single word: ok' }], 5, TIMEOUT_MS.status);
  return { ok: result.content.trim().length > 0, model: result.model };
}

const ImageBody = z.object({ imageBase64: z.string().min(100), format: z.enum(['png', 'jpeg']) });
const TextBody = z.object({ text: z.string().min(1).max(2000) });

async function recognizeProducts(body: unknown) {
  const imageInput = ImageBody.safeParse(body);
  const messages: ChatMessage[] = imageInput.success
    ? [
        { role: 'system', content: recognizeImagePrompt },
        { role: 'user', content: [image(imageInput.data.imageBase64, imageInput.data.format)] },
      ]
    : [
        { role: 'system', content: recognizeTextPrompt(new Date().toISOString().slice(0, 10)) },
        { role: 'user', content: TextBody.parse(body).text },
      ];
  const result = await chat(messages, 1500, TIMEOUT_MS.recognizeProducts);
  const answer = parseJsonAnswer(result.content, RecognitionAnswer);
  if (answer.statedExpiry) {
    answer.statedExpiry = answer.statedExpiry.filter((s) => s.index < answer.products.length);
  }
  return answer;
}

async function estimateExpiry(body: unknown) {
  const { products, purchaseDate } = z.object({ products: ProductsInput, purchaseDate: IsoDate }).parse(body);
  const result = await chat(
    [
      { role: 'system', content: estimatePrompt(purchaseDate) },
      { role: 'user', content: JSON.stringify(products) },
    ],
    800,
    TIMEOUT_MS.estimateExpiry,
  );
  const answer = parseJsonAnswer(result.content, z.object({ dates: z.array(z.object({ date: IsoDate, type: DateType })) }));
  if (answer.dates.length !== products.length) throw new InvalidAnswer('length');
  return answer;
}

async function readLabel(body: unknown) {
  const { imageBase64 } = z.object({ imageBase64: z.string().min(100) }).parse(body);
  const result = await chat(
    [
      { role: 'system', content: labelPrompt },
      { role: 'user', content: [image(imageBase64, 'jpeg')] },
    ],
    100,
    TIMEOUT_MS.readLabel,
  );
  return parseJsonAnswer(result.content, z.object({ label: z.object({ date: IsoDate, type: DateType }).nullable() }));
}

async function suggestRecipes(body: unknown) {
  const { products } = z
    .object({
      products: z
        .array(
          z.object({
            id: z.string(),
            name: z.string(),
            quantity: z.number(),
            category: Category,
            expiry: z.object({ date: IsoDate }),
          }),
        )
        .max(80),
    })
    .parse(body);
  // ASSUMPTION: «soon» = due within 3 days, same rule as src/domain/inventory.ts.
  const limit = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const list = products.map((p) => ({ id: p.id, name: p.name, soon: p.expiry.date < limit }));
  const result = await chat(
    [
      { role: 'system', content: recipesPrompt },
      { role: 'user', content: JSON.stringify(list) },
    ],
    2000,
    TIMEOUT_MS.suggestRecipes,
  );
  return parseJsonAnswer(
    result.content,
    z.object({
      recipes: z
        .array(
          z.object({
            title: z.string().min(1),
            durationMinutes: z.number().int().min(1).max(600).catch(30),
            instructions: z.string(),
            productIds: z.array(z.string()),
            missingIngredients: z.array(z.string()).catch([]),
          }),
        )
        .max(5),
    }),
  );
}

async function transcribe(body: unknown) {
  // ASSUMPTION: Apertus 1.5 accepts audio in the OpenAI "input_audio" format. The app records m4a;
  // if the API only takes wav/mp3, the recording format in src/services/speech.ts must change.
  const { audioBase64, format } = z
    .object({ audioBase64: z.string().min(100), format: z.enum(['m4a', 'wav']) })
    .parse(body);
  const result = await chat(
    [
      {
        role: 'system',
        content:
          'Transcribe the audio exactly as spoken. The speaker lists groceries in Standard German or Swiss German. Return only the transcript.',
      },
      { role: 'user', content: [{ type: 'input_audio', input_audio: { data: audioBase64, format } }] },
    ],
    400,
    TIMEOUT_MS.transcribe,
  );
  return { text: result.content.trim() };
}

const ACTIONS: Record<string, (body: unknown) => Promise<unknown>> = {
  status: () => status(),
  recognizeProducts,
  estimateExpiry,
  readLabel,
  suggestRecipes,
  transcribe,
};

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return json({ ok: false, error: 'method_not_allowed' }, 405);
  }
  if (!API_KEY) {
    console.error('ai: SWISSAI_API_KEY secret is missing');
    return json({ ok: false, error: 'not_configured' }, 500);
  }

  let body: { action?: unknown } & Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const action = String(body.action);
  const handler = ACTIONS[action];
  if (!handler) return json({ ok: false, error: 'unknown_action' }, 400);

  try {
    return json(await handler(body));
  } catch (error) {
    // Only the error type, never the request payload or the model answer.
    if (error instanceof z.ZodError) {
      return json({ ok: false, error: 'invalid_request' }, 400);
    }
    if (error instanceof InvalidAnswer) {
      console.error(`ai: action=${action} invalid answer (${error.message})`);
      return json({ ok: false, error: 'invalid_answer' }, 422);
    }
    console.error(`ai: action=${action} failed: ${(error as Error).message}`);
    return json({ ok: false, error: 'upstream_unavailable' }, 502);
  }
});
