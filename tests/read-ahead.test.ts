// The daily check reads pages ahead, several at once. A page that fails then must be read again, not reported.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a page that fails while reading ahead is read again before anything is reported', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'stillfree read-ahead-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'data/demo']) mkdirSync(join(root, dir), { recursive: true });
  for (const file of ['check-quotes.ts', 'change-detection.ts', 'evidence-rules.mjs']) copyFileSync(new URL(`../scripts/${file}`, import.meta.url), join(root, 'scripts', file));
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  for (const f of ['spotlight', 'changes', 'graveyard']) writeFileSync(join(root, `data/${f}.json`), '[]');
  const add = (id: string, source: string, quote = '100 requests per day') =>
    writeFileSync(join(root, `data/demo/${id}.json`), JSON.stringify({ id, name: id, last_verified: '2000-01-01', limits: [{ what: 'Requests', value: '100', quote, source }] }));
  add('plain', 'https://plain.test/a');
  add('flaky', 'https://flaky.test/a');
  add('scripted', 'https://scripted.test/a');
  add('gone', 'https://gone.test/a');
  for (let i = 0; i < 6; i++) add(`same-site-${i}`, `https://same.test/${i}`);
  // flaky.test and TinyFetch both fail on their first request; same.test must never see two requests at once.
  writeFileSync(join(root, 'mock.mjs'), `
    const seen = new Map(); let open = 0;
    globalThis.fetch = async (url, init) => {
      const target = init?.body ? 'render ' + JSON.parse(init.body).urls[0] : url;
      const n = (seen.get(target) ?? 0) + 1; seen.set(target, n);
      if (target.includes('same.test')) { if (open++) console.log('TWO AT ONCE'); await new Promise(r => setTimeout(r, 5)); open--; }
      if (target.startsWith('render')) {
        if (n === 1) return new Response('busy', { status: 429 });
        return Response.json({ results: [{ text: target.includes('scripted') ? '100 requests per day' : 'nothing' }] });
      }
      if (target.includes('flaky') && n === 1) return new Response('busy', { status: 429 });
      return new Response(/scripted|gone/.test(target) ? '<p>loading</p>' : '<p>100 requests per day</p>');
    };`);
  const run = spawnSync(process.execPath, ['--import', './mock.mjs', 'scripts/check-quotes.ts', '--json', 'report.json'],
    { cwd: root, encoding: 'utf8', env: { ...process.env, QUOTE_NO_DOTENV: '1', QUOTE_BASE_SHA: '', TINYFISH_API_KEY: 'test' } });
  assert.equal(run.status, 1, run.stderr);
  assert.doesNotMatch(run.stdout, /TWO AT ONCE/);
  const report = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8'));
  assert.deepEqual(report.missing.map((m: { file: string }) => m.file), ['data/demo/gone.json']);
  assert.deepEqual(report.fetchErrors, []);
  assert.equal(report.passed.length, 9);
});
