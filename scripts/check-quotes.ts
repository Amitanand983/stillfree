// Judge helper: fetches each source URL and checks every quote appears on it.
// Run: node scripts/check-quotes.ts [--json report.json] [data/llm-apis/groq.json ...]   (default: all entries)
// --json writes a machine-readable summary (missing quotes, BROWSER entries, fetch errors, entries that passed) for the daily check.
// "MISSING" means the quote wasn't found in the raw HTML. Pages rendered by JavaScript
// can produce false misses: check those by hand in a browser before marking anything verified.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { entryFacts, changedFacts, changedRows, recent } from './evidence-rules.mjs';
import { appendFileSync } from 'node:fs';

import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const norm = (s: string) =>
  s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;|&#34;/g, '"')
   .replace(/&#39;|&#x27;|&rsquo;|&lsquo;|[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-')
   .replace(/\\n|\\"/g, ' ').replace(/[*_`|]/g, ' ').replace(/\s+/g, ' ').toLowerCase().trim();

const args = process.argv.slice(2);
const prBase = process.env.QUOTE_BASE_SHA || '';
if (prBase && !/^[a-f0-9]{40,64}$/i.test(prBase)) throw new Error('Invalid QUOTE_BASE_SHA');
function baseJson(file: string, fallback: unknown) {
  const exists = execFileSync('git', ['ls-tree', '--name-only', prBase, '--', file], { cwd: root, encoding: 'utf8' }).trim();
  if (!exists) return fallback;
  return JSON.parse(execFileSync('git', ['show', `${prBase}:${file}`], { cwd: root, encoding: 'utf8' }));
}
const review: string[] = [];
const safe = (s: unknown) => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|');
function reviewFact(file: string, what: string, quote: string, source: string, status: string) {
  review.push(`| ${safe(file)} | ${safe(what)} | ${safe(source)} | ${safe(quote)} | ${safe(status)} |`);
}
let jsonPath = '';
const ji = args.indexOf('--json');
if (ji >= 0) jsonPath = args.splice(ji, 2)[1] ?? '';
const confirmed = args.filter(a => /^data\/changes\/confirmed\/[^/]+\.json$/.test(a));
let files = args.filter((a) => !/changes|graveyard/.test(a));
if (!args.length) {
  const d = join(root, 'data');
  for (const c of readdirSync(d)) if (statSync(join(d, c)).isDirectory())
    for (const f of readdirSync(join(d, c))) if (f.endsWith('.json')) files.push(`data/${c}/${f}`);
}

const cache = new Map<string, string>();
const raw = new Map<string, string>();
async function page(url: string) {
  if (!cache.has(url)) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'stillfree-quote-check/0.1' }, redirect: 'follow' });
      if (r.ok) { const html = await r.text(); raw.set(url, html); cache.set(url, norm(html)); }
      else cache.set(url, `__HTTP_${r.status}`);
    } catch (e) { cache.set(url, `__ERR ${(e as Error).message}`); }
  }
  return cache.get(url)!;
}

// Pages that need JavaScript: if TINYFISH_API_KEY is set (in .env locally, or as a CI secret), read the
// rendered page through TinyFetch and check the quote there too. Without a key, nothing changes.
const envFile = (() => { if (process.env.QUOTE_NO_DOTENV) return ''; try { return readFileSync(join(root, '.env'), 'utf8'); } catch { return ''; } })();
const TF_KEY = process.env.TINYFISH_API_KEY || envFile.match(/^TINYFISH_API_KEY=\s*"?([^"\n]+)"?/m)?.[1] || '';
const rendered = new Map<string, string>();
async function renderedPage(url: string) {
  if (!TF_KEY) return '';
  if (!rendered.has(url)) {
    try {
      const r = await fetch('https://api.fetch.tinyfish.ai', { method: 'POST', headers: { 'X-API-Key': TF_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: [url], format: 'markdown', purpose: 'Check that a quoted free-tier limit still appears on the official page.' }) });
      const j = r.ok ? await r.json() : {};
      rendered.set(url, norm(j.results?.[0]?.text ?? ''));
    } catch { rendered.set(url, ''); }
  }
  return rendered.get(url)!;
}

