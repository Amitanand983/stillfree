import { test } from 'node:test';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { confirmedRecords } from '../src/lib/change-records.ts';
import { makeDrafts } from '../scripts/draft-posts.ts';

const today = new Date().toISOString().slice(0, 10);
const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const record = { id: 'sample-change', entryId: 'sample', category: 'hosting', provider: 'Sample', fact: 'Requests', date: today, type: 'reduced', old: { value: '100 requests', quote: '100 requests per day' }, new: { value: '50 requests', quote: '50 requests per day' }, source: 'https://provider.test/pricing', status: 'confirmed', reviewReason: 'Checked both versions', confirmedBy: 'Amit' };

test('accepts confirmed records and rejects unsafe or unproved data', () => {
  assert.equal(confirmedRecords([record])[0].id, record.id);
  const bad = [
    { ...record, status: 'pending' }, { ...record, type: 'unverifiable' },
    { ...record, confirmedBy: 'Other' }, { ...record, id: '../oops' },
    { ...record, entryId: 'a/b' }, { ...record, source: 'javascript:alert(1)' },
    { ...record, source: 'https://user:pass@provider.test/' },
    { ...record, source: 'https://127.0.0.1/' }, { ...record, date: '2026-02-30' },
    { ...record, date: day(1) }, { ...record, old: null },
    { ...record, oldSource: 'javascript:alert(1)' },
    { ...record, type: 'moved', oldSource: undefined },
    { ...record, new: { value: '500 requests', quote: '50 requests' } },
    { ...record, new: { value: '50 GB', quote: '50 requests' } },
    { ...record, new: { value: '5', quote: '50 requests' } },
    { ...record, new: { value: '$50', quote: '€50' } },
    { ...record, new: { value: '50', quote: '$50' } },
    { ...record, new: { value: '50', quote: '$ 50' } },
    { ...record, new: { value: '5', quote: '5.0 requests' } },
    { ...record, new: { value: 'free', quote: 'not freedom' } },
    { ...record, reviewReason: '  ' }, { ...record, big: 'yes' },
  ];
  for (const row of bad) assert.throws(() => confirmedRecords([row]), JSON.stringify(row));
  assert.throws(() => confirmedRecords([record, record]), /duplicate/i);
  assert.equal(confirmedRecords([{ ...record, new: { value: '50  requests', quote: 'Includes 50 requests per day' } }]).length, 1);
});

test('weekly thread and big posts are bounded, literal, and date-relative', () => {
  const rows = confirmedRecords([
    { ...record, provider: 'Sample_Inc' },
    { ...record, id: 'old-change', date: day(-7) },
    { ...record, id: 'boundary', date: day(-6), type: 'increased' },
    { ...record, id: 'big-change', type: 'moved', oldSource: 'https://provider.test/old', big: true },
  ]);
  const drafts = makeDrafts(rows, new Date(`${today}T23:59:59Z`));
  assert.match(drafts['weekly.md'], /What’s still free/);
  assert.match(drafts['weekly.md'], /boundary/);
  assert.doesNotMatch(drafts['weekly.md'], /old-change/);
  assert.match(drafts['big-sample-change.md'], /Sample_Inc/);
  assert.doesNotMatch(drafts['big-sample-change.md'], /\\_/);
  assert.ok(drafts['big-big-change.md']);
  assert.equal(drafts['big-boundary.md'], undefined);
  for (const body of Object.values(drafts)) {
    for (const post of body.replace(/^<!--.*-->\n/, '').trim().split('\n\n---\n\n')) {
      assert.ok(Array.from(post).length <= 280);
      assert.match(post, /https:\/\/stillfree\.dev\/changes\//);
    }
  }
  assert.throws(() => makeDrafts([{ ...record, provider: 'x'.repeat(280) }] as any), /280/);
});

test('CLI writes isolated drafts, removes stale generated output and preserves handwritten files', () => {
  const base = mkdtempSync(join(tmpdir(), 'change-drafts-test-'));
  try {
    for (const dir of ['scripts', 'src/lib', 'data/changes/confirmed', 'docs/drafts']) mkdirSync(join(base, dir), { recursive: true });
    copyFileSync(fileURLToPath(new URL('../scripts/draft-posts.ts', import.meta.url)), join(base, 'scripts/draft-posts.ts'));
    copyFileSync(fileURLToPath(new URL('../src/lib/change-records.ts', import.meta.url)), join(base, 'src/lib/change-records.ts'));
    const drafts = join(base, 'docs/drafts');
    const input = join(base, 'data/changes/confirmed/sample-change.json');
    writeFileSync(input, JSON.stringify(record));
    const run = () => spawnSync(process.execPath, [resolve(base, 'scripts/draft-posts.ts')], { encoding: 'utf8' });
    let result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(join(drafts, 'change-weekly.md'), 'utf8'), /What’s still free/);
    assert.ok(existsSync(join(drafts, 'change-big-sample-change.md')));
    writeFileSync(join(drafts, 'change-big-handwritten.md'), 'my handwritten draft');
    rmSync(input);
    result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(drafts, 'change-weekly.md')), false);
    assert.equal(existsSync(join(drafts, 'change-big-sample-change.md')), false);
    assert.equal(readFileSync(join(drafts, 'change-big-handwritten.md'), 'utf8'), 'my handwritten draft');
    writeFileSync(input, JSON.stringify(record));
    writeFileSync(join(drafts, 'change-weekly.md'), 'handwritten weekly');
    result = run();
    assert.notEqual(result.status, 0);
    assert.equal(readFileSync(join(drafts, 'change-weekly.md'), 'utf8'), 'handwritten weekly');
    assert.equal(existsSync(join(drafts, 'change-big-sample-change.md')), false);
  } finally { rmSync(base, { recursive: true, force: true }); }
});
