import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const source = 'data:text/plain,published evidence';
const today = new Date().toISOString().slice(0, 10);
// A scratch repo whose base tree holds `before`; the working tree then holds `after`.
function gate(t: { after(fn: () => void): void }, before: Record<string, unknown>, after: Record<string, unknown>, args: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'stillfree-history-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'data/voice'), { recursive: true });
  for (const f of ['check-quotes.ts', 'evidence-rules.mjs']) copyFileSync(new URL(`../scripts/${f}`, import.meta.url), join(root, 'scripts', f));
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  const write = (files: Record<string, unknown>) => { for (const [file, data] of Object.entries(files)) writeFileSync(join(root, file), JSON.stringify(data)); };
  write(before);
  git('add', 'data');
  const base = git('write-tree');
  write(after);
  const summary = join(root, 'job-summary.md');
  const run = spawnSync(process.execPath, ['scripts/check-quotes.ts', ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, QUOTE_BASE_SHA: base, QUOTE_NO_DOTENV: '1', TINYFISH_API_KEY: '', GITHUB_STEP_SUMMARY: summary },
  });
  let output = '';
  try { output = readFileSync(summary, 'utf8'); } catch { /* nothing listed */ }
  return { run, output };
}

test('history gate lists fresh changed missing evidence but not unchanged historical misses', (t) => {
  const old = { date: '2000-01-01', provider: 'unchanged archived record', quote: 'old missing text', source };
  const drift = { name: 'edited archive record', quote: 'archived text', source, checked: '2000-01-01' };
  const unchanged = { what: 'unchanged manual fact', quote: 'missing old fact', source };
  const manual = { verified_by: 'manual', last_verified: '2000-01-01', limits: [unchanged] };
  const { run, output } = gate(t,
    { 'data/changes.json': [old], 'data/graveyard.json': [drift], 'data/voice/manual.json': manual },
    {
      'data/changes.json': [old, { date: today, provider: 'new absent claim', quote: 'new missing text', source }, { date: '2000-01-01', provider: 'new supported claim', quote: 'published evidence', source }],
      'data/graveyard.json': [{ ...drift, quote: 'changed missing text', checked: today }],
      'data/voice/manual.json': { ...manual, last_verified: today, limits: [unchanged, { what: 'fresh changed manual fact', quote: 'missing new fact', source }] },
    },
    ['data/changes.json', 'data/graveyard.json', 'data/voice/manual.json']);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(output, /data\/changes.json.*new absent claim.*new missing text.*manual review required; checked/);
  assert.match(output, /data\/graveyard.json.*edited archive record.*changed missing text.*manual review required; checked/);
  assert.match(output, /fresh changed manual fact.*manual review required; checked/);
  assert.doesNotMatch(output, /unchanged archived record|new supported claim|unchanged manual fact/);
  assert.match(run.stdout, /ok\s+new supported claim/);
  console.log('Fresh new and edited history misses listed without failing; unchanged miss ignored.');
});

test('an invented quote on a new or edited history row fails once its check date is stale', (t) => {
  const real = JSON.parse(readFileSync(new URL('../data/graveyard.json', import.meta.url), 'utf8'))[0];
  const invented = { ...real, quote: 'This free tier will run forever, guaranteed by the provider.', source, checked: '2000-01-01' };
  delete invented.date_quote; delete invented.date_source;
  const change = { date: '2000-01-01', provider: 'stale change', change: 'Ended.', quote: 'an invented change quote', source };
  const { run, output } = gate(t,
    { 'data/changes.json': [], 'data/graveyard.json': [] },
    { 'data/changes.json': [change], 'data/graveyard.json': [invented] },
    ['data/changes.json', 'data/graveyard.json']);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(output, new RegExp(`data/graveyard.json.*${real.name}.*guaranteed by the provider.*FAIL: history quote not found; checked 2000-01-01`));
  assert.match(output, /data\/changes.json.*stale change.*FAIL: history quote not found; checked 2000-01-01/);
  console.log(`Invented graveyard quote on a copy of ${real.id}: exit ${run.status}, listed for review.`);
});