// The daily check reads every page, and almost all of its time is waiting for them. Read them ahead,
// several at once, to save Actions minutes: plain pages one at a time per site, rendered pages four at a
// time (TinyFetch allows 150 a minute). Only good answers are kept. The checks below read anything that
// failed here again, one at a time as before, so reading ahead can't turn into a missing quote.
async function atOnce(jobs: (() => Promise<unknown>)[], size: number) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: size }, async () => { for (let job; (job = queue.shift()); ) await job(); }));
}
async function readAhead(wanted: { quote?: string; source?: string }[]) {
  const pages = wanted.filter((w): w is { quote: string; source: string } => !!w.quote && !!w.source);
  const sites = new Map<string, Set<string>>();
  for (const { source } of pages) {
    const host = URL.canParse(source) ? new URL(source).host : source;
    sites.set(host, (sites.get(host) ?? new Set()).add(source));
  }
  await atOnce([...sites.values()].map((urls) => async () => { for (const url of urls) await page(url); }), 8);
  const needRender = new Set(pages.filter((w) => !cache.get(w.source)!.includes(norm(w.quote))).map((w) => w.source));
  if (TF_KEY) await atOnce([...needRender].map((url) => () => renderedPage(url)), 4);
  for (const [url, text] of cache) if (text.startsWith('__')) cache.delete(url);
  for (const [url, text] of rendered) if (!text) rendered.delete(url);
}

