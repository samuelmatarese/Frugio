// Supabase edge function «ai»: proxy to the CSCS Inference API (Swiss AI, Apertus).
// The API key is only available here as a secret. Request bodies (images, audio) are never
// stored or logged (Nr. 17): log only action names and status codes.

const BASE_URL = Deno.env.get('SWISSAI_BASE_URL') ?? 'https://api.inference.cscs.ch/v1';
const API_KEY = Deno.env.get('SWISSAI_API_KEY');
const MODEL = Deno.env.get('SWISSAI_MODEL') ?? 'swiss-ai/Apertus-v1.5-8B';

// ASSUMPTION: 15 s is enough for the one-word status reply.
const STATUS_TIMEOUT_MS = 15_000;

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: unknown };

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

async function status() {
  const result = await chat(
    [{ role: 'user', content: 'Reply with the single word: ok' }],
    5,
    STATUS_TIMEOUT_MS,
  );
  return { ok: result.content.trim().length > 0, model: result.model };
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return json({ ok: false, error: 'method_not_allowed' }, 405);
  }
  if (!API_KEY) {
    console.error('ai: SWISSAI_API_KEY secret is missing');
    return json({ ok: false, error: 'not_configured' }, 500);
  }

  let action: unknown;
  try {
    ({ action } = await request.json());
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  try {
    switch (action) {
      case 'status':
        return json(await status());
      default:
        return json({ ok: false, error: 'unknown_action' }, 400);
    }
  } catch (error) {
    // Only the error message, never the request payload.
    console.error(`ai: action=${String(action)} failed: ${(error as Error).message}`);
    return json({ ok: false, error: 'upstream_unavailable' }, 502);
  }
});
