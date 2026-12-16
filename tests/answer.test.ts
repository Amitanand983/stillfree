import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { answerText, answerTitle, offerJsonLd } from '../src/lib/answer.ts';

const root = new URL('../data/', import.meta.url);
const entries: any[] = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== 'changes')
  .flatMap((d) => readdirSync(new URL(`${d.name}/`, root)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(`${d.name}/${f}`, root), 'utf8'))));

test('every entry gets a short answer built from checked fields', () => {
  assert.ok(entries.length > 100);
  for (const e of entries) {
    const t = answerText(e);
    assert.ok(t.includes(e.name), e.id);
    assert.match(t, /Checked against the provider's own page on/, e.id);
    assert.ok(t.length < 420, `${e.id} answer too long (${t.length})`);
    assert.ok(answerTitle(e).startsWith(`Is ${e.name} free?`), e.id);
  }
});

test('card clause never guesses', () => {
  const e = entries.find((x) => x.signup.card_required.value === null);
  assert.match(answerText(e), /not stated/);
});

test('price-0 offer only for entries free to use now', () => {
  for (const e of entries) assert.equal('offers' in offerJsonLd(e), e.free_type !== 'trial' && e.free_type !== 'application', e.id);
});

test('entry page uses the answer for title, description and visible text', () => {
  const page = readFileSync(new URL('../src/pages/[category]/[id].astro', import.meta.url), 'utf8');
  assert.match(page, /title=\{answerTitle\(entry\)\}/);
  assert.match(page, /description=\{answer\}/);
  assert.match(page, /data-answer/);
});
