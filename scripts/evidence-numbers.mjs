// Numeric evidence check. For facts a change adds or edits (compared with a git
// base), a structured amount or price currency that cannot be found in the
// quote, value or quote context fails. Everything else is an advisory report:
// prose, table layout and conversions can need human interpretation.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { changedRows } from './evidence-rules.mjs';

const scales = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, lakh: 1e5, lakhs: 1e5, b: 1e9, billion: 1e9 };
function numbers(text) {
  return [...text.matchAll(/(?<![\w.])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:thousand|million|billion|lakhs?|[kmb])?(?![\w])/gi)].map(m => {
    const parts = m[0].trim().match(/^([\d,.]+)\s*(.*)$/);
    return Number(parts[1].replaceAll(',', '')) * (scales[parts[2].toLowerCase()] || 1);
  });
}
const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
// Equal up to floating-point rounding only: 1,000,000,001 is not "1 billion".
const close = (a, b) => Math.abs(a-b) <= 4 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
const num = (s) => Number(s.replaceAll(',', ''));
const sizeRe = /(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s*(TB|TiB|GB|GiB|MB|MiB)\b/gi;
// "60 audio minutes", "2 hours"; one descriptive word may sit between, but not "per 60 minutes" style rates.
const timeRe = /(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s*(?:(?!per\b|a\b|an\b|each\b)[a-z]+\s+)?(minutes?|hours?)\b/gi;
const sizeGb = { tb: [1000, 1024], tib: [1024], gb: [1], gib: [1], mb: [1/1000, 1/1024], mib: [1/1024] };
function amountMatches(amount, text, unit) {
  const isSize = unit === 'gb' || unit.startsWith('gb_');
  const isTime = /(^|_)(minutes|hours)$/.test(unit);
  // A number written with a size (or, for time facts, a time) unit supports the amount only
  // through that unit, so "1 TB" can't support 1 GB and "60 minutes" can't support 60 hours.
  let rest = text.replace(sizeRe, ' ');
  if (isTime) rest = rest.replace(timeRe, ' ');
  if (numbers(rest).some(n => close(n, amount))) return true;
  for (const m of rest.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/gi)) if (close(words[m[1].toLowerCase()], amount)) return true;
  if (isSize) for (const m of text.matchAll(sizeRe)) {
    const n = num(m[1]);
    if (sizeGb[m[2].toLowerCase()].some(f => close(n * f, amount))) return true;
  }
  if (isTime) for (const m of text.matchAll(timeRe)) {
    const n = num(m[1]); const given = m[2].toLowerCase().startsWith('hour') ? 'hours' : 'minutes';
    const want = unit.endsWith('hours') ? 'hours' : 'minutes';
    const value = given === want ? n : given === 'hours' ? n * 60 : n / 60;
    if (close(value, amount)) return true;
  }
  return false;
}
const currencies = { USD: /\$|\bUSD\b|\bUS dollars?\b/i, EUR: /€|\bEUR\b|\beuros?\b/i, GBP: /£|\bGBP\b|\bpounds?\b/i, INR: /₹|\bINR\b|\brupees?\b/i };
const currencyPattern = (code) => currencies[code] || new RegExp(`\\b${String(code).replace(/\W/g, '')}\\b`, 'i');
const aliases = {
  requests: /\b(requests?|reqs?|rpm|rpd)\b/i, tokens: /\b(tokens?|tpm|tpd)\b/i,
  gb_storage: /\b(storage|stored|disk|gb|mb|gib|mib)\b/i, gb_transfer: /\b(transfer|bandwidth|egress|gb|mb)\b/i,
  gb_ingest: /\b(ingest|gb|mb)\b/i, build_minutes: /\b(build|minutes?|mins?|hours?)\b/i,
  minutes: /\b(minutes?|mins?|hours?)\b/i, hours: /\b(hours?|hrs?|minutes?)\b/i,
  month: /\b(month|monthly|mo)\b/i, gb: /\b(gb|gib|gigabytes?)\b/i,
  credits_usd: /\b(usd|dollars?|credits?)\b|\$/i,
};
function unitPattern(unit) {
  if (aliases[unit]) return aliases[unit];
  const singular = unit.endsWith('s') ? unit.slice(0, -1) : unit;
  return new RegExp('\\b' + singular.replaceAll('_', '[ -]') + 's?\\b', 'i');
}
function periods(text) {
  const out = new Set();
  const re = /(?:\bper\s+(?:a\s+|1\s+)?|\/\s*|\beach\s+|\ba\s+)(second|minute|hour|day|week|month|year)s?\b|\b(daily|weekly|monthly|yearly|annually)\b/gi;
  for (const m of text.matchAll(re)) out.add((m[1] || ({daily:'day',weekly:'week',monthly:'month',yearly:'year',annually:'year'})[m[2].toLowerCase()]).toLowerCase());
  return out;
}
// Reviewed exceptions live in evidence-number-exceptions.json. Each one names an
// entry, a fact and a field, records the exact value it covers and says why the
// quote supports it. Changing that value makes the exception stop applying.
const exceptionFields = new Set(['n.amount', 'price.amount', 'price.amount_max', 'price.currency']);
export function loadExceptions(list) {
  if (!Array.isArray(list)) throw new Error('number exceptions must be an array');
  return list.map((x, i) => {
    const where = `number exception ${i + 1}`;
    if (!x || typeof x !== 'object') throw new Error(`${where} must be an object`);
    for (const k of ['entry', 'what', 'field', 'reason']) if (typeof x[k] !== 'string' || !x[k].trim()) throw new Error(`${where} needs a non-empty ${k}`);
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(x.entry)) throw new Error(`${where}: entry must be "category/id"`);
    if (!exceptionFields.has(x.field)) throw new Error(`${where}: field must be one of ${[...exceptionFields].join(', ')}`);
    if (!('value' in x) || (typeof x.value !== 'number' && typeof x.value !== 'string')) throw new Error(`${where} needs the exact value it covers`);
    return x;
  });
}
const exceptionsFile = new URL('./evidence-number-exceptions.json', import.meta.url);
export const exceptions = Object.freeze(loadExceptions(JSON.parse(readFileSync(exceptionsFile, 'utf8'))));
const fieldValue = (fact, field) => field.split('.').reduce((v, k) => v?.[k], fact);
function exceptionFor(list, entry, fact, field) {
  return list.find(x => x.entry === `${entry.category}/${entry.id}` && x.what === fact.what && x.field === field && fieldValue(fact, field) === x.value);
}

