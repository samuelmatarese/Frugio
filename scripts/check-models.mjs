// Lists the models the CSCS Inference API key may use (Phase 0).
// Usage: set SWISSAI_API_KEY in your shell (never commit it), then `npm run check-models`.

const baseUrl = process.env.SWISSAI_BASE_URL ?? 'https://api.inference.cscs.ch/v1';
const apiKey = process.env.SWISSAI_API_KEY;

if (!apiKey) {
  console.error('SWISSAI_API_KEY is not set.');
  process.exit(1);
}

const response = await fetch(`${baseUrl}/models`, {
  headers: { Authorization: `Bearer ${apiKey}` },
});

if (!response.ok) {
  console.error(`GET /models failed: ${response.status} ${await response.text()}`);
  process.exit(1);
}

const { data = [] } = await response.json();
console.log(`${data.length} models available:\n`);
for (const model of data) {
  // Print everything except the id first; providers expose modalities under different fields.
  const { id, ...rest } = model;
  console.log(`- ${id}`);
  console.log(`  ${JSON.stringify(rest)}`);
}
