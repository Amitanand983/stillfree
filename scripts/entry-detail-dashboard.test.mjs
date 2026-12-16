import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const detail = readFileSync(new URL('../src/components/EntryDetail.astro', import.meta.url), 'utf8');

test('decision details and quickstart precede worth, with a page action rail', () => {
  const limits = detail.indexOf('{open.map(');
  const quickstart = detail.indexOf('<H2 class="text-sm font-semibold">Get started</H2>');
  const worth = detail.indexOf('<Worth entry={e}');
  assert.ok(limits >= 0 && limits < quickstart && quickstart < worth, 'limits and quickstart must come before worth');
  assert.match(detail, /page &&[\s\S]*?aria-label="Provider actions"/);
  assert.match(detail, /href=\{e\.url\}[\s\S]*?Official/);
  assert.match(detail, /q &&[\s\S]*?href=\{q\.docs_url\}/);
  assert.match(detail, /href="\/fit\/?"/);
  assert.match(detail, /\/compare\?ids=\$\{encodeURIComponent\(e\.id\)\}/);
});

test('project fit is accessible before worth on narrow screens', () => {
  assert.ok(detail.indexOf('Check project fit') > detail.indexOf('{open.map('));
  assert.ok(detail.indexOf('Check project fit') < detail.indexOf('<Worth entry={e}'));
});

test('checked sources remain available after the decision content', () => {
  assert.ok(detail.indexOf('e.sources.map(') > detail.indexOf('<Worth entry={e}'));
  assert.match(detail, /href=\{source\.url\}/);
  assert.match(detail, /source\.title/);
});
