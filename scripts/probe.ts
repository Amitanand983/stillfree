// API test and model-freshness check for LLM APIs.
//
// For each provider in PROBES: list the models the API actually serves, compare them with the
// models the entry names (stale names get flagged), and, when a free key is set, send one tiny
// request (1 output token) and record the rate-limit headers the API returns.
// Keys come from the environment or .env (never committed). Providers without a key still get
// the model check if their model list is public. Results go to probes/llm-apis.json; nothing
// in data/ is changed: a human reads the report and updates entries with a quote.
//
//   npm run probe            # all providers
//   npm run probe -- groq    # one provider
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const envFile = (() => { try { return readFileSync(join(root, '.env'), 'utf8'); } catch { return ''; } })();
const env = (k: string) => process.env[k] || envFile.match(new RegExp(`^${k}=\\s*"?([^"\\n]+)"?`, 'm'))?.[1] || '';

type Probe = {
  key: string;                 // env var with a free key
  models: string;              // OpenAI-style or provider model list URL
  chat?: string;               // OpenAI-compatible chat completions URL
  auth?: 'bearer' | 'query';   // how the key is sent (default bearer)
  publicModels?: boolean;      // the model list works without a key
  ids?: (json: any) => string[];
  free?: (id: string, m: any) => boolean; // which listed models are free, where the API says so
};
const oai = (j: any) => (j.data ?? []).map((m: any) => m.id);
const CF = env('CF_ACCOUNT_ID');
const PROBES: Record<string, Probe> = {
  'google-gemini': { key: 'GEMINI_API_KEY', auth: 'query', models: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    chat: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', ids: (j) => (j.models ?? []).map((m: any) => m.name.replace(/^models\//, '')) },
  groq: { key: 'GROQ_API_KEY', models: 'https://api.groq.com/openai/v1/models', chat: 'https://api.groq.com/openai/v1/chat/completions' },
  cerebras: { key: 'CEREBRAS_API_KEY', models: 'https://api.cerebras.ai/v1/models', chat: 'https://api.cerebras.ai/v1/chat/completions' },
  sambanova: { key: 'SAMBANOVA_API_KEY', models: 'https://api.sambanova.ai/v1/models', chat: 'https://api.sambanova.ai/v1/chat/completions' },
  openrouter: { key: 'OPENROUTER_API_KEY', publicModels: true, models: 'https://openrouter.ai/api/v1/models', chat: 'https://openrouter.ai/api/v1/chat/completions',
    free: (id) => id.endsWith(':free') },
  'nvidia-build': { key: 'NVIDIA_API_KEY', publicModels: true, models: 'https://integrate.api.nvidia.com/v1/models', chat: 'https://integrate.api.nvidia.com/v1/chat/completions' },
  cohere: { key: 'COHERE_API_KEY', models: 'https://api.cohere.com/v1/models?page_size=1000', chat: 'https://api.cohere.ai/compatibility/v1/chat/completions',
    ids: (j) => (j.models ?? []).map((m: any) => m.name) },
  'cloudflare-workers-ai': { key: 'CLOUDFLARE_API_KEY', models: `https://api.cloudflare.com/client/v4/accounts/${CF}/ai/models/search?per_page=1000`,
    chat: `https://api.cloudflare.com/client/v4/accounts/${CF}/ai/v1/chat/completions`, ids: (j) => (j.result ?? []).map((m: any) => m.name) },
};

const only = process.argv[2];
const results: Record<string, unknown> = {};
const rateHeaders = (h: Headers) => Object.fromEntries([...h].filter(([k]) => /ratelimit|retry-after|x-request-limit/i.test(k)));

for (const [id, p] of Object.entries(PROBES)) {
  if (only && only !== id) continue;
  const entry = JSON.parse(readFileSync(join(root, 'data/llm-apis', `${id}.json`), 'utf8'));
  const key = env(p.key);
  const r: any = { checked: new Date().toISOString().slice(0, 10), key: key ? 'set' : 'missing', entry_models: entry.models ?? [] };
  results[id] = r;
  if (!key && !p.publicModels) { r.note = `No ${p.key}; skipped. Add a free key to .env to test.`; console.log(`- ${id}: no key (${p.key})`); continue; }
  if (id === 'cloudflare-workers-ai' && !CF) { r.note = 'Needs CF_ACCOUNT_ID too.'; console.log(`- ${id}: needs CF_ACCOUNT_ID`); continue; }

  // 1. Models the API serves now.
  const url = p.auth === 'query' && key ? `${p.models}&key=${key}` : p.models;
  const headers: Record<string, string> = p.auth !== 'query' && key ? { Authorization: `Bearer ${key}` } : {};
  try {
    const res = await fetch(url, { headers });
    const json: any = await res.json();
    const ids: string[] = (p.ids ?? oai)(json);
    r.models_status = res.status;
    r.models_count = ids.length;
    if (p.free) r.free_models = ids.filter((m) => p.free!(m, json)).sort();
    // Entry model names the API no longer lists (allow provider prefixes like "openai/").
    r.entry_models_missing = (entry.models ?? []).filter((m: string) => !ids.some((x) => x === m || x.endsWith('/' + m) || m.endsWith('/' + x)));
    r.models_sample = ids.slice(0, 40);
  } catch (e) { r.models_error = (e as Error).message; }

  // 2. One tiny request with the free key, to read the limits the API reports.
  if (key && p.chat) {
    const model = (entry.models ?? [])[0] ?? r.free_models?.[0];
    if (model) {
      try {
        const res = await fetch(p.chat, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }) });
        r.test = { model, status: res.status, rate_limit_headers: rateHeaders(res.headers) };
        if (!res.ok) r.test.error = (await res.text()).slice(0, 300);
      } catch (e) { r.test = { model, error: (e as Error).message }; }
    }
  }
  const flag = r.entry_models_missing?.length ? `STALE: ${r.entry_models_missing.join(', ')}` : 'models ok';
  console.log(`- ${id}: ${r.models_count ?? '?'} models, ${flag}${r.test ? `, test ${r.test.status}` : ''}`);
}

if (!only) {
  mkdirSync(join(root, 'probes'), { recursive: true });
  writeFileSync(join(root, 'probes/llm-apis.json'), JSON.stringify(results, null, 2) + '\n');
  console.log('\nWrote probes/llm-apis.json');
}
