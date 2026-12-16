// Offline warning only. --data-root compares another worktree's data against this worktree's vectors.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkFreshness } from './embedding-hash.mjs';

const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--data-root')) {
  console.error('Usage: node scripts/check-embeddings.ts [--data-root WORKTREE]');
  process.exit(2);
}
const dataRoot = args.length ? resolve(args[1]) : root;
const dataTs = readFileSync(join(dataRoot, 'src/lib/data.ts'), 'utf8');
const names = Object.fromEntries([...dataTs.matchAll(/id: '([a-z-]+)',\s*name: '([^']+)'/g)].map((m) => [m[1], m[2]]));
const entries = [];
for (const c of readdirSync(join(dataRoot, 'data'))) {
  if (!statSync(join(dataRoot, 'data', c)).isDirectory()) continue;
  for (const f of readdirSync(join(dataRoot, 'data', c))) if (f.endsWith('.json')) entries.push(JSON.parse(readFileSync(join(dataRoot, 'data', c, f), 'utf8')));
}
const store = JSON.parse(readFileSync(join(root, 'search/embeddings.json'), 'utf8'));
const { missing, stale } = checkFreshness(entries, store, names);
console.log(`Embedding freshness: ${entries.length} entries; ${missing.length} missing, ${stale.length} stale (warning only).`);
if (missing.length) console.log(`Missing: ${missing.join(', ')}`);
if (stale.length) console.log(`Stale: ${stale.join(', ')}`);
if (missing.length || stale.length) console.log('Run npm run embed when Workers AI credentials are available.');
