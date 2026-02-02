import OpenAI from 'openai';

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.error('Missing OPENROUTER_API_KEY');
  process.exit(1);
}

const models =
  (process.env.OPENROUTER_MODELS || '').split(',').map((m) => m.trim()).filter(Boolean);

const fallbackModels = [
  'openai/gpt-4o-mini',
  'google/gemini-2.0-flash-001',
  'mistralai/mistral-7b-instruct',
  'anthropic/claude-3-haiku',
];

const candidates = models.length > 0 ? models : fallbackModels;

const client = new OpenAI({
  apiKey,
  baseURL: 'https://openrouter.ai/api/v1',
  timeout: Number(process.env.OPENROUTER_TIMEOUT_MS || 25000),
  maxRetries: 1,
  defaultHeaders: {
    'HTTP-Referer': process.env.APP_URL || 'https://immostory.be',
    'X-Title': 'Immostory Real Estate',
  },
});

const prompt = 'Write 2 sentences describing a property listing in Dutch.';

const run = async () => {
  const results: Array<{ model: string; ok: boolean; ms: number; error?: string }> = [];

  for (const model of candidates) {
    const start = Date.now();
    try {
      const response = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: 'You are a helpful real estate copywriter.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.5,
        max_tokens: 200,
      });

      const text = response.choices[0]?.message?.content?.trim() || '';
      results.push({ model, ok: text.length > 0, ms: Date.now() - start });
      console.log(`[ok] ${model} (${Date.now() - start}ms) -> ${text.slice(0, 80)}`);
    } catch (error: any) {
      results.push({ model, ok: false, ms: Date.now() - start, error: error.message });
      console.log(`[fail] ${model} (${Date.now() - start}ms) -> ${error.message}`);
    }
  }

  console.log('\\nSummary:');
  console.table(results);
};

void run();
