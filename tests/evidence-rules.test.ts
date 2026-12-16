import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { entryFacts, changedFacts, recent, changedRows, staleBrowser } from '../scripts/evidence-rules.mjs';

const fact = (what, quote) => ({ what, quote, source: 'https://example.test' });
const entry = (limits, last_verified = '2026-12-10') => ({ limits, last_verified, signup: { card_required: {}, phone_required: {} }, regions: { restricted: {} } });
test('only added or changed individual facts require new review', () => {
  const before = entry([fact('old', 'old quote'), fact('other', 'other quote')]);
  const after = entry([fact('old', 'old quote'), fact('other', 'new quote')]);
  assert.deepEqual(changedFacts(entryFacts(after), entryFacts(before)).map(x => x.what), ['other']);
});
test('review date is valid, not future and within seven calendar days', () => {
  assert.equal(recent('2026-12-04', '2026-12-11'), true);
  assert.equal(recent('2026-12-03', '2026-12-11'), false);
  assert.equal(recent('2026-12-12', '2026-12-11'), false);
  assert.equal(recent('2026-02-30', '2026-12-11'), false);
});
test('history changes detect whole rows independent of ordering and duplicates', () => {
  const a = { id: 'a', quote: 'one' }, b = { id: 'b', quote: 'two' };
  assert.deepEqual(changedRows([b, { ...a, quote: 'new' }, b], [a, b]), [{ ...a, quote: 'new' }, b]);
});
test('browser misses appear only once stale, in stable order', () => {
  const items = [{ file: 'b', what: 'x' }, { file: 'a', what: 'y' }, { file: 'c', what: 'z' }];
  const dates = { a: '2026-12-03', b: '2026-12-03', c: '2026-12-04' };
  assert.deepEqual(staleBrowser(items, f => dates[f], '2026-12-11').map(x => x.file), ['a', 'b']);
});
test('checker rejects a new stale manual quote and prints its evidence', () => {
  const base = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const file = `tests/fixtures/evidence-transient-${process.pid}.json`;
  copyFileSync('tests/fixtures/evidence-old-manual.json', file);
  let result;
  try { result = spawnSync(process.execPath, ['scripts/check-quotes.ts', file], {
    encoding: 'utf8', env: { ...process.env, QUOTE_BASE_SHA: base, QUOTE_NO_DOTENV: '1', TINYFISH_API_KEY: '', GITHUB_STEP_SUMMARY: '' }
  }); } finally { unlinkSync(file); }
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /FAIL: last checked 2000-01-01/);
  assert.match(result.stdout, /absent quote/);
});
test('daily report surfaces browser-only stale evidence with a stable hash', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'stillfree-daily-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'data', 'tests/fixtures']) mkdirSync(join(root, dir), { recursive: true });
  for (const file of ['scripts/recheck-report.ts', 'scripts/evidence-rules.mjs', 'scripts/change-detection.ts', 'tests/fixtures/evidence-old-manual.json', 'tests/fixtures/report-day1.json', 'tests/fixtures/report-day2.json']) {
    copyFileSync(new URL(`../${file}`, import.meta.url), join(root, file));
  }
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  writeFileSync(join(root, 'data/spotlight.json'), '[]');
  const run = (file: string) => spawnSync(process.execPath, ['scripts/recheck-report.ts', file], { cwd: root, encoding: 'utf8' });
  const a = run('tests/fixtures/report-day1.json'), b = run('tests/fixtures/report-day2.json');
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  assert.match(a.stdout, /BROWSER entries overdue/);
  assert.doesNotMatch(a.stdout, /Billboard offers|Fetch errors|Quotes not found/);
  const digest = (output: string) => output.match(/<!-- report:([a-f0-9]+) -->/)?.[1];
  assert.ok(digest(a.stdout));
  assert.equal(digest(a.stdout), digest(b.stdout));
  console.log(`Browser-only fixture: stable report:${digest(a.stdout)} on two days`);
});