// Explicit single-rate or single-price evidence that disagrees is an error. For
// tables and prose, unrelated numbers and omitted qualifiers stay advisory.
const quantity = '(\\d[\\d,]*(?:\\.\\d+)?(?:\\s*(?:k|m|lakh))?)';
const rate = new RegExp(`^${quantity}\\s+(requests?|tokens?|emails?)\\s*(?:/|per\\s+)\\s*(second|minute|hour|day|week|month|year)s?$`, 'i');
const charge = new RegExp(`^(EUR|USD|€|\\$)\\s*${quantity}\\s*(?:/|per\\s+)\\s*(?:${quantity}\\s+)?(tokens?|requests?|emails?|months?|characters?|operations?)$`, 'i');
const singular = (s) => s.toLowerCase().replace(/s$/, '');
const quota = (m) => ({ amount: numbers(m[1])[0], unit: `${singular(m[2])}s`, per: m[3].toLowerCase() });
const cost = (m) => ({ currency: /€|eur/i.test(m[1]) ? 'EUR' : 'USD', amount: numbers(m[2])[0], per: m[3] ? numbers(m[3])[0] : 1, unit: singular(m[4]) === 'month' ? 'month' : `${singular(m[4])}s` });
function explicit(fact, pattern, parse) {
  if (fact.quote_context) return null;
  const q = (fact.quote || '').trim().match(pattern);
  const v = (fact.value || '').trim().match(pattern);
  if (!q || !v) return null;
  const expected = parse(q);
  return JSON.stringify(expected) === JSON.stringify(parse(v)) ? expected : null;
}
function paired(text, pattern, parse, expected) {
  const candidates = new RegExp(`(?<![\\w.])${pattern.source.slice(1, -1)}(?!\\w)`, 'gi');
  return [...text.matchAll(candidates)].some((match) => Object.entries(parse(match)).every(([k, val]) =>
    typeof val === 'number' ? close(val, expected[k]) : val === expected[k]));
}
export function checkFact(fact) {
  const result = [];
  const parts = [...new Set([fact.quote, fact.value, fact.quote_context].filter(Boolean))];
  const text = parts.join(' | ');
  // Quote and value often repeat the same single number; count repeated
  // quantities within an evidence fragment, but not across paraphrases.
  const multiple = parts.some(part => numbers(part).length > 1) || new Set(numbers(text)).size > 1;
  const add = (field, severity, message) => result.push({ field, severity, message });
  if (fact.n && !fact.n.unlimited) {
    const { amount, unit, per } = fact.n;
    const exact = explicit(fact, rate, quota);
    if (exact) {
      if (!close(amount, exact.amount)) add('n.amount', 'error', `amount ${amount} disagrees with explicit ${exact.amount}`);
      if (unit !== exact.unit) add('n.unit', 'error', `unit ${unit} disagrees with explicit ${exact.unit}`);
      if (per !== exact.per) add('n.per', 'error', `period ${per} disagrees with explicit ${exact.per}`);
    } else {
      if (!amountMatches(amount, text, unit)) add('n.amount', 'warning', `amount ${amount} not found in evidence or recognized conversion`);
      if (!unitPattern(unit).test(text)) add('n.unit', 'warning', `unit ${unit} not clearly present in evidence`);
      const ps = periods(text);
      if (!['cap','once'].includes(per) && !ps.has(per)) add('n.per', 'warning', ps.size ? `period ${per} differs from explicit ${[...ps].join(', ')}` : `period ${per} not explicit in evidence`);
      if (['cap','once'].includes(per) && ps.size) add('n.per', 'warning', `${per} has recurring periods in evidence: ${[...ps].join(', ')}`);
      if (!result.length && multiple && !paired(text, rate, quota, fact.n))
        add('n.association', 'warning', `multiple quantities; could not link ${amount} ${unit} to ${per}`);
    }
  }
  if (fact.price) {
    const p = fact.price;
    const exact = explicit(fact, charge, cost);
    if (exact) {
      for (const key of ['amount', 'amount_max', 'currency', 'unit', 'per']) {
        const expected = key === 'amount_max' ? exact.amount : exact[key];
        if (p[key] == null) continue;
        if (typeof expected === 'number' ? !close(p[key], expected) : p[key] !== expected)
          add(`price.${key}`, 'error', `${key} ${p[key]} disagrees with explicit ${expected}`);
      }
    } else {
      const before = result.length;
      for (const key of ['amount','amount_max']) if (p[key] != null && !amountMatches(p[key], text, p.unit)) add(`price.${key}`, 'warning', `${key} ${p[key]} not found in evidence`);
      if (!currencyPattern(p.currency).test(text)) add('price.currency', 'warning', `currency ${p.currency} not explicit in evidence`);
      if (!unitPattern(p.unit).test(text)) add('price.unit', 'warning', `unit ${p.unit} not clearly present in evidence`);
      if (p.per !== 1 && !numbers(text).some(n => close(n, p.per))) add('price.per', 'warning', `denominator ${p.per} not found in evidence`);
      if (result.length === before && multiple && (!paired(text, charge, cost, p) || (p.amount_max != null && !paired(text, charge, cost, { ...p, amount: p.amount_max }))))
        add('price.association', 'warning', `multiple quantities; could not link the amount and currency to ${p.per} ${p.unit}`);
    }
  }
  return result;
}
// The gate for facts a change adds or edits: every structured amount, allowing
// the conversions above, and the price currency must appear in the evidence.
export function gateFact(fact) {
  const text = [fact.quote, fact.value, fact.quote_context].filter(Boolean).join(' | ');
  const out = [];
  const add = (field, message) => out.push({ field, severity: 'error', message: `changed fact: ${message} in quote, value or quote context` });
  if (fact.n && !fact.n.unlimited && !amountMatches(fact.n.amount, text, fact.n.unit)) add('n.amount', `amount ${fact.n.amount} not found`);
  if (fact.price) {
    const p = fact.price;
    for (const key of ['amount', 'amount_max']) if (p[key] != null && !amountMatches(p[key], text, p.unit)) add(`price.${key}`, `${key} ${p[key]} not found`);
    if (!currencyPattern(p.currency).test(text)) add('price.currency', `currency ${p.currency} not found`);
  }
  return out;
}
function files(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).flatMap(e => e.isDirectory() ? files(resolve(path,e.name)) : e.name.endsWith('.json') ? [resolve(path,e.name)] : []);
}
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
// Base for "changed": --base, else QUOTE_BASE_SHA, else (locally) the merge base with
// origin/main. Working-tree edits always count as changes. With no base it stops
// rather than guessing: a wrong base would quietly mark PR facts as unchanged.
export function resolveBase(requested, cwd = process.cwd()) {
  const want = requested || process.env.QUOTE_BASE_SHA || '';
  if (want) return git(['rev-parse', '--verify', `${want}^{commit}`], cwd);
  if (process.env.CI || process.env.GITHUB_ACTIONS) throw new Error('evidence-numbers: no base commit in CI; pass --base <sha> or set QUOTE_BASE_SHA');
  try { return git(['merge-base', 'HEAD', 'origin/main'], cwd); }
  catch { throw new Error('evidence-numbers: cannot find origin/main to compare with; pass --base <revision>'); }
}
function baseEntry(base, file) {
  const top = git(['rev-parse', '--show-toplevel'], resolve(file, '..'));
  const rel = relative(top, file).split('\\').join('/');
  try { git(['cat-file', '-e', `${base}:${rel}`], top); } catch { return null; }
  return JSON.parse(git(['show', `${base}:${rel}`], top));
}
export function report(paths, { base = '', exceptions: allowed = exceptions } = {}) {
  const findings = []; let checked = 0, changed = 0;
  for (const file of paths.flatMap(files)) {
    const entry = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(entry.limits)) continue;
    const before = base ? baseEntry(base, file) : null;
    const fresh = new Set(base ? changedRows(entry.limits, Array.isArray(before?.limits) ? before.limits : []) : []);
    for (const [index, fact] of entry.limits.entries()) {
      if (!fact.n && !fact.price) continue;
      checked++;
      const isChanged = fresh.has(fact);
      if (isChanged) changed++;
      let items = checkFact(fact);
      if (isChanged) {
        const gate = gateFact(fact);
        items = [...items.filter(x => !gate.some(g => g.field === x.field)), ...gate];
      } else {
        // Unchanged facts are report-only.
        items = items.map(x => x.severity === 'error' ? { ...x, severity: 'warning', message: `${x.message} (unchanged fact, report only)` } : x);
      }
      for (const item of items) {
        const exception = exceptionFor(allowed, entry, fact, item.field);
        findings.push({ file: relative(process.cwd(),file), id: entry.id, index, what: fact.what, changed: isChanged, ...item, ...(exception ? { severity: 'exception', reason: exception.reason } : {}), value: fact.value, quote: fact.quote, quote_context: fact.quote_context || '', source: fact.source });
      }
    }
  }
  return { checked, changed, findings };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2); const strict = args.includes('--strict');
  const bi = args.indexOf('--base');
  const requested = bi >= 0 ? args.splice(bi, 2)[1] : '';
  if (bi >= 0 && !requested) throw new Error('--base needs a git revision');
  const paths = args.filter(a => a !== '--strict').map(p => resolve(p));
  const base = resolveBase(requested);
  const data = report(paths.length ? paths : [resolve('data')], { base });
  for (const item of data.findings) console.log(JSON.stringify(item));
  const errors = data.findings.filter(x => x.severity === 'error').length;
  console.log(JSON.stringify({ summary: { base, checked: data.checked, changed: data.changed, errors, warnings: data.findings.filter(x => x.severity === 'warning').length, exceptions: data.findings.filter(x => x.severity === 'exception').length } }));
  if (strict && errors) process.exitCode = 1;
}
