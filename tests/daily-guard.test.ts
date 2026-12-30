import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { stripTypeScriptTypes } from 'node:module';
import { clientId, network, secondsToMidnight, take, type D1 } from '../src/lib/daily-guard.ts';
import { onRequestGet, onRequestPost } from '../functions/api/visits.ts';
import { automated } from '../src/lib/automated.ts';

// D1 is SQLite, so the real migration and the real SQL run here.
function database(migrated = true) {
  const raw = new DatabaseSync(':memory:');
  raw.exec('CREATE TABLE counter (id INTEGER PRIMARY KEY, n INTEGER NOT NULL); INSERT INTO counter VALUES (1, 100)');
  const sql = readFileSync(new URL('../migrations/0001_daily_guard.sql', import.meta.url), 'utf8');
  if (migrated) { raw.exec(sql); raw.exec(sql); } // safe to run twice
  const statement = (q: string, values: any[] = []): any => ({
    bind: (...v: any[]) => statement(q, v),
    first: async () => raw.prepare(q).get(...values) ?? null,
    run: async () => raw.prepare(q).run(...values),
  });
  return { raw, db: { prepare: (q: string) => statement(q) } as D1 };
}
const BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';
const from = (ip: string, url = 'https://stillfree.dev/api/visits') => new Request(url, { headers: { 'cf-connecting-ip': ip, 'user-agent': BROWSER } });

test('IPv6 addresses count by their /64', () => {
  assert.equal(network('203.0.113.7'), '203.0.113.7');
  assert.equal(network('2001:db8:0:1::5'), network('2001:0db8:0000:0001:ffff:1:2:3'));
  assert.notEqual(network('2001:db8:0:1::5'), network('2001:db8:0:2::5'));
  assert.equal(network('::ffff:203.0.113.7'), '203.0.113.7');
});

test('a limit stops counting and stops writing', async () => {
  const { raw, db } = database();
  const got = []; for (let i = 0; i < 5; i++) got.push(await take(db, '2026-12-13', 'search', 'x', 3));
  assert.deepEqual(got, [true, true, true, false, false]);
  assert.equal((raw.prepare('SELECT n FROM daily_use').get() as any).n, 3);
  assert.equal(await take(db, '2026-12-14', 'search', 'x', 3), true);
  assert.equal(secondsToMidnight(Date.parse('2026-12-13T23:59:00Z')), 60);
});

test('only a salted hash is stored, and earlier days are deleted', async () => {
  const { raw, db } = database();
  const a = await clientId(db, from('203.0.113.7'), 'visit', '2026-12-13');
  assert.equal(a, await clientId(db, from('203.0.113.7'), 'visit', '2026-12-13'));
  assert.notEqual(a, await clientId(db, from('203.0.113.7'), 'search', '2026-12-13'));
  assert.notEqual(a, await clientId(db, from('203.0.113.8'), 'visit', '2026-12-13'));
  await take(db, '2026-12-13', 'visit', a, 1);
  const stored = () => JSON.stringify([raw.prepare('SELECT * FROM daily_salt').all(), raw.prepare('SELECT * FROM daily_use').all()]);
  assert.ok(!stored().includes('203.0.113'));
  assert.notEqual(a, await clientId(db, from('203.0.113.7'), 'visit', '2026-12-14'));
  assert.ok(!stored().includes('2026-12-13') && !stored().includes(a));
});

test('a network adds one visit a day', async () => {
  const { db } = database();
  const post = async (ip: string) => (await (await onRequestPost({ request: from(ip), env: { VISITS: db } })).json()).n;
  assert.deepEqual([await post('203.0.113.7'), await post('203.0.113.7'), await post('203.0.113.8')], [101, 101, 102]);
  assert.equal((await (await onRequestGet({ env: { VISITS: db } })).json()).n, 102);
  const before = database(false); // migration not applied yet
  const res = await onRequestPost({ request: from('203.0.113.7'), env: { VISITS: before.db } });
  assert.equal(res.status, 200); assert.equal((await res.json()).n, 100);
  assert.equal((await onRequestPost({ request: from('203.0.113.7'), env: {} })).status, 503);
});

test('search answers 429 past a limit, never for cached queries, and works without the tables', async () => {
  const url = (s: string) => `data:text/javascript;base64,${Buffer.from(s).toString('base64')}`;
  const source = readFileSync(new URL('../functions/api/search.ts', import.meta.url), 'utf8')
    .replace("'../../search/embeddings.json'", `'${url('export default { model: "m", entries: { groq: { v: [1, 0] } } };')}'`)
    .replace("'../../src/lib/daily-guard.ts'", `'${new URL('../src/lib/daily-guard.ts', import.meta.url)}'`);
  const { onRequestGet: search, PER_CLIENT, PER_DAY } = await import(url(stripTypeScriptTypes(source, { mode: 'strip' })));
  const kept = new Map<string, Response>();
  (globalThis as any).caches = { default: { match: async (k: Request) => kept.get(k.url)?.clone(), put: async (k: Request, r: Response) => { kept.set(k.url, r); } } };
  let calls = 0;
  const AI = { run: async () => { calls++; return { data: [[1, 0]] }; } };
  const ask = (q: string, ip: string, VISITS?: D1) => search({ request: from(ip, `https://stillfree.dev/api/search?q=${q}`), env: { AI, VISITS }, waitUntil: () => {} });
  try {
    const { raw, db } = database();
    assert.deepEqual((await (await ask('fast llm', '203.0.113.7', db)).json()).results, [{ id: 'groq', score: 1 }]);
    raw.prepare("UPDATE daily_use SET n = ? WHERE who <> 'all'").run(PER_CLIENT);
    const over = await ask('another', '203.0.113.7', db);
    assert.equal(over.status, 429); assert.equal(over.headers.get('cache-control'), 'no-store'); assert.ok(Number(over.headers.get('retry-after')) > 0);
    assert.equal((await ask('fast llm', '203.0.113.7', db)).status, 200); // cached
    assert.equal((await ask('another', '203.0.113.8', db)).status, 200); // someone else
    raw.prepare("UPDATE daily_use SET n = ? WHERE who = 'all'").run(PER_DAY);
    assert.equal((await ask('third', '203.0.113.9', db)).status, 429);
    assert.equal(calls, 2);
    assert.equal((await ask('fourth', '203.0.113.9', database(false).db)).status, 200);
  } finally { delete (globalThis as any).caches; }
});

test('automated clients get the number without adding to it', async () => {
  const { db } = database();
  const agents = ['', 'curl/8.7.1', 'python-requests/2.32', 'Mozilla/5.0 (compatible; Googlebot/2.1)', 'Mozilla/5.0 AppleWebKit/537.36 HeadlessChrome/140.0', 'meta-externalagent/1.1'];
  for (const [i, agent] of agents.entries()) {
    const request = new Request('https://stillfree.dev/api/visits', { headers: { 'cf-connecting-ip': `198.51.100.${i}`, 'user-agent': agent } });
    assert.equal((await (await onRequestPost({ request, env: { VISITS: db } })).json()).n, 100, agent);
  }
  assert.ok(!automated(BROWSER) && !automated('Mozilla/5.0 (Linux; Android 13; CUBOT P80) Chrome/140.0 Mobile'));
});
