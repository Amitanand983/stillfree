import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { legacyRecords, mergeChanges, rssFeed, changeShareText } from '../src/lib/change-feed.ts';

const row = (provider: string) => ({ date: '2025-06-01', provider, change: 'Free tier ended', quote: 'The free tier has ended.', source: 'https://example.com/pricing' });

test('a null or non-object history row is skipped, and valid rows beside it still map', () => {
  const malformed = [null, undefined, 'GitHub Models', 42] as unknown as Parameters<typeof legacyRecords>[0];
  assert.deepEqual(legacyRecords(malformed), []);

  const mixed = [null, row('GitHub Models'), undefined, row('Unknown Provider')] as unknown as Parameters<typeof legacyRecords>[0];
  const out = legacyRecords(mixed);
  assert.equal(out.length, 1);
  assert.equal(out[0].entryId, 'github-models');
});

test('a history document that is not an array (null, undefined, object, string, number) yields no records and does not throw', () => {
  const documents: unknown[] = [null, undefined, {}, row('GitHub Models'), 'GitHub Models', 42, true];
  for (const doc of documents) {
    assert.doesNotThrow(() => legacyRecords(doc as Parameters<typeof legacyRecords>[0]), JSON.stringify(doc));
    assert.deepEqual(legacyRecords(doc as Parameters<typeof legacyRecords>[0]), [], JSON.stringify(doc));
  }
});

test('legacy history maps only the known providers, never inherited object names', () => {
  const inherited = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__', 'isPrototypeOf'];
  assert.deepEqual(legacyRecords(inherited.map(row)), []);

  const known = legacyRecords([row('GitHub Models'), row('Unknown Provider')]);
  assert.equal(known.length, 1);
  assert.equal(known[0].entryId, 'github-models');
  assert.equal(known[0].id, 'history-github-models');
});

test('a recognized provider with a missing, impossible or non-text date, quote or source is skipped', () => {
  const bad: Record<string, unknown>[] = [
    { date: undefined }, { date: null }, { date: 20251201 }, { date: 'June 1, 2025' }, { date: '2025-02-30' },
    { date: '2025-13-01' }, { date: '2025-06-01T00:00:00Z' }, { date: '' },
    { quote: undefined }, { quote: 42 }, { quote: '' }, { quote: '   ' }, { quote: ['free tier ended'] },
    { source: undefined }, { source: 7 }, { source: '' }, { source: '   ' },
    // Not absolute http(s) URLs: host() would throw on them while the change page is built.
    { source: 'not-a-url' }, { source: 'example.com/pricing' }, { source: '/pricing' }, { source: 'https://' },
    { source: 'javascript:alert(1)' }, { source: 'ftp://example.com/pricing' },
  ];
  for (const patch of bad) {
    const out = legacyRecords([{ ...row('GitHub Models'), ...patch }] as unknown as Parameters<typeof legacyRecords>[0]);
    assert.deepEqual(out, [], JSON.stringify(patch));
  }
});

test('a malformed source URL is skipped, and a valid http or https source beside it still maps and renders', () => {
  const bad = [{ ...row('GitHub Models'), source: 'not-a-url' }, { ...row('Mistral AI'), source: 'mailto:amit@example.com' }];
  const valid = { ...row('Hugging Face Inference Providers'), source: 'http://example.com/pricing' };
  const out = legacyRecords([...bad, valid] as unknown as Parameters<typeof legacyRecords>[0]);
  assert.deepEqual(out.map((c) => c.entryId), ['huggingface-inference-credits']);
  // The page renders host(source) for every record, so nothing that survives may throw there.
  assert.doesNotThrow(() => new URL(out[0].source));
  assert.match(rssFeed(mergeChanges(out, [])), /<link>https:\/\/stillfree\.dev\/changes\/history-huggingface-inference-credits\/<\/link>/);
});

test('malformed recognized-provider rows beside valid ones never break the feed, sort or share text', () => {
  const malformed = [
    { ...row('GitHub Models'), date: undefined },
    { ...row('Mistral AI'), quote: 42 },
    { ...row('Hugging Face Inference Providers'), source: null },
  ];
  const valid = row('GitHub Models');
  const out = legacyRecords([...malformed, valid] as unknown as Parameters<typeof legacyRecords>[0]);
  assert.equal(out.length, 1);
  assert.equal(out[0].entryId, 'github-models');

  const merged = mergeChanges(out, []);
  assert.equal(merged.length, 1);
  assert.match(rssFeed(merged), /<pubDate>Sun, 01 Jun 2025 00:00:00 GMT<\/pubDate>/);
  assert.match(changeShareText(merged[0]), /\(2025-06-01\)\.$/);
  const withBadDate = [{ ...row('Mistral AI'), date: 5 }, valid] as unknown as Parameters<typeof legacyRecords>[0];
  assert.doesNotThrow(() => mergeChanges(legacyRecords(withBadDate), []));
});
