import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restrictionFact } from '../src/lib/restriction.ts';

const fact = (kind: string, quote: string) => ({ kind, quote, source: 'https://example.test' });

test('the line stating the restriction wins over one that only mentions a commercial licence', () => {
  const e = { use: 'personal', limits: [fact('watch', 'Everything in free, plus Commercial License'), fact('eligibility', 'The free plan cannot be used for any commercial purpose.')] };
  assert.match(restrictionFact(e)!.quote, /cannot/);
});
test('no restriction quote for an entry that is not marked personal', () => {
  assert.equal(restrictionFact({ limits: [fact('watch', 'non-commercial use only')] }), undefined);
});
