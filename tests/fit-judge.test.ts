import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeEntry } from '../src/lib/fit-judge.ts';

const bw = { key: 'bw', unit: ['gb_transfer'], per: 'month' };
const fn = { key: 'fn', unit: ['requests'], per: 'day' };
const limit = (unit: string, amount: number, per = 'month') => ({ unit, amount, per });
const needs = [bw, fn];
const vals = { bw: 10, fn: 100 };

test('missing need is partial, not fit', () => {
  const row = judgeEntry({ l: [limit('gb_transfer', 100)] }, needs, vals, false);
  assert.equal(row?.state, 'partial');
  assert.equal(row?.js[1].state, 'unknown');
});
test('no matching numeric evidence gives no card', () => {
  assert.equal(judgeEntry({ l: [limit('emails', 100)] }, needs, vals, false), null);
});
test('over takes precedence over missing', () => {
  assert.equal(judgeEntry({ l: [limit('gb_transfer', 1)] }, needs, vals, false)?.state, 'over');
});
test('personal restriction takes precedence only when commercial', () => {
  const e = { use: 'personal', l: [limit('gb_transfer', 1)] };
  assert.equal(judgeEntry(e, needs, vals, true)?.state, 'personal');
  assert.equal(judgeEntry(e, needs, vals, false)?.state, 'over');
  const fits = { use: 'personal', l: [limit('gb_transfer', 100)] };
  assert.equal(judgeEntry(fits, [bw], vals, false)?.state, 'fits');
  assert.equal(judgeEntry(fits, [bw], vals, true)?.state, 'personal');
});
test('one-off and short-term numbers produce cards without recurring assessment', () => {
  assert.equal(judgeEntry({ l: [limit('gb_transfer', 100, 'once')] }, needs, vals, false)?.state, 'once');
  assert.equal(judgeEntry({ l: [limit('gb_transfer', 100, 'minute')] }, needs, vals, false)?.state, 'unknown');
});
test('strictest comparable limit wins', () => {
  const result = judgeEntry({ l: [limit('gb_transfer', 100), limit('gb_transfer', 5)] }, [bw], vals, false);
  assert.equal(result?.state, 'over');
  assert.equal(result?.js[0].limit?.v, 5);
});
test('all entered needs must fit', () => {
  assert.equal(judgeEntry({ l: [limit('gb_transfer', 100), limit('requests', 100, 'day')] }, needs, vals, false)?.state, 'fits');
});
