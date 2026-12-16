// Meaning vectors for search and "Similar free tiers": one vector per entry, from Cloudflare Workers AI.
// Run after data changes: `npm run embed`. Needs CLOUDFLARE_API_KEY (a token with Workers AI access)
// and CF_ACCOUNT_ID, from the environment or .env. Only new or changed entries are sent.
// Writes search/embeddings.json. Free: Workers AI's free daily allowance covers this many times over.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { embeddingText, embeddingHash } from './embedding-hash.mjs';

const root = join(import.meta.dirname, '..');
const envFile = (() => { try { return readFileSync(join(root, '.env'), 'utf8'); } catch { return ''; } })();
const env = (k: string) => process.env[k] || envFile.match(new RegExp(`^${k}=\\s*"?([^"\\n]+)"?`, 'm'))?.[1] || '';
const KEY = env('CLOUDFLARE_API_KEY'), ACCOUNT = env('CF_ACCOUNT_ID');
const OUT = join(root, 'search/embeddings.json');
const store = JSON.parse(readFileSync(OUT, 'utf8')) as { model: string; note?: string; entries: Record<string, { h: string; v: number[] }> };

// Category names, read from src/lib/data.ts so the text matches what the site shows.
const dataTs = readFileSync(join(root, 'src/lib/data.ts'), 'utf8');
const catName = Object.fromEntries([...dataTs.matchAll(/id: '([a-z-]+)',\s*name: '([^']+)'/g)].map((m) => [m[1], m[2]]));

type Entry = { id: string; name: string; category: string; summary: string; models?: string[]; limits: { what: string; value: string; kind?: string }[] };
const entries: Entry[] = [];
for (const c of readdirSync(join(root, 'data'))) {
  if (!statSync(join(root, 'data', c)).isDirectory()) continue;
  for (const f of readdirSync(join(root, 'data', c))) if (f.endsWith('.json')) entries.push(JSON.parse(readFileSync(join(root, 'data', c, f), 'utf8')));
}
// What an entry is about: name, category, summary, models, and what its free limits cover.
const text = (e: Entry) => embeddingText(e, catName);

const todo = entries.filter((e) => store.entries[e.id]?.h !== embeddingHash(store.model, e, catName));
const gone = Object.keys(store.entries).filter((id) => !entries.some((e) => e.id === id));
gone.forEach((id) => delete store.entries[id]);
console.log(`${entries.length} entries: ${todo.length} to embed, ${gone.length} removed.`);
if (todo.length && (!KEY || !ACCOUNT)) {
  console.error('Needs CLOUDFLARE_API_KEY (Workers AI token) and CF_ACCOUNT_ID in .env or the environment.');
  process.exit(1);
}

for (let i = 0; i < todo.length; i += 50) {
  const batch = todo.slice(i, i + 50);
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${store.model}`, {
    method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: batch.map(text) }),
  });
  const j = (await r.json()) as { success: boolean; result?: { data: number[][] }; errors?: { message: string }[] };
  if (!r.ok || !j.success || !j.result) { console.error(`Workers AI said ${r.status}: ${j.errors?.map((e) => e.message).join('; ')}`); process.exit(1); }
  batch.forEach((e, k) => {
    const v = j.result!.data[k];
    const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    store.entries[e.id] = { h: embeddingHash(store.model, e, catName), v: v.map((x) => Math.round((x / n) * 1e5) / 1e5) };
  });
  console.log(`  embedded ${Math.min(i + 50, todo.length)}/${todo.length}`);
}
store.entries = Object.fromEntries(Object.entries(store.entries).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(OUT, JSON.stringify(store) + '\n');
console.log('Wrote search/embeddings.json');
