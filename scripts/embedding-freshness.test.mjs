import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embeddingText, embeddingHash, checkFreshness } from './embedding-hash.mjs';

test('reports every missing and stale vector using the same embedding text and hash', () => {
  const names = { cat: 'Category' };
  const entry = (id) => ({ id, name: id, category: 'cat', summary: 'summary', models: ['model'], limits: [{ what: 'Calls', value: '10' }, { kind: 'paid', what: 'Price', value: '$5' }] });
  const entries = ['fresh', 'stale', 'missing'].map(entry);
  assert.equal(embeddingText(entries[0], names), 'fresh. Category. summary. model. Calls: 10');
  const store = { model: 'model', entries: { fresh: { h: embeddingHash('model', entries[0], names), v: [1] }, stale: { h: 'bad', v: [1] } } };
  const result = checkFreshness(entries, store, names);
  console.log(`Broken fixture: missing=${result.missing.join(',')}; stale=${result.stale.join(',')}`);
  assert.deepEqual(result, { missing: ['missing'], stale: ['stale'] });
});
