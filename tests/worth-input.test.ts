import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { worth, worthProblem } from '../src/lib/worth.ts';

// A free limit of 1M tokens a day, and a paid price of $0.50 per 1M tokens.
const free = (n: Record<string, unknown> = {}) => ({ what: 'Free tokens', value: '1M tokens a day', kind: 'limit', quote: 'q', source: 's', n: { amount: 1_000_000, unit: 'tokens', per: 'day', ...n } });
const paid = (price: Record<string, unknown> = {}) => ({ what: 'Paid tokens', value: '$0.50 per 1M tokens', kind: 'paid', quote: 'q', source: 's', price: { amount: 0.5, currency: 'USD', per: 1_000_000, unit: 'tokens', ...price } });
const entry = (over: { free?: Record<string, unknown>; paid?: Record<string, unknown>; worth?: unknown[] } = {}) => ({
  name: 'Test', limits: [free(over.free), paid(over.paid)], worth: over.worth ?? [{ free: 'Free tokens', price: 'Paid tokens' }],
});
const pair = { free: 'Free tokens', price: 'Paid tokens' };

test('a valid pair is priced from the provider\'s own quoted amounts', () => {
  const w = worth(entry());
  assert.ok(w);
  assert.equal(w.rows.length, 1);
  assert.equal(w.rows[0].monthly, 30_000_000);
  assert.equal(w.low, 15);
  assert.equal(w.high, 15);
  assert.equal(w.currency, 'USD');
});

test('a price with no positive quantity is refused, never shown as infinity', () => {
  for (const price of [{ per: 0 }, { per: -1_000_000 }, { per: undefined }, { per: NaN }]) {
    const e = entry({ paid: price });
    assert.match(worthProblem(e, pair) ?? '', /positive quantity per price/);
    assert.equal(worth(e), null);
  }
});

test('non-numeric, zero or negative amounts are refused', () => {
  for (const price of [{ amount: 0 }, { amount: -0.5 }, { amount: '0.5' }, { amount: NaN }, { amount_max: 0.1 }, { amount_max: 'x' }]) {
    const e = entry({ paid: price });
    assert.ok(worthProblem(e, pair), JSON.stringify(price));
    assert.equal(worth(e), null, JSON.stringify(price));
  }
  for (const n of [{ amount: -5 }, { amount: NaN }, { amount: '5' }]) {
    const e = entry({ free: n });
    assert.ok(worthProblem(e, pair), JSON.stringify(n));
    assert.equal(worth(e), null, JSON.stringify(n));
  }
});

test('inherited object names are not periods, units or prices', () => {
  // "constructor" and "toString" exist on every plain object, so they must not pass as known keys.
  const cases = [
    entry({ free: { per: 'constructor' } }),
    entry({ free: { per: 'toString' } }),
    entry({ free: { unit: 'constructor' } }),
    entry({ paid: { unit: 'toString' } }),
    entry({ paid: { unit: 'hasOwnProperty' } }),
  ];
  for (const e of cases) {
    assert.ok(worthProblem(e, pair), JSON.stringify(e.limits));
    assert.equal(worth(e), null);
  }
});

test('a pair that is malformed or names nothing is skipped, not a crash', () => {
  assert.ok(worthProblem(entry(), null as unknown as typeof pair));
  assert.ok(worthProblem(entry(), { free: 1, price: 'Paid tokens' } as unknown as typeof pair));
  assert.equal(worth(entry({ worth: [null] })), null);
  assert.equal(worth(entry({ worth: [{ free: 'Nope', price: 'Paid tokens' }] })), null);
  // A bad pair does not hide a good one.
  const mixed = worth(entry({ worth: [null, pair] }));
  assert.ok(mixed);
  assert.equal(mixed.rows.length, 1);
});

test('finite inputs that overflow when multiplied are refused, never shown as infinity', () => {
  // 1e308 a day is finite, but a month of it (x 30) is not.
  const daily = entry({ free: { amount: 1e308, per: 'day' } });
  assert.match(worthProblem(daily, pair) ?? '', /too large/);
  assert.equal(worth(daily), null);
  // A quantity per price so small that dividing by it overflows.
  const tiny = entry({ paid: { per: 5e-324, amount: 1 } });
  assert.match(worthProblem(tiny, pair) ?? '', /too large/);
  assert.equal(worth(tiny), null);
});

test('rows that are each finite but add up to infinity are refused as a total', () => {
  // Each row is worth 1e308 a month; two of them overflow when added.
  const e = entry({ free: { amount: 1e308, per: 'month' }, paid: { amount: 1, per: 1 }, worth: [pair, pair] });
  assert.equal(worthProblem(e, pair), null);
  assert.equal(worth(e), null);
});
