import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';

// Owner-only material belongs in private/ (gitignored). Git still tracks a file someone force-adds,
// so check the index and not only the ignore rules.
test('no owner-only files are tracked', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0');
  const ownerOnly = /^(?:private\/|docs\/(?:private-notes|idea|plan-next|queue|candidates-|what-changed|agent-tasks\/|proposals\/|x-posts\/|evidence\/|drafts\/|launch\/(?!good-first-issues\.md$)))|(?:^|\/)\.env(?:$|\.)/;
  assert.deepEqual(files.filter((f) => ownerOnly.test(f)), []);
});
