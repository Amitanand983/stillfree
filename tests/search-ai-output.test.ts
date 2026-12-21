import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// Loads functions/api/search.ts with a two-entry index (2-dimensional vectors) and no D1 tables,
// the same way the search test does, so the real handler runs.
async function loadSearch() {
  const url = (s: string) => `data:text/javascript;base64,${Buffer.from(s).toString('base64')}`;
  const source = readFileSync(new URL('../functions/api/search.ts', import.meta.url), 'utf8')
    .replace("'../../search/embeddings.json'", `'${url('export default { model: "m", entries: { groq: { v: [1, 0] }, cohere: { v: [0, 1] } } };')}'`)
    .replace("'../../src/lib/daily-guard.ts'", `'${new URL('../src/lib/daily-guard.ts', import.meta.url)}'`);
  return (await import(url(stripTypeScriptTypes(source, { mode: 'strip' })))).onRequestGet;
}

test('a query cut at 120 characters inside an emoji is still answered, not a URIError', async () => {
  const search = await loadSearch();
  let puts = 0;
  (globalThis as any).caches = { default: { match: async () => undefined, put: async () => { puts++; } } };
  try {
    // 119 ASCII characters then a surrogate pair: a code-unit cut at 120 would split the emoji.
    const q = 'a'.repeat(119) + '😀' + 'tail';
    const res = await search({
      request: new Request(`https://stillfree.dev/api/search?q=${encodeURIComponent(q)}`),
      env: { AI: { run: async () => ({ data: [[1, 0]] }) } },
      waitUntil: () => {},
    });
    assert.equal(res.status, 200);
    assert.deepEqual((await res.json()).results[0], { id: 'groq', score: 1 });
    assert.equal(puts, 1);
  } finally { delete (globalThis as any).caches; }
});

test('a malformed AI reply is unavailable (503), never a crash or NaN scores, and is not cached', async () => {
  const search = await loadSearch();
  let puts = 0;
  (globalThis as any).caches = { default: { match: async () => undefined, put: async () => { puts++; } } };
  const ask = (reply: unknown, q = 'fast llm') => search({
    request: new Request(`https://stillfree.dev/api/search?q=${encodeURIComponent(q)}`),
    env: { AI: { run: async () => reply } },
    waitUntil: () => {},
  });
  try {
    const good = await ask({ data: [[1, 0]] });
    assert.equal(good.status, 200);
    assert.deepEqual((await good.json()).results[0], { id: 'groq', score: 1 });
    assert.equal(puts, 1);

    const broken: unknown[] = [
      {}, null, { data: [] }, { data: [null] }, { data: [[]] },
      { data: [[1, 0, 0]] }, // wrong size for the stored vectors
      { data: [[1]] },
      { data: [['1', 0]] }, { data: [[1, null]] }, { data: ['x'] },
      { data: [[1, 1e400]] }, // Infinity after JSON parsing
      { data: [[0, 0]] }, // zero vector: every entry would tie at 0
      { data: [[1e-200, 1e-200]] }, // squares underflow to zero, so the norm is zero
      { data: [[1e200, 1e200]] }, // squares overflow to Infinity, so the norm is infinite
    ];
    for (const reply of broken) {
      const res = await ask(reply, `broken ${JSON.stringify(reply)}`);
      assert.equal(res.status, 503, JSON.stringify(reply));
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal((await res.json()).error, 'meaning search is unavailable right now');
    }
    assert.equal(puts, 1, 'a malformed reply must not be cached');
  } finally { delete (globalThis as any).caches; }
});
