import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { monthRoundups, monthLabel } from '../src/lib/change-months.ts';

const c = (id: string, entryId: string, date: string) => ({ id, entryId, date }) as never;
test('groups by month, newest first, and lists ended offers without a change record', () => {
  const r = monthRoundups([c('a', 'x', '2026-12-08'), c('b', 'y', '2027-01-02')], [
    { id: 'x', name: 'X', noticed: '2026-12-08' }, { id: 'z', name: 'Z', noticed: '2026-12-10' }, { id: 'w', name: 'W', noticed: '2026-11-30' }, { id: 'old', name: 'Old', ended: '2022-11-28', noticed: '2026-12-10' },
  ]);
  assert.deepEqual(r.map((m) => m.month), ['2027-01', '2026-12', '2026-11']);
  assert.deepEqual(r[1].alsoEnded.map((g) => g.id), ['z']);
  assert.equal(r[0].changes.length, 1);
});
test('month label', () => assert.equal(monthLabel('2026-12'), 'December 2026'));
