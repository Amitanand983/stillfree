import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const skill = read('skills/stillfree/SKILL.md');

test('the agent skill has valid front matter', () => {
  const front = skill.match(/^---\n([\s\S]*?)\n---\n/)![1];
  const field = (k: string) => front.match(new RegExp(`^${k}: (.+)$`, 'm'))?.[1] ?? '';
  assert.equal(field('name'), 'stillfree'); // must equal the folder name
  assert.ok(field('description').length > 0 && field('description').length <= 1024);
  assert.doesNotMatch(field('description'), /: |[<>]/); // a bare ": " breaks YAML
});

test('the skill names only tools, filters and kinds that exist', () => {
  const server = read('mcp/server.mjs'), schema = read('schema/entry.schema.json');
  for (const t of ['search_free_tiers', 'get_free_tier', 'list_categories', 'get_free_stack', 'check_offer_status', 'compare_free_tiers']) { assert.ok(skill.includes(t)); assert.ok(server.includes(`name: '${t}'`)); }
  for (const v of ['free-tier', 'free-credits', 'open-source', 'open-weights', 'students', 'databases', 'watch', 'eligibility', 'paid', 'personal']) { assert.ok(skill.includes(`"${v}"`), v); assert.ok(schema.includes(`"${v}"`), v); }
});
