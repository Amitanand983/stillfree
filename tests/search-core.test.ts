import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createIndexLoader, createMeaningClient, firstResult } from '../src/lib/search-core.ts';

test('index retries network and HTTP failures', async () => {
  let calls = 0;
  const load = createIndexLoader(async () => { calls++; if (calls === 1) throw Error('offline'); return calls === 2 ? new Response('', { status: 503 }) : Response.json({ docs: [] }); });
  await assert.rejects(load()); await assert.rejects(load());
  assert.deepEqual(await load(), { docs: [] }); assert.equal(calls, 3);
});

test('index shares concurrent fetches', async () => {
  let calls = 0;
  const load = createIndexLoader(async () => { calls++; return Response.json({ docs: [] }); });
  const [a, b] = await Promise.all([load(), load()]);
  assert.equal(calls, 1); assert.equal(a, b);
});

for (const status of [503, 429, 404]) test(`meaning recovers after ${status} cooldown`, async () => {
  let calls = 0, time = 0;
  const meaning = createMeaningClient(async () => { calls++; return calls === 1 ? new Response('', { status }) : Response.json({ results: [{ id: 'ok' }] }); }, () => time);
  assert.equal(await meaning('hello'), null); assert.equal(await meaning('hello'), null); assert.equal(calls, 1);
  time = 59_999; assert.equal(await meaning('hello'), null); assert.equal(calls, 1);
  time = 60000; assert.deepEqual(await meaning('hello'), ['ok']); assert.equal(calls, 2);
  assert.deepEqual(await meaning('hello'), ['ok']); assert.equal(calls, 2);
});

test('stale asynchronous pick cannot navigate', async () => {
  let current = 'groq'; let resolve!: (ids: string[]) => void;
  const pending = firstResult('groq', () => [], () => new Promise<string[]>((r) => { resolve = r; }), () => current);
  current = 'openrouter'; resolve(['groq']); assert.equal(await pending, null);
  assert.equal(await firstResult(current, () => ['openrouter'], async () => ['other'], () => current), 'openrouter');
});
