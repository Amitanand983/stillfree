import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const card = readFileSync(new URL('../src/components/EntryCard.astro', import.meta.url), 'utf8');
const category = readFileSync(new URL('../src/pages/[category]/index.astro', import.meta.url), 'utf8');

test('cards expose a native proof disclosure and distinct navigation actions', () => {
  assert.match(card, /<details\b/);
  assert.match(card, /View proof/);
  assert.match(card, /data-lim-source/);
  assert.match(card, /data-lim-context/);
  assert.match(card, /\/compare\?ids=/);
  assert.doesNotMatch(card, /after:absolute after:inset-0/);
});

test('sorting restores proof source and context and suppresses stale secondary metrics', () => {
  assert.match(category, /data-lim-source/);
  assert.match(category, /data-lim-context/);
  assert.match(category, /data-secondary-metric/);
});
