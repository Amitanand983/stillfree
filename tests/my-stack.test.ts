import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createProject, addProvider, snapshotChanged, acknowledge, encodeShare, decodeShare, loadProjects, saveProjects, assessProvider, firstStackLimit, saveVersioned, limitingEvidence } from '../src/lib/my-stack.ts';

test('limiting evidence preserves model, quote, source and short-term rates', () => {
  const need = { key: 'llmreq', unit: ['requests'], per: 'day', cats: ['llm-apis'] };
  const p = createProject('A'); p.needs.llmreq = 100;
  const r = assessProvider({ category: 'llm-apis', free_type: 'free-tier' }, { l: [
    { unit: 'requests', per: 'day', amount: 1000, w: 'Requests (model A)', v: '1,000/day', q: 'daily quote', qc: 'Model A', s: 'https://example.com' },
    { unit: 'requests', per: 'minute', amount: 30, w: 'Requests (model A)', v: '30/min', q: 'rate quote', s: 'https://example.com' },
  ] }, [need], p);
  const facts = limitingEvidence(r.result);
  assert.equal(facts.first?.w, 'Requests (model A)');
  assert.equal(facts.first?.qc, 'Model A');
  assert.equal(facts.first?.q, 'daily quote');
  assert.equal(facts.rates[0].v, '30/min');
});

test('import rejects IDs not in the supplied catalogue including prototype keys', () => {
  const allowed = { providers: new Set(['one']), needs: new Set(['bw']) };
  const payload = (x: unknown) => encodeURIComponent(JSON.stringify(x));
  assert.equal(decodeShare(payload({ v: 1, providers: ['constructor'], needs: {}, commercial: false }), allowed), null);
  assert.equal(decodeShare(payload({ v: 1, providers: ['one'], needs: JSON.parse('{"__proto__":1}'), commercial: false }), allowed), null);
  assert.equal(decodeShare(payload({ v: 1, providers: ['one'], needs: { other: 1 }, commercial: false }), allowed), null);
  assert.equal(decodeShare(payload({ v: 1, providers: ['one'], needs: { bw: 5 }, commercial: false }), allowed)?.needs.bw, 5);
});

test('versioned saves reject concurrent changes without overwriting', () => {
  let raw: string | null = null;
  const storage = { getItem() { return raw; }, setItem(_key: string, value: string) { raw = value; } };
  const first = saveVersioned(storage, [createProject('A')], null);
  assert.equal(first.status, 'saved');
  const previous = raw;
  assert.equal(saveVersioned(storage, [createProject('B')], null).status, 'conflict');
  assert.equal(raw, previous);
});

test('snapshot ignores non-allowance facts but detects allowance changes', () => {
  const p = createProject('A');
  const e = { id: 'one', limits: [{ what: 'Requests', value: '10', kind: 'limit' }, { what: 'Paid', value: '$10', kind: 'paid' }] };
  addProvider(p, e);
  assert.equal(snapshotChanged(p.providers[0], { ...e, limits: [e.limits[0], { ...e.limits[1], value: '$20' }] }), false);
  assert.equal(snapshotChanged(p.providers[0], { ...e, limits: [{ ...e.limits[0], value: '5' }] }), true);
});

test('stack bottleneck excludes personal and temporary offers', () => {
  assert.equal(firstStackLimit([{ id: 'trial', ratio: 0.1, state: 'temporary' }, { id: 'personal', ratio: 0.2, state: 'personal' }, { id: 'good', ratio: 2, state: 'fits' }])?.id, 'good');
});

test('stack bottleneck chooses lowest comparable ratio across providers', () => {
  assert.equal(firstStackLimit([{ id: 'a', ratio: 4, state: 'fits' }, { id: 'b', ratio: 0.5, state: 'over' }, { id: 'c', ratio: undefined, state: 'unknown' }])?.id, 'b');
  assert.equal(firstStackLimit([{ id: 'a', ratio: undefined, state: 'unknown' }]), null);
});

test('assessment distinguishes temporary, commercial restriction and missing limits', () => {
  const need = { key: 'bw', unit: ['gb_transfer'], per: 'month', cats: ['hosting'] };
  const p = createProject('A'); p.needs = { bw: 10 }; p.commercial = true;
  const e = { id: 'one', category: 'hosting', free_type: 'free-tier', use: 'personal' };
  assert.equal(assessProvider(e, null, [need], p).state, 'personal');
  assert.equal(assessProvider({ ...e, use: undefined, free_type: 'trial' }, null, [need], p).state, 'temporary');
  assert.equal(assessProvider({ ...e, use: undefined }, null, [need], p).state, 'unknown');
});

test('assessment uses the strictest comparable limit and identifies the first resource', () => {
  const needs = [{ key: 'bw', unit: ['gb_transfer'], per: 'month', cats: ['hosting'] }, { key: 'fn', unit: ['requests'], per: 'day', cats: ['hosting'] }];
  const p = createProject('A'); p.needs = { bw: 10, fn: 100 };
  const e = { category: 'hosting', free_type: 'free-tier' };
  const result = assessProvider(e, { l: [{ unit: 'gb_transfer', per: 'month', amount: 20 }, { unit: 'requests', per: 'day', amount: 50 }] }, needs, p);
  assert.equal(result.state, 'over');
  assert.equal(result.result?.first?.need.key, 'fn');
});

test('corrupt stored projects are never accepted as an empty writable collection', () => {
  const storage = { getItem() { return '{broken'; }, setItem() { throw Error('unexpected'); } };
  assert.deepEqual(loadProjects(storage), { projects: [], available: false });
});

test('saving providers records allowance snapshots and detects changes until acknowledged', () => {
  const p = createProject('A');
  const e = { id: 'one', limits: [{ what: 'Requests', value: '10' }] };
  addProvider(p, e);
  assert.equal(snapshotChanged(p.providers[0], e), false);
  const changed = { ...e, limits: [{ what: 'Requests', value: '5' }] };
  assert.equal(snapshotChanged(p.providers[0], changed), true);
  acknowledge(p.providers[0], changed);
  assert.equal(snapshotChanged(p.providers[0], changed), false);
});

test('share omits project name and imports as a new unnamed project', () => {
  const p = createProject('private name');
  addProvider(p, { id: 'one', limits: [] });
  p.needs = { bw: 10 };
  const encoded = encodeShare(p);
  assert.ok(!decodeURIComponent(encoded).includes('private name'));
  const catalogue = { providers: new Set(['one']), needs: new Set(['bw']) };
  const imported = decodeShare(encoded, catalogue);
  assert.equal(imported.name, 'Imported stack');
  assert.deepEqual(imported.providers.map(x => x.id), ['one']);
  assert.equal(decodeShare('not valid', catalogue), null);
});

test('storage failure falls back without throwing', () => {
  const storage = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.deepEqual(loadProjects(storage), { projects: [], available: false });
  assert.equal(saveProjects(storage, [createProject('A')]), false);
});
