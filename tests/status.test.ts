import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { entryStatus, unquotedFacts } from '../src/lib/status.ts';

const src = 'https://example.org/pricing';
const make = (over: object = {}): any => ({
  limits: [{ what: 'Requests', value: '10 a day', quote: '10 requests per day', source: src }],
  signup: { card_required: { value: false, quote: 'No credit card required', source: src }, phone_required: { value: null } },
  regions: { restricted: { value: null } }, verified_by: 'agent+review', status: 'partial', ...over,
});

test('facts the provider does not state do not block verified', () => {
  assert.equal(entryStatus(make()), 'verified');
  assert.equal(entryStatus(make({ status: undefined })), 'verified');
});

test('a stated fact without its quote or source is partial', () => {
  assert.equal(entryStatus(make({ signup: { card_required: { value: false }, phone_required: { value: null } } })), 'partial');
  assert.equal(entryStatus(make({ regions: { restricted: { value: true, quote: 'US only' } } })), 'partial');
  assert.equal(entryStatus(make({ ends: { date: '2026-12-31', quote: '', source: src } })), 'partial');
  assert.deepEqual(unquotedFacts(make({ limits: [{ what: 'Requests', value: '10', quote: ' ', source: src }] })), ['Requests']);
});

test('entries nobody has reviewed are never verified', () => {
  assert.equal(entryStatus(make({ verified_by: 'agent' })), 'partial');
  assert.equal(entryStatus(make({ status: 'unverified' })), 'unverified');
});

test('no entry in data/ states a fact without a quote and source', () => {
  const root = new URL('../data/', import.meta.url);
  for (const c of readdirSync(root)) {
    if (c === 'changes' || !statSync(new URL(c, root)).isDirectory()) continue;
    for (const f of readdirSync(new URL(`${c}/`, root))) if (f.endsWith('.json'))
      assert.deepEqual(unquotedFacts(JSON.parse(readFileSync(new URL(`${c}/${f}`, root), 'utf8'))), [], `${c}/${f}`);
  }
});

test('pages still say what the provider leaves unstated', () => {
  const page = readFileSync(new URL('../src/components/EntryDetail.astro', import.meta.url), 'utf8');
  assert.match(page, /Not stated by the provider: /);
});
