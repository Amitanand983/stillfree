import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dateBumpProblem, datesOnlyProblems } from '../scripts/dates-only.ts';

const entry = (date: string, value = '10 a day') => JSON.stringify({ id: 'a', limits: [{ value }], last_verified: date }, null, 2) + '\n';

test('a date bump is the only change that passes', () => {
  assert.equal(dateBumpProblem(entry('2026-12-10'), entry('2026-12-13'), '2026-12-13'), null);
  assert.match(dateBumpProblem(entry('2026-12-10'), entry('2026-12-13', '99 a day'), '2026-12-13')!, /more than/);
  assert.match(dateBumpProblem(entry('2026-12-10'), entry('2027-01-01'), '2026-12-13')!, /not 2026-12-13/);
  assert.match(dateBumpProblem(entry('2026-12-13'), entry('2026-12-13'), '2026-12-13')!, /forward/);
  assert.match(dateBumpProblem(entry('2026-12-10'), entry('2026-12-13') + ' ', '2026-12-13')!, /more than/);
});

test('the gate reads the real commit and refuses anything extra', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dates-only-'));
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const put = (path: string, text: string) => { mkdirSync(join(dir, path, '..'), { recursive: true }); writeFileSync(join(dir, path), text); };
  const commit = () => { git('add', '-A'); git('commit', '-qm', 'x'); return git('rev-parse', 'HEAD'); };
  const day = '2026-12-13';
  try {
    git('init', '-q');
    put('data/voice/a.json', entry('2026-12-10')); put('data/voice/b.json', entry('2026-12-10')); put('src/x.ts', '1\n');
    const base = commit();
    const after = (change: () => void) => { git('reset', '-q', '--hard', base); put('data/voice/a.json', entry(day)); change(); return datesOnlyProblems(base, commit(), day, dir); };
    assert.deepEqual(after(() => {}), []);
    assert.match(after(() => put('src/x.ts', '2\n')).join(), /src\/x\.ts: not an entry file/);
    assert.match(after(() => put('data/voice/c.json', entry(day))).join(), /c\.json: added/);
    assert.match(after(() => rmSync(join(dir, 'data/voice/b.json'))).join(), /b\.json: added, removed/);
    assert.match(after(() => put('data/voice/b.json', entry(day, 'changed'))).join(), /b\.json: changes more/);
    assert.match(after(() => put('data/changes.json', '[]\n')).join(), /not an entry file/);
    // Main moved on while the check ran: the branch is no longer one commit on top of it.
    git('reset', '-q', '--hard', base); put('data/voice/a.json', entry(day)); const head = commit();
    git('reset', '-q', '--hard', base); put('src/x.ts', '3\n'); const moved = commit();
    assert.match(datesOnlyProblems(moved, head, day, dir).join(), /main may have moved/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
