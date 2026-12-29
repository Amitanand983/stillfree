import { test } from 'node:test';
import assert from 'node:assert/strict';
import { started, expired, lastDay, LIVE_DAYS } from '../src/lib/community-dates.ts';
import { existsSync } from 'node:fs';
import raw from '../data/community.json' with { type: 'json' };

const at = (iso: string) => Date.parse(iso + 'T12:00:00Z');

test('an entry stays for 14 days, through the end of the last day, then drops out by itself', () => {
  assert.equal(LIVE_DAYS, 14);
  assert.equal(lastDay('2026-12-30'), '2027-01-13');
  assert.equal(expired('2026-12-30', at('2027-01-13')), false);
  assert.equal(expired('2026-12-30', Date.parse('2027-01-14T00:00:01Z')), true);
});

test('a future-dated pick does not show early', () => {
  assert.equal(started('2027-02-01', at('2026-12-30')), false);
  assert.equal(started('2026-12-30', at('2026-12-30')), true);
});

test('every pick in data/community.json has a valid date and is credited to the provider', () => {
  for (const r of raw) {
    assert.match(r.added, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(r.by, 'provider');
  }
});

test('every art file named in data/community.json exists in public/', () => {
  for (const r of raw as { id: string; art?: string }[]) {
    if (r.art) assert.ok(existsSync(new URL(`../public${r.art}`, import.meta.url)), `${r.id}: ${r.art}`);
  }
});
