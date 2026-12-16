import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeEntry } from '../src/lib/fit-judge.ts';
import { unlimitedProblem } from '../src/lib/unlimited.ts';
import { worth, worthProblem } from '../src/lib/worth.ts';
import { checkFact, gateFact } from '../scripts/evidence-numbers.mjs';
import { sortOptions } from '../src/lib/sort.ts';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const n = { unlimited: true as const, unit: 'requests', per: 'month' };
const fact = { what: 'Requests', value: 'Unlimited', quote: 'Unlimited requests per month, subject to fair use', source: 'https://provider.test', n };
const need = { key: 'requests', unit: ['requests'], per: 'month' };
test('unlimited is compared without masking finite limits or commercial restrictions', () => {
  assert.equal(judgeEntry({ l: [n] }, [need], { requests: 100 }, false)?.state, 'fits');
  assert.equal(judgeEntry({ l: [n, { unit: 'requests', amount: 5, per: 'month' }] }, [need], { requests: 100 }, false)?.state, 'over');
  assert.equal(judgeEntry({ l: [n, { unit: 'requests', amount: 5, per: 'minute' }] }, [need], { requests: 100 }, false)?.state, 'partial');
  assert.equal(judgeEntry({ l: [{ ...n, per: 'cap' }] }, [need], { requests: 100 }, false)?.state, 'fits');
  assert.equal(judgeEntry({ l: [n], use: 'personal' }, [need], { requests: 100 }, true)?.state, 'personal');
});
test('unlimited evidence must assert the same unit in the quote', () => {
  assert.equal(unlimitedProblem(fact), null);
  for (const quote of ['Unlimited projects', 'Requests are not unlimited', 'Unlimited requests on the paid plan', 'The paid plan includes unlimited requests', 'Unlimited requests are not included', 'Unlimited projects. 100 requests']) assert.ok(unlimitedProblem({ ...fact, quote }), quote);
  assert.ok(unlimitedProblem({ ...fact, quote: '100 requests', quote_context: 'Unlimited requests' }));
  assert.ok(unlimitedProblem({ ...fact, quote: 'Unlimited requests are excluded from the free plan' }));
  assert.ok(unlimitedProblem({ ...fact, quote: 'Unlimited requests per day' }));
  assert.ok(unlimitedProblem({ ...fact, quote: 'Unlimited requests' }));
  assert.equal(unlimitedProblem({ ...fact, quote: 'Unlimited requests', quote_context: 'Monthly limit' }), null);
  assert.equal(unlimitedProblem({ ...fact, quote: 'All plans include unlimited API requests.', n: { ...n, per: 'cap' } }), null);
});
test('unlimited cannot be priced or treated as a missing numeric amount', () => {
  const paid = { what: 'Paid', value: '$1', kind: 'paid', price: { amount: 1, currency: 'USD' as const, per: 1, unit: 'requests' } };
  const e = { name: 'Provider', limits: [fact, paid], worth: [{ free: 'Requests', price: 'Paid' }] };
  assert.ok(worthProblem(e, e.worth[0]));
  assert.equal(worth(e), null);
  assert.ok(!checkFact(fact).some(x => x.field === 'n.amount'));
  assert.ok(!gateFact(fact).some(x => x.field === 'n.amount'));
});
test('schema discriminates unlimited from finite', () => {
  const ajv = new Ajv(); addFormats(ajv);
  const schema = JSON.parse(readFileSync(new URL('../schema/entry.schema.json', import.meta.url), 'utf8'));
  const validate = ajv.compile(schema.properties.limits.items.properties.n);
  assert.equal(validate(n), true);
  assert.equal(validate({ unit: 'requests', per: 'month', amount: 5 }), true);
  for (const invalid of [{ ...n, amount: 5 }, { ...n, unlimited: false }, { unit: 'requests', per: 'month' }]) assert.equal(validate(invalid), false);
});
test('sort compares unlimited above finite and preserves stricter finite limits', () => {
  const entries = [
    { id: 'a', limits: [fact] },
    { id: 'b', limits: [{ ...fact, n: { unit: 'requests', per: 'month', amount: 50 } }] },
    { id: 'c', limits: [fact, { ...fact, n: { unit: 'requests', per: 'month', amount: 5 } }] },
  ];
  const { values, options } = sortOptions(entries as any);
  const key = options[0].key;
  assert.ok(values.a[key].v > values.b[key].v);
  assert.equal(values.c[key].v, 5);
  assert.equal(JSON.parse(JSON.stringify(values)).a[key].v, Number.MAX_VALUE);
});
