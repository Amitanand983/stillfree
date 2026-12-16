import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { checkFact, gateFact, report, loadExceptions } from './evidence-numbers.mjs';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('a simple contradictory numeric amount is a certain error', () => {
  const findings = checkFact({ value: '100 requests/day', quote: '100 requests per day', n: { amount: 200, unit: 'requests', per: 'day' } });
  assert.ok(findings.some(x => x.severity === 'error' && x.field === 'n.amount'));
});

test('converts shorthand and storage and time quantities', () => {
  for (const [value, amount, unit] of [['1M tokens/day', 1e6, 'tokens'], ['1 lakh requests/day', 1e5, 'requests'], ['360 MB per day', .36, 'gb_storage'], ['2 hours per month', 120, 'build_minutes']]) {
    const r = checkFact({ value, quote: value, n: { amount, unit, per: value.includes('month') ? 'month' : 'day' } });
    assert.ok(!r.some(x => x.field === 'n.amount'), JSON.stringify(r));
  }
});

test('warns on ambiguous period, currency and denominator', () => {
  const r = checkFact({ value: '€2 per 1K tokens on one plan', quote: 'Example rates: €2 per 1K tokens; another plan may differ', price: { amount: 2, currency: 'USD', per: 1000000, unit: 'tokens' }, n: { amount: 1000, unit: 'tokens', per: 'day' } });
  for (const field of ['price.currency', 'price.per', 'n.per']) assert.ok(r.some(x => x.field === field && x.severity === 'warning'), field);
});

test('explicit identical rates reject a wrong unit and period', () => {
  const r = checkFact({ value: '100 requests/day', quote: '100 requests per day', n: { amount: 100, unit: 'tokens', per: 'month' } });
  for (const field of ['n.unit', 'n.per']) assert.ok(r.some(x => x.field === field && x.severity === 'error'), field);
});

test('explicit identical prices reject mismatched currency, price and denominator', () => {
  const r = checkFact({ value: '€2 per 1K tokens', quote: '€2 per 1K tokens', price: { amount: 3, currency: 'USD', per: 1000000, unit: 'tokens' } });
  for (const field of ['price.currency', 'price.amount', 'price.per']) assert.ok(r.some(x => x.field === field && x.severity === 'error'), field);
});

test('unrelated numbers cannot silently support a different rate or price', () => {
  const text = '100 requests and 1 token per day; €3 per 1K tokens or €2 per 1M characters';
  const r = checkFact({ quote: text, value: text, n: { amount: 100, unit: 'tokens', per: 'day' }, price: { amount: 2, currency: 'EUR', per: 1000, unit: 'tokens' } });
  for (const field of ['n.association', 'price.association']) assert.ok(r.some(x => x.field === field && x.severity === 'warning'), field);
});

test('equal quantities for different units or periods are still ambiguous', () => {
  const text = '100 requests per day and 100 tokens per month';
  const r = checkFact({ quote: text, value: text, n: { amount: 100, unit: 'tokens', per: 'day' } });
  assert.ok(r.some(x => x.field === 'n.association' && x.severity === 'warning'));
});

test('a matching complete rate in prose does not warn about an unrelated quantity', () => {
  const text = '100 requests per day and 1 token per day; €3 per 1K tokens or €2 per 1M characters';
  const r = checkFact({ quote: text, value: text, n: { amount: 100, unit: 'requests', per: 'day' }, price: { amount: 3, currency: 'EUR', per: 1000, unit: 'tokens' } });
  assert.ok(!r.some(x => x.field.endsWith('.association')));
});

test('a table with other numbers remains a warning, not a certain error', () => {
  const r = checkFact({ value: '100', quote: 'Model 100 500', quote_context: 'requests per day', n: { amount: 200, unit: 'requests', per: 'day' } });
  assert.ok(r.some(x => x.field === 'n.amount' && x.severity === 'warning'));
});


// Gate on facts a change adds or edits, using a copy of a real catalog entry.
const repo = fileURLToPath(new URL('..', import.meta.url));
const script = fileURLToPath(new URL('./evidence-numbers.mjs', import.meta.url));
function realEntry() {
  for (const c of readdirSync(join(repo, 'data')).sort()) {
    if (!statSync(join(repo, 'data', c)).isDirectory()) continue;
    for (const f of readdirSync(join(repo, 'data', c)).sort()) {
      const rel = `data/${c}/${f}`;
      const e = JSON.parse(readFileSync(join(repo, rel), 'utf8'));
      const limits = e.limits || [];
      if (limits.filter(l => l.n).length >= 2 && limits.some(l => l.price)) return { rel, entry: e };
    }
  }
  throw new Error('no real entry with amounts and a price');
}
const corrupt = (e) => ({ ...e, limits: e.limits.map(l => ({ ...l,
  ...(l.n ? { n: { ...l.n, amount: l.n.amount * 1000 + 7 } } : {}),
  ...(l.price ? { price: { ...l.price, currency: l.price.currency === 'USD' ? 'EUR' : 'USD' } } : {}) })) });
