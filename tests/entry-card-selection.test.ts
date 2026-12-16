import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = async () => {
  try { return await import('../src/lib/entry-card.ts'); }
  catch (error: any) { if (error.code === 'ERR_MODULE_NOT_FOUND') return null; throw error; }
};
const fixture = (id: string) => JSON.parse(readFileSync(new URL(`../data/llm-apis/${id}.json`, import.meta.url), 'utf8'));

test('selects a distinct numeric quota and honors highlight priority', async () => {
  const api = await load();
  assert.ok(api, 'card selection helper must exist');
  const cloudflare = fixture('cloudflare-workers-ai');
  assert.equal(api.secondaryMetric(cloudflare.limits, cloudflare.limits[0]), undefined);
  const groq = fixture('groq');
  assert.equal(api.primaryMetric(groq.limits)?.what, 'Requests per day (openai/gpt-oss-120b, Free plan)');
  assert.equal(api.secondaryMetric(groq.limits, api.primaryMetric(groq.limits))?.what, 'Tokens per day (openai/gpt-oss-120b, Free plan)');
  assert.equal(api.secondaryMetric(groq.limits, groq.limits[0])?.what, 'Requests per day (openai/gpt-oss-120b, Free plan)');
  assert.equal(api.secondaryMetric(groq.limits, groq.limits[1])?.what, 'Tokens per day (openai/gpt-oss-120b, Free plan)');
  const pack = JSON.parse(readFileSync(new URL('../data/students/github-student-pack.json', import.meta.url), 'utf8'));
  assert.equal(api.secondaryMetric(pack.limits, pack.limits[0])?.what, 'GitHub Pro: Actions minutes per month');
  assert.equal(api.secondaryMetric([pack.limits[0], pack.limits[1]], pack.limits[0]), undefined);
});

test('proof deduplicates only identical quote, context and source', async () => {
  const api = await load();
  assert.ok(api, 'card selection helper must exist');
  const a = { quote: 'same', source: 'https://example.test', quote_context: 'table' };
  assert.equal(api.sameProof(a, { ...a }), true);
  assert.equal(api.sameProof(a, { ...a, quote_context: 'other table' }), false);
  assert.equal(api.sameProof(a, { ...a, source: 'https://other.test' }), false);
  assert.equal(api.sameProof({ ...a, quote_context: undefined }, { ...a, quote_context: '' }), true);
});
