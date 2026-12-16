import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicateEntryId } from '../scripts/entry-ids.ts';

test('a duplicate entry ID names both conflicting files', () => {
  const seen = new Map<string, string>();
  assert.equal(duplicateEntryId(seen, 'same-id', 'data/hosting/same-id.json'), undefined);
  assert.equal(duplicateEntryId(seen, 'different', 'data/voice/different.json'), undefined);
  assert.equal(duplicateEntryId(seen, 'same-id', 'data/voice/same-id.json'), 'data/voice/same-id.json: duplicate entry id "same-id" (already used by data/hosting/same-id.json)');
});
