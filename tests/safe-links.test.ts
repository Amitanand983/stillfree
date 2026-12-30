import test from 'node:test';
import assert from 'node:assert/strict';
import { unsafeLinks } from '../scripts/safe-links.ts';

test('accepts https links and ignores fields that are not links', () => {
  assert.deepEqual(unsafeLinks({ url: 'https://a.dev', sources: [{ url: 'https://a.dev/docs', title: 'javascript: a guide' }], quote: 'http://a.dev' }), []);
});

test('rejects anything else in a link field, however deep', () => {
  for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', ' https://a.dev', 'data:text/html,x', 'http://a.dev', '//a.dev', ''])
    assert.deepEqual(unsafeLinks([{ quickstart: { docs_url: bad } }]), ['/0/quickstart/docs_url must be an https:// link'], bad);
  assert.equal(unsafeLinks({ url: 'javascript:1', date_source: 'javascript:1', provider_url: 'javascript:1' }).length, 3);
});