function scratch(t, rel, base, work) {
  const root = mkdtempSync(join(tmpdir(), 'stillfree-numbers-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...a], { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  mkdirSync(join(root, rel, '..'), { recursive: true });
  if (base) writeFileSync(join(root, rel), JSON.stringify(base, null, 2));
  git('commit', '-q', '--allow-empty', '-m', 'base');
  if (base) { git('add', '-A'); git('commit', '-q', '-m', 'entry'); }
  const sha = git('rev-parse', 'HEAD');
  writeFileSync(join(root, rel), JSON.stringify(work, null, 2));
  const env = { ...process.env }; delete env.QUOTE_BASE_SHA;
  const run = spawnSync(process.execPath, [script, '--strict', '--base', sha, rel], { cwd: root, encoding: 'utf8', env });
  const lines = run.stdout.trim().split('\n').map(l => JSON.parse(l));
  return { root, sha, run, findings: lines.filter(l => l.field), summary: lines.at(-1).summary };
}

test('corrupting amounts and currencies in a copy of a real entry fails the gate', (t) => {
  const { rel, entry } = realEntry();
  const { run, findings, summary } = scratch(t, rel, entry, corrupt(entry));
  assert.equal(run.status, 1, run.stdout + run.stderr);
  const errors = findings.filter(f => f.severity === 'error');
  for (const [i, l] of entry.limits.entries()) {
    if (l.n) assert.ok(errors.some(f => f.index === i && f.field === 'n.amount'), `n.amount ${l.what}`);
    if (l.price) assert.ok(errors.some(f => f.index === i && f.field === 'price.currency'), `price.currency ${l.what}`);
  }
  console.log(`Corrupted ${rel}: exit ${run.status}, ${summary.errors} errors on ${summary.changed} changed facts`);
});

test('the real entry itself passes the gate as a new file', (t) => {
  const { rel, entry } = realEntry();
  const { run, summary } = scratch(t, rel, null, entry);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(summary.errors, 0);
  assert.ok(summary.changed > 0);
});

test('an unchanged corrupted fact is reported, not failed', (t) => {
  const { rel, entry } = realEntry();
  const bad = corrupt(entry);
  const { run, findings, summary } = scratch(t, rel, bad, bad);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(summary.changed, 0);
  assert.ok(findings.some(f => f.field === 'n.amount' && f.severity === 'warning'));
});

test('a reviewed exception covers only its exact value and needs a reason', (t) => {
  const { rel, entry } = realEntry();
  const bad = corrupt(entry);
  const { root, sha } = scratch(t, rel, entry, bad);
  const i = bad.limits.findIndex(l => l.n);
  const fact = bad.limits[i];
  const exception = { entry: `${entry.category}/${entry.id}`, what: fact.what, field: 'n.amount', value: fact.n.amount, reason: 'test: amount stated in a table the quote cannot carry' };
  const covered = report([join(root, rel)], { base: sha, exceptions: loadExceptions([exception]) }).findings.filter(f => f.index === i && f.field === 'n.amount');
  assert.deepEqual(covered.map(f => f.severity), ['exception']);
  const moved = report([join(root, rel)], { base: sha, exceptions: loadExceptions([{ ...exception, value: fact.n.amount + 1 }]) }).findings.filter(f => f.index === i && f.field === 'n.amount');
  assert.deepEqual(moved.map(f => f.severity), ['error']);
  assert.throws(() => loadExceptions([{ ...exception, reason: ' ' }]), /reason/);
  assert.throws(() => loadExceptions([{ ...exception, field: 'n.unit' }]), /field/);
});

test('the reviewed exception list is valid', () => {
  const list = JSON.parse(readFileSync(new URL('./evidence-number-exceptions.json', import.meta.url), 'utf8'));
  assert.doesNotThrow(() => loadExceptions(list));
});

test('a number only supports an amount in its own unit, and only exactly', () => {
  const fails = (quote, n) => gateFact({ quote, value: quote, n }).some(x => x.field === 'n.amount');
  assert.ok(fails('1 TB storage', { amount: 1, unit: 'gb_storage', per: 'month' }), '1 TB is not 1 GB');
  assert.ok(!fails('1 TB storage', { amount: 1000, unit: 'gb_storage', per: 'month' }), '1 TB is 1000 GB');
  assert.ok(!fails('500 MB storage', { amount: 0.5, unit: 'gb_storage', per: 'month' }), '500 MB is 0.5 GB');
  assert.ok(fails('60 audio minutes monthly', { amount: 60, unit: 'audio_hours', per: 'month' }), '60 minutes is not 60 hours');
  assert.ok(!fails('60 audio minutes monthly', { amount: 1, unit: 'audio_hours', per: 'month' }), '60 minutes is 1 hour');
  assert.ok(!fails('100 requests per minute', { amount: 100, unit: 'requests', per: 'minute' }), 'a rate is not a time span');
  assert.ok(fails('1 billion tokens per month', { amount: 1000000001, unit: 'tokens', per: 'month' }), '1,000,000,001 is not 1 billion');
  assert.ok(!fails('1 billion tokens per month', { amount: 1e9, unit: 'tokens', per: 'month' }));
});

test('the command refuses to run without a base in CI', (t) => {
  const { rel, entry } = realEntry();
  const { root } = scratch(t, rel, entry, entry);
  const env = { ...process.env, CI: 'true' }; delete env.QUOTE_BASE_SHA;
  for (const args of [[], ['--base', '']]) {
    const run = spawnSync(process.execPath, [script, '--strict', ...args, rel], { cwd: root, encoding: 'utf8', env });
    assert.notEqual(run.status, 0, `${args.join(' ')}: ${run.stdout}`);
    assert.match(run.stderr, /base/);
  }
});
