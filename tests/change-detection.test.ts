import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { candidate, makePending, pendingMarkdown } from '../scripts/change-detection.ts';

const fact = { what: 'Requests per day', value: { value: '100', quote: '100 requests per day', source: 'https://example.com/pricing' }, quote: '100 requests per day', source: 'https://example.com/pricing' };
const entry = { id: 'demo', name: 'Demo', category: 'llm-apis' };
test('only unique, corresponding visible evidence is suggested, without changing its spelling', () => {
  assert.equal(candidate('<p>Requests per day: 50 requests per day!</p>', fact), 'Requests per day: 50 requests per day!');
  assert.equal(candidate('<nav>Requests per day: 50 requests per day!</nav><script>Requests per day: 20</script>', fact), null);
  assert.equal(candidate('<p>Requests per day: 50 requests per day!</p><p>Requests per day: 60 requests per day!</p>', fact), null);
  assert.equal(candidate('<p>Checking your browser: Requests per day</p>', fact), null);
  assert.equal(candidate('<div hidden><p>Requests per day: 50 requests per day!</p></div>', fact), null);
  assert.equal(candidate('<p>Requests per day: 50 &amp; more</p>', fact), null);
});
test('pending IDs are deterministic and unknown evidence is never guessed', () => {
  const input = { entry, fact, date: '2026-12-12', reason: 'Missing quote', html: '' };
  const a = makePending(input), b = makePending({ ...input, date: '2026-12-13' });
  assert.equal(a.id, b.id);
  assert.match(a.id, /^[a-z0-9-]+$/);
  assert.equal(a.type, 'unverifiable');
  assert.equal(a.new, null);
  assert.deepEqual(a.old, { value: '100', quote: fact.quote });
  assert.notEqual(a.id, makePending({ ...input, fact: { ...fact, quote: 'different' } }).id);
});
test('issue checklist escapes untrusted markup and bounds output with stable digest', () => {
  const p = makePending({ entry: { ...entry, name: '@evil <img>' }, fact, date: '2026-12-12', reason: 'test', html: '' });
  const one = pendingMarkdown([p]);
  assert.match(one, /demo-requests-per-day/);
  assert.match(one, /https:\/\/example.com\/pricing/);
  assert.match(one, /digest `[0-9a-f]{12}`/);
  assert.doesNotMatch(one, /@evil|<img>/);
  assert.equal(one, pendingMarkdown([p]));
  const many = Array.from({ length: 5000 }, (_, i) => ({ ...p, id: `item-${i}` }));
  assert.ok(pendingMarkdown(many).length < 60000);
  assert.match(pendingMarkdown(many), /artifact/i);
});
test('only identical numeric limit wording gets directional classification', () => {
  const make = (html: string) => makePending({ entry, fact, date: '2026-12-12', reason: 'Missing quote', html });
  const reduced = make('<p>Requests per day: 50 requests per day!</p>');
  assert.equal(reduced.type, 'reduced');
  assert.deepEqual(reduced.new, { quote: 'Requests per day: 50 requests per day!', value: '50' });
  assert.equal(make('<p>Requests per day: 200 requests per day!</p>').type, 'increased');
  assert.equal(make('<p>Requests per day: 50 requests per month!</p>').type, 'unverifiable');
  assert.equal(make('<p>Requests per day: 50 requests per day!</p><p>Requests per day: 60 requests per day!</p>').new, null);
  assert.equal(make('<p>Cloudflare Requests per day: 50 requests per day!</p>').type, 'reduced');
  const special = (what: string, html: string) => makePending({ entry, fact: { ...fact, what }, date: '2026-12-12', reason: 'Missing', html });
  assert.equal(special('card', '<p>A credit card is now required.</p>').type, 'new-card-requirement');
  assert.equal(special('card', '<p>No credit card required.</p>').type, 'unverifiable');
  assert.equal(special('ends', '<p>The free plan has ended.</p>').type, 'ended');
});
test('offline checker report retains pending, manual, errors and date semantics', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'stillfree roundtrip-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'data/demo']) mkdirSync(join(root, dir), { recursive: true });
  for (const file of ['scripts/check-quotes.ts', 'scripts/recheck-report.ts', 'scripts/change-detection.ts', 'scripts/evidence-rules.mjs']) copyFileSync(new URL(`../${file}`, import.meta.url), join(root, file));
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  writeFileSync(join(root, 'data/spotlight.json'), '[{"id":"demo"}]');
  const limit = { ...fact.value, what: fact.what };
  const base = { ...entry, last_verified: '2000-01-01', limits: [limit] };
  const manual = { ...base, id: 'manual', name: 'Manual', verified_by: 'manual', limits: [{ ...limit, source: 'https://manual.test' }] };
  const error = { ...base, id: 'error', name: 'Error', limits: [{ ...limit, source: 'https://error.test' }] };
  const today = new Date().toISOString().slice(0, 10);
  const fresh = { ...manual, id: 'fresh', last_verified: today };
  for (const e of [base, manual, fresh, error]) writeFileSync(join(root, `data/demo/${e.id}.json`), JSON.stringify(e));
  writeFileSync(join(root, 'mock.mjs'), `globalThis.fetch = async url => { if (url.includes('error.test')) throw new Error('offline failure'); return new Response(url.includes('manual.test') ? '<p>not present</p>' : '<p>Requests per day: 50 requests per day!</p>'); };`);
  const env = { ...process.env, QUOTE_NO_DOTENV: '1', QUOTE_BASE_SHA: '', TINYFISH_API_KEY: '', GITHUB_REPOSITORY: '', GITHUB_RUN_ID: '', PENDING_ARTIFACT_URL: 'https://github.com/owner/repo/actions/runs/1/artifacts/2' };
  const checked = spawnSync(process.execPath, ['--import', './mock.mjs', 'scripts/check-quotes.ts', '--json', 'report.json', 'data/demo/demo.json', 'data/demo/manual.json', 'data/demo/fresh.json', 'data/demo/error.json'], { cwd: root, encoding: 'utf8', env });
  assert.equal(checked.status, 1, checked.stderr);
  const report = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8'));
  assert.equal(report.pending.length, 3);
  for (const row of report.pending) {
    const stored = readFileSync(join(root, 'data/changes/pending', `${row.id}.json`), 'utf8');
    assert.deepEqual(JSON.parse(stored), row);
  }
  assert.equal(report.pending.find(p => p.entryId === 'demo').type, 'reduced');
  assert.equal(report.browser.length, 2);
  assert.ok(!report.pending.some(p => p.entryId === 'fresh'));
  mkdirSync(join(root, 'data/changes/confirmed'), { recursive: true });
  const path = 'data/changes/confirmed/demo.json';
  for (const [date, status] of [[today, 0], ['2000-01-01', 1]] as const) {
    writeFileSync(join(root, path), JSON.stringify({ status: 'confirmed', confirmedBy: 'Amit', verified_by: 'manual', date, fact: 'Limit', source: 'https://manual.test', new: { quote: 'Browser evidence' } }));
    const check = spawnSync(process.execPath, ['--import', './mock.mjs', 'scripts/check-quotes.ts', path], { cwd: root, encoding: 'utf8', env });
    assert.equal(check.status, status, check.stdout + check.stderr);
  }
  assert.equal(report.fetchErrors.length, 1);
  assert.deepEqual(report.passed, []);
  const rendered = spawnSync(process.execPath, ['scripts/recheck-report.ts', 'report.json'], { cwd: root, encoding: 'utf8', env });
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.match(rendered.stdout, /Billboard offers/);
  assert.match(rendered.stdout, /BROWSER entries overdue/);
  assert.match(rendered.stdout, /Fetch errors/);
  assert.match(rendered.stdout, /Quotes not found/);
  assert.match(rendered.stdout, /artifacts\/2/);
  assert.match(rendered.stdout, /<!-- report:[a-f0-9]+ -->/);
  assert.match(rendered.stdout, /\[.*?\.json\]\(https:\/\/github.com\/owner\/repo\/actions\/runs\/1\/artifacts\/2\)/);
  report.missing = Array(3000).fill(report.missing[0]);
  writeFileSync(join(root, 'report.json'), JSON.stringify(report));
  const large = spawnSync(process.execPath, ['scripts/recheck-report.ts', 'report.json'], { cwd: root, encoding: 'utf8', env });
  assert.equal(large.status, 0);
  assert.ok(large.stdout.length < 60000);
  assert.match(large.stdout, /Pending changes/);
});
