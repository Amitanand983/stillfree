import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('a daily review queue can coexist with validation, but cannot enter public history', t => {
  const dir = mkdtempSync(join(tmpdir(), 'stillfree-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ['scripts', 'src/lib', 'data', 'stacks', 'schema', 'package.json']) {
    cpSync(resolve(path), join(dir, path), { recursive: true, filter: p => !p.endsWith('/changes/pending') });
  }
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir');
  const validate = () => spawnSync(process.execPath, ['scripts/validate.ts'], { cwd: dir, encoding: 'utf8' });
  const file = (folder: string) => {
    const path = join(dir, 'data/changes', folder);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, 'review.json'), JSON.stringify({ status: 'pending', id: 'review' }));
  };
  file('pending');
  const result = validate();
  assert.equal(result.status, 0, result.stderr);
  file('confirmed');
  const bad = validate();
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /change record/);
});