let bad = 0, manual = 0, viaRender = 0;
const missing: { file: string; what: string; quote: string; source: string }[] = [];
const browser: { file: string; what: string }[] = [];
const fetchErrors = new Map<string, string>();
// Entries whose every quote was found today: the daily check moves their last_verified to today.
const passed: string[] = [];
const pending = new Map<string, any>();
const makePending = jsonPath ? (await import('./change-detection.ts')).makePending : null;
const today = new Date().toISOString().slice(0, 10);
function flag(e: any, fact: any, reason: string) {
  if (!makePending || !fact?.source || !fact?.quote) return;
  const item = makePending({ entry: e, fact, date: today, reason, html: raw.get(fact.source) || '' });
  const previous = pending.get(item.id);
  if (previous && !previous.reviewReason.includes(reason)) previous.reviewReason += `; ${reason}`;
  else if (!previous) pending.set(item.id, item);
}
const spotlightIds = jsonPath ? new Set(JSON.parse(readFileSync(join(root, 'data/spotlight.json'), 'utf8')).map((p: any) => p.id)) : new Set();
if (!args.length) {
  const read = (f: string) => JSON.parse(readFileSync(join(root, f), 'utf8'));
  await readAhead([
    ...files.flatMap((f) => entryFacts(read(f))),
    ...['data/changes.json', 'data/graveyard.json'].flatMap(read).flatMap((r: any) => [r, { quote: r.date_quote, source: r.date_source }]),
  ]);
}
for (const f of files) {
  const e = JSON.parse(readFileSync(join(root, f), 'utf8'));
  const allFacts = entryFacts(e);
  const facts = prBase ? changedFacts(allFacts, entryFacts(baseJson(f, {}))) : allFacts;
  console.log(`\n${f}`);
  let allFound = true;
  for (const fact of facts) {
    const { what, quote, source: src } = fact;
    const body = await page(src);
    let ok = !body.startsWith('__') && body.includes(norm(quote));
    let how = 'ok     ';
    if (!ok && (await renderedPage(src)).includes(norm(quote))) { ok = true; viaRender++; how = 'ok (js)'; }
    // verified_by "manual": the page needs JavaScript, so it was checked in a browser.
    const failed = !ok && body.startsWith('__');
    const byHand = !ok && e.verified_by === 'manual';
    // A browser-checked page that blocks scripts is expected, not news: only report other fetch errors.
    if (failed && !byHand) fetchErrors.set(src, body.slice(2).replace(/^HTTP_/, 'HTTP ').replace(/^ERR /, ''));
    if (byHand) {
      manual++; browser.push({ file: f, what });
      if (prBase) {
        const fresh = recent(e.last_verified);
        reviewFact(f, what, quote, src, fresh ? `manual review required; checked ${e.last_verified}` : `FAIL: last checked ${e.last_verified}`);
        if (!fresh) bad++;
      }
    }
    else if (!ok) { bad++; if (!failed) missing.push({ file: f, what, quote, source: src }); }
    if (!ok) allFound = false;
    if (!ok && (!byHand || !recent(e.last_verified) || spotlightIds.has(e.id))) {
      flag(e, fact, failed ? 'Source fetch failed' : byHand ? 'Manual quote not found' : 'Quote not found');
    }
    console.log(`  ${ok ? how : byHand ? 'BROWSER' : body.startsWith('__') ? body.slice(2, 12).padEnd(7) : 'MISSING'} ${what}`);
  }
  if (allFound && facts.length && !(e.ends?.date && e.ends.date < today)) passed.push(f);
  if (e.ends?.date && e.ends.date < today) {
    const endFact = allFacts.find((x: any) => x.what === 'ends');
    flag(e, endFact, 'Offer end date has passed');
  }
  if (spotlightIds.has(e.id) && !allFound) {
    for (const fact of allFacts) if (pending.has(makePending!({ entry: e, fact, date: today, reason: '', html: '' }).id)) flag(e, fact, 'Billboard offer requires review');
  }
}
// Confirmed change records are not entries: only their new evidence is current.
for (const f of confirmed) {
  const row = JSON.parse(readFileSync(join(root, f), 'utf8'));
  const before = prBase ? baseJson(f, {}) as any : {};
  if (prBase && JSON.stringify(row.new) === JSON.stringify(before.new) && row.source === before.source) continue;
  const q = row.new?.quote;
  if (!q || !row.source) { bad++; reviewFact(f, row.fact, q || '', row.source || '', 'FAIL: missing new evidence'); continue; }
  const body = await page(row.source);
  const ok = !body.startsWith('__') && body.includes(norm(q)) || (await renderedPage(row.source)).includes(norm(q));
  const byHand = row.verified_by === 'manual' && row.status === 'confirmed' && row.confirmedBy === 'Amit' && recent(row.date);
  if (!ok) {
    if (!byHand) bad++;
    reviewFact(f, row.fact, q, row.source, byHand ? `manual review required; checked ${row.date}` : 'FAIL: new quote not found');
  }
  console.log(`  ${ok ? 'ok' : byHand ? 'BROWSER' : 'MISSING'} ${f} new quote`);
}
// History: "What changed" and "No longer free" quote what a page said on a date. Pages move on after
// that, so a missing quote on an unchanged row is only reported. A new or edited row whose quote isn't
// found is listed for a person and fails unless its own check date (graveyard `checked`, changes `date`)
// is at most seven days old, the same rule as manual entries.
if (!args.length || args.some((a) => /changes|graveyard/.test(a))) {
  for (const f of ['data/changes.json', 'data/graveyard.json']) {
    if (args.length && !args.includes(f)) continue;
    console.log(`\n${f} (history)`);
    const rows = JSON.parse(readFileSync(join(root, f), 'utf8'));
    const changed = prBase ? changedRows(rows, baseJson(f, [])) : [];
    for (const r of prBase ? changed : rows) {
      const checkedOn = f === 'data/changes.json' ? r.date : r.checked;
      for (const [q, src] of [[r.quote, r.source], [r.date_quote, r.date_source]] as [string, string][]) {
        if (!q) continue;
        const ok = (await page(src)).includes(norm(q)) || (await renderedPage(src)).includes(norm(q));
        if (!ok && changed.includes(r)) {
          const fresh = recent(checkedOn);
          reviewFact(f, r.name ?? r.provider, q, src, fresh ? `history: manual review required; checked ${checkedOn}` : `FAIL: history quote not found; checked ${checkedOn ?? 'not stated'}`);
          if (!fresh) bad++;
        }
        console.log(`  ${ok ? 'ok     ' : 'HISTORY'} ${r.name ?? r.provider}`);
      }
    }
  }
}
if (review.length) {
  const summary = ['### Evidence requiring manual review', '', '| File | Fact | Source | Quote | Status |', '| --- | --- | --- | --- | --- |', ...review, ''].join('\n');
  console.log(`\n${summary}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
}
if (viaRender) console.log(`\n${viaRender} quote(s) found on the rendered page (TinyFetch), not in the raw HTML.`);
if (manual) console.log(`\n${manual} quote(s) on JavaScript pages: re-check these in a browser (entries marked verified_by "manual").`);
console.log(`${bad ? `✗ ${bad} quote(s) need a manual check` : '✓ all other quotes found on their source pages'}`);
if (jsonPath) {
  const queue = join(root, 'data/changes/pending');
  if (pending.size) mkdirSync(queue, { recursive: true });
  for (const item of pending.values()) {
    writeFileSync(join(queue, `${item.id}.json`), JSON.stringify(item, null, 2) + '\n');
  }
  const fetchErrorList = [...fetchErrors].map(([source, error]) => ({ source, error }));
  writeFileSync(jsonPath, JSON.stringify({ checkedAt: new Date().toISOString(), passed, missing, browser, fetchErrors: fetchErrorList, pending: [...pending.values()] }, null, 2) + '\n');
}
if (bad) process.exit(1);
