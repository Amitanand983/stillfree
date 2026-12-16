// Rewrites the contributors table in README.md from the entries' added_by fields.
// Run after merging entries from contributors: npm run contributors
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { credits, withContributors } from '../src/lib/github.ts';

const root = join(import.meta.dirname, '..');
const entries: { added_by?: string }[] = [];
for (const c of readdirSync(join(root, 'data'))) {
  if (c === 'changes' || !statSync(join(root, 'data', c)).isDirectory()) continue;
  for (const f of readdirSync(join(root, 'data', c))) if (f.endsWith('.json')) entries.push(JSON.parse(readFileSync(join(root, 'data', c, f), 'utf8')));
}
const list = credits(entries);
const path = join(root, 'README.md');
writeFileSync(path, withContributors(readFileSync(path, 'utf8'), list));
console.log(`README.md lists ${list.length} contributor${list.length === 1 ? '' : 's'} from added_by, plus the maintainer.`);
