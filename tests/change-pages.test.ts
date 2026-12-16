import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { legacyRecords, filterChanges, changeDescription, changeShareText, rssFeed, mergeChanges } from '../src/lib/change-feed.ts';

const rows = [
  { date: '2026-12-08', provider: 'GitHub Models', change: 'Retired.', quote: 'fully retired', source: 'https://example.com/a' },
  { date: '2026-12-08', provider: 'Mistral AI', change: 'No API.', quote: 'no API', source: 'https://example.com/b' },
  { date: '2026-12-08', provider: 'Hugging Face Inference Providers', change: 'PRO gets $2.00', quote: 'buy credits', source: 'https://example.com/c' },
];
const records = legacyRecords(rows);
test('legacy history maps identities without inventing old evidence or unsupported numbers', () => {
  assert.deepEqual(records.map(r => r.entryId), ['github-models', 'mistral-api-free', 'huggingface-inference-credits']);
  assert.ok(records.every(r => r.category === 'llm-apis' && !r.old.quote && !r.old.value));
  assert.ok(!changeDescription(records[2]).includes('$2.00'));
});
test('filter by category, type, and 30 UTC days including today, excluding future', () => {
  assert.equal(filterChanges(records, { category: 'llm-apis', type: 'ended', last30: true }, '2027-01-06').length, 3);
  assert.equal(filterChanges(records, { last30: true }, '2027-01-07').length, 0);
  assert.equal(filterChanges(records, { last30: true }, '2027-01-08').length, 0);
  assert.equal(filterChanges(records, { category: 'voice' }, '2026-12-08').length, 0);
  assert.equal(filterChanges(records, { last30: true }, '2026-12-07').length, 0);
});
test('feed links to detail, escapes proof, omits private review and duplicate legacy', () => {
  const updated = { ...records[0], id: 'fresh', new: { value: '<new>', quote: 'proof & words' }, reviewReason: 'PRIVATE' };
  const merged = mergeChanges(records, [updated]);
  assert.equal(merged.length, 3);
  const xml = rssFeed(merged);
  assert.match(xml, /https:\/\/stillfree.dev\/changes\/fresh\//);
  assert.match(xml, /&lt;new&gt;/);
  assert.match(xml, /proof &amp; words/);
  assert.doesNotMatch(xml, /PRIVATE/);
});
test('avoid duplicate proof and keep change shares concise', () => {
  const xml = rssFeed([records[0]]);
  assert.equal(xml.split('fully retired').length - 1, 1);
  const c = { ...records[0], old: { value: 'old '.repeat(100), quote: '' }, new: { value: 'new '.repeat(100), quote: '' } };
  const text = changeShareText(c);
  assert.match(text, /old .* → new /);
  assert.ok(text.length <= 230);
});
