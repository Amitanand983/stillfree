import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the ended-offers file leaves out internal review notes', () => {
  const route = read('src/pages/api/no-longer-free.json.ts');
  assert.match(route, /GRAVEYARD/); assert.match(route, /CHANGE_RECORDS/);
  assert.doesNotMatch(route, /reviewReason|confirmedBy/);
});

test('stack limits name a limit the entry has', () => {
  for (const s of JSON.parse(read('stacks/stacks.json'))) for (const p of s.parts) if (p.limit) {
    const cat = readdirSync(new URL('../data', import.meta.url)).find((c) => existsSync(new URL(`../data/${c}/${p.entry}.json`, import.meta.url)));
    assert.ok(JSON.parse(read(`data/${cat}/${p.entry}.json`)).limits.some((l: { what: string }) => l.what === p.limit), `${s.id}/${p.entry}`);
  }
});
