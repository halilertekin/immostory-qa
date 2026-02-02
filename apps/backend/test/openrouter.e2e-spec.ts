import OpenAI from 'openai';
import * as fs from 'fs';
import * as path from 'path';

function parseEnvFile(contents: string): Record<string, string> {
  const out: Record<string, string> = {};

  for (const rawLine of contents.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    // Strip quotes if present
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    out[key] = value;
  }

  return out;
}

function loadEnvFromDotEnvIfPresent(): void {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;

  const parsed = parseEnvFile(fs.readFileSync(envPath, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] == null || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

loadEnvFromDotEnvIfPresent();

const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
const shouldRun = process.env.RUN_OPENROUTER_E2E === '1' && apiKey.length > 0;
const itIf = shouldRun ? it : it.skip;

describe('OpenRouter (live)', () => {
  itIf('should authenticate and return JSON', { timeout: 60_000 }, async () => {
    const model = (process.env.OPENROUTER_MODEL || 'anthropic/claude-3-haiku').trim();
    const referer = (process.env.APP_URL || 'http://localhost').trim();

    const client = new OpenAI({
      apiKey,
      baseURL: 'https://openrouter.ai/api/v1',
      defaultHeaders: {
        'HTTP-Referer': referer,
        'X-Title': 'DakDak Real Estate',
      },
    });

    const response = await client.chat.completions.create({
      model,
      messages: [
        {
          role: 'user',
          content:
            'Return ONLY valid JSON with exactly this shape: {"ok": true}. No markdown, no extra text.',
        },
      ],
      temperature: 0,
      max_tokens: 20,
    });

    const content = (response.choices?.[0]?.message?.content || '').trim();
    if (!content) {
      throw new Error('OpenRouter returned empty content');
    }

    // Be tolerant of occasional wrappers by extracting the first JSON object-like substring.
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    const jsonText = start >= 0 && end > start ? content.slice(start, end + 1) : content;

    const parsed = JSON.parse(jsonText) as { ok?: boolean };
    expect(parsed.ok).toBe(true);
  });
});
