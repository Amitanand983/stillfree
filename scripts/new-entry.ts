// Creates a new entry file from a template.
// Run: npm run new-entry -- <category> <id>     e.g. npm run new-entry -- hosting my-host
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const schema = JSON.parse(readFileSync(join(root, 'schema/entry.schema.json'), 'utf8'));
const categories: string[] = schema.properties.category.enum;
const idPattern = new RegExp(schema.properties.id.pattern);

const [category, id] = process.argv.slice(2);
if (!category || !id) {
  console.error('Usage: npm run new-entry -- <category> <id>');
  console.error(`Categories: ${categories.join(', ')}`);
  process.exit(1);
}
if (!categories.includes(category)) {
  console.error(`Unknown category "${category}". Use one of: ${categories.join(', ')}`);
  process.exit(1);
}
if (!idPattern.test(id)) {
  console.error(`Invalid id "${id}": use lowercase letters, numbers and single hyphens (e.g. my-provider).`);
  process.exit(1);
}

const dir = join(root, 'data', category);
const path = join(dir, `${id}.json`);
if (existsSync(path)) {
  console.error(`Refusing to overwrite existing file: data/${category}/${id}.json`);
  process.exit(1);
}

const todoUrl = 'https://example.com/TODO';
const today = new Date().toISOString().slice(0, 10);
const entry = {
  id,
  name: 'TODO',
  url: todoUrl,
  summary: 'TODO: what is free, in one line (max 200 characters).',
  free_type: 'free-tier',
  limits: [{ what: 'TODO', value: 'TODO', quote: 'TODO exact quote from the source page', source: todoUrl }],
  signup: { card_required: { value: null }, phone_required: { value: null } },
  sources: [{ url: todoUrl, title: 'TODO' }],
  category,
  regions: { restricted: { value: null } },
  status: 'unverified',
  verified_by: 'manual',
  last_verified: today,
};

mkdirSync(dir, { recursive: true });
writeFileSync(path, JSON.stringify(entry, null, 2) + '\n');
console.log(`Created data/${category}/${id}.json

Next steps:
  1. Replace every TODO with real values from the provider's own page.
  2. Copy each limit's quote word for word from that page; set "source" to its URL.
  3. For card_required, phone_required and regions.restricted: use true/false with a quote and source, or leave value null if the page doesn't say.
  4. Once you have checked every fact, delete the "status" line (the site works it out from the quotes) and set last_verified to today.
  5. Optional: add "added_by" with your GitHub username to be credited.
  6. Add "${id}" to the ${category} list in data/popularity.json, placed by popularity and relevance (not just at the end).
  6. Run: npm run validate && npm run check-quotes -- data/${category}/${id}.json`);
