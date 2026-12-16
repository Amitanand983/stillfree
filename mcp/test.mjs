// Smoke test: spawns the server against the local build in ../dist (via file://).
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(`${dist}/api/entries.json`)) execSync('npm run build', { cwd: root, stdio: 'inherit' });

const child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
  env: { ...process.env, STILLFREE_BASE_URL: pathToFileURL(dist).href },
  stdio: ['pipe', 'pipe', 'inherit'],
});
const pending = new Map();
createInterface({ input: child.stdout }).on('line', (l) => {
  const m = JSON.parse(l); // throws if anything but JSON hits stdout
  assert.equal(m.jsonrpc, '2.0');
  pending.get(m.id)?.(m);
});
let n = 0;
const call = (method, params) => new Promise((res, rej) => {
  const id = ++n;
  const t = setTimeout(() => rej(new Error(`timeout: ${method}`)), 10000);
  pending.set(id, (m) => { clearTimeout(t); res(m); });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
});
const FOOT = "Source: stillfree.dev (CC BY 4.0). Limits change; confirm on the provider's page before relying on them.";
const text = (r) => { assert.ok(!r.error, JSON.stringify(r.error)); const t = r.result.content[0].text; assert.ok(t.length > 40); assert.ok(t.trimEnd().endsWith(FOOT)); return t; };
let ok = 0; const pass = (m) => { ok++; console.log('ok -', m); };

let r = await call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
assert.equal(r.result.protocolVersion, '2024-11-05'); assert.equal(r.result.serverInfo.name, 'stillfree'); assert.ok(r.result.capabilities.tools); pass('initialize (echoes version)');
r = await call('initialize', { protocolVersion: '1999-01-01' }); assert.equal(r.result.protocolVersion, '2025-06-18'); pass('initialize (fallback version)');
child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
r = await call('ping'); assert.deepEqual(r.result, {}); pass('ping');
r = await call('tools/list'); const names = r.result.tools.map((t) => t.name).sort();
assert.deepEqual(names, ['check_offer_status', 'compare_free_tiers', 'get_free_stack', 'get_free_tier', 'list_categories', 'search_free_tiers']);
for (const t of r.result.tools) { assert.ok(t.description && t.inputSchema.type === 'object'); } pass('tools/list (6 tools)');
const tc = (name, args) => call('tools/call', { name, arguments: args });
let t = text(await tc('search_free_tiers', { query: 'llm', no_card_needed: true, limit: 3 })); assert.match(t, /Page: https:/); pass('search_free_tiers'); console.log(t.split('\n').slice(0, 8).join('\n'));
t = text(await tc('get_free_tier', { id: 'groq' })); assert.match(t, /Limits:/); pass('get_free_tier groq');
t = text(await tc('list_categories', {})); assert.match(t, /llm-apis[^:]*: \d+/); pass('list_categories');
t = text(await tc('get_free_stack', {})); assert.match(t, /ai-chat-app/); pass('get_free_stack (list)');
t = text(await tc('get_free_stack', { id: 'ai-chat-app' })); assert.match(t, /Main limit/); pass('get_free_stack ai-chat-app');
r = await tc('get_free_tier', { id: 'nope-xyz' }); assert.equal(r.result.isError, true); pass('unknown id -> isError result');
r = await call('nope/method'); assert.equal(r.error.code, -32601); pass('-32601 method not found');
r = await tc('get_free_tier', {}); assert.equal(r.error.code, -32602); pass('-32602 missing arg');
r = await call('tools/call', { name: 'zzz', arguments: {} }); assert.equal(r.error.code, -32602); pass('-32602 unknown tool');
for (const [name, args] of [
  ['get_free_tier', { id: null }], ['get_free_tier', { id: 1 }],
  ['get_free_stack', { id: false }], ['list_categories', { extra: true }],
  ['search_free_tiers', { no_card_needed: 'true' }],
  ['search_free_tiers', { free_type: 'bogus' }], ['search_free_tiers', { limit: 1.5 }],
  ['search_free_tiers', { limit: 0 }], ['search_free_tiers', { limit: 31 }],
  ['search_free_tiers', []], ['search_free_tiers', 'bad'],
]) {
  r = await tc(name, args); assert.equal(r.error?.code, -32602, `${name} ${JSON.stringify(args)}`);
}
pass('invalid input contracts (11 cases)');
assert.equal(text(await tc('search_free_tiers', { query: null, category: null, free_type: null, no_card_needed: null, limit: null })), text(await tc('search_free_tiers', {})));
assert.equal(text(await tc('get_free_stack', { id: null })), text(await tc('get_free_stack', {})));
assert.equal(text(await tc('list_categories', null)), text(await tc('list_categories', {})));
pass('null optional arguments behave as omitted');
for (const limit of [1, 30]) { r = await tc('search_free_tiers', { limit }); assert.ok(!r.error); }
pass('limit boundaries');
// Agents search in sentences, so filler words and one unmatched word must not empty the results.
t = text(await tc('search_free_tiers', { query: 'a free postgres for my app with no xyzzyword' })); assert.match(t, /No entry matches every word/); assert.match(t, /postgres/i);
t = text(await tc('search_free_tiers', { query: 'free' })); assert.match(t, /^\d+ matches, showing/); // only filler: still searches
t = text(await tc('search_free_tiers', { query: 'xyzzyword' })); assert.match(t, /^"xyzzyword" is not listed on stillfree/);
t = text(await tc('search_free_tiers', { query: 'groq' })); assert.match(t.split('\n\n')[1], /\[id: groq\]/); pass('sentence searches and best match first');
t = text(await tc('get_free_tier', { id: 'vercel' })); assert.match(t, /personal or non-commercial use only/);
const [freePart, paidPart] = t.split('Paid options (not free):'); assert.ok(paidPart.includes('Pro plan') && !freePart.includes('Pro plan')); pass('paid prices and personal-use limits are labelled');

// --- Ended offers, names, comparisons and structured data ---
const out = async (name, args) => { const x = await tc(name, args); text(x); assert.ok(x.result.structuredContent?.notice, name); return x.result; };
const api = (f) => JSON.parse(readFileSync(`${dist}/api/${f}.json`, 'utf8'));
const { entries } = api('entries'), { ended } = api('no-longer-free');
assert.ok(ended.length);
for (const g of ended) { // every ended offer, by id, by name, in search and in the status check
  for (const [name, args] of [['get_free_tier', { id: g.id }], ['get_free_tier', { id: g.name }], ['search_free_tiers', { query: g.name }], ['check_offer_status', { name: g.name }]]) {
    const { content: [{ text: x }] } = await out(name, args);
    assert.ok(x.startsWith(g.offer === 'promotion' ? 'PROMOTION ENDED' : 'NO LONGER FREE') && x.includes(g.quote) && x.includes(g.source), `${name} ${JSON.stringify(args)}`);
    assert.ok(x.includes(g.ended ? `Ended: ${g.ended}` : `we noticed on ${g.noticed}`));
  }
}
let o = await out('get_free_tier', { id: 'Mistral' }); assert.equal(o.structuredContent.status, 'ended'); assert.ok(o.structuredContent.alternatives.length);
o = await out('search_free_tiers', { query: 'Asari AI' }); assert.equal(o.structuredContent.status, 'ended'); assert.equal(o.structuredContent.results.length, 0);
pass(`ended offers (${ended.length}) are found everywhere, with proof`);

for (const q of ['Foobar Cloud', 'Foobar AI API']) { o = await out('search_free_tiers', { query: q }); assert.equal(o.structuredContent.status, 'not_listed', q); assert.match(o.content[0].text, /is not listed on stillfree/); }
for (const e of entries) { // an entry's own name always finds it first, and never reads as ended
  o = await out('search_free_tiers', { query: e.name, limit: 1 }); assert.equal(o.structuredContent.results[0]?.id, e.id, e.name); assert.equal(o.structuredContent.results[0].match, 'exact');
  o = await out('get_free_tier', { id: e.name }); assert.equal(o.structuredContent.id, e.id, e.name); assert.equal(o.structuredContent.status, 'active');
}
pass(`every entry (${entries.length}) is the first hit for its own name`);

const status = async (name) => (await out('check_offer_status', { name })).structuredContent.status;
assert.deepEqual([await status('Groq API'), await status('Heroku'), await status('OpenAI'), await status('Foobar Cloud')], ['active', 'ended', 'related_only', 'not_listed']);
r = await tc('get_free_tier', { id: 'cloudflare' }); assert.equal(r.result.isError, true); assert.equal(r.result.structuredContent.status, 'ambiguous');
pass('check_offer_status, and names that mean several entries');

o = await out('compare_free_tiers', { category: 'email-apis', metric: 'emails', period: 'month' });
const month = o.structuredContent.groups[0].results; assert.equal(o.structuredContent.groups.length, 1);
assert.ok(month.length > 2 && month.every((x, i) => x.period === 'month' && x.unit === 'emails' && x.quote && x.source && x.last_verified && (!i || x.amount <= month[i - 1].amount)));
const daily = o.structuredContent.other_periods.filter((x) => x.period === 'day'); assert.ok(daily.length); // a daily limit is shown, never ranked as monthly
for (const x of daily) { assert.ok(!month.some((m) => m.id === x.id)); assert.equal(x.computed_month.amount, x.amount * 30); }
assert.match(o.content[0].text, /Computed, not stated by the provider/);
o = await out('compare_free_tiers', { category: 'email-apis', metric: 'emails', period: 'month', sort: 'least', limit: 1 }); assert.equal(o.structuredContent.groups[0].results[0].amount, month.at(-1).amount);
o = await out('compare_free_tiers', { category: 'llm-apis', metric: 'requests', no_card_needed: true }); assert.ok(o.structuredContent.groups.every((g) => g.results.every((x) => x.card_required === false))); assert.ok(o.structuredContent.card_not_stated.length);
o = await out('compare_free_tiers', { category: 'search-scrape', metric: 'credits_usd', renewal: 'recurring' }); assert.ok(o.structuredContent.groups.length && o.structuredContent.groups.every((g) => g.period !== 'once' && g.results.every((x) => x.limit_renews)));
r = await tc('compare_free_tiers', { category: 'nope', metric: 'emails' }); assert.equal(r.result.isError, true);
r = await tc('compare_free_tiers', { category: 'email-apis', metric: 'bananas' }); assert.equal(r.error.code, -32602);
const units = new Set(entries.flatMap((e) => e.limits.filter((l) => l.n && !l.n.scope).map((l) => l.n.unit)));
const metrics = new Set((await call('tools/list')).result.tools.find((x) => x.name === 'compare_free_tiers').inputSchema.properties.metric.enum);
for (const u of ['requests', 'tokens', 'emails', 'gb_storage', 'gb_transfer', 'audio_hours', 'users']) assert.ok(units.has(u) && metrics.has(u), u);
pass('compare_free_tiers ranks like with like and labels computed figures');

for (const st of api('stacks').stacks) {
  o = await out('get_free_stack', { id: st.id });
  for (const p of o.structuredContent.parts) {
    const e = entries.find((x) => x.id === p.id), [l] = p.limits, pin = st.parts.find((x) => x.entry === p.id).limit;
    assert.ok(pin ? l.what === pin : l.unit || !e.limits.some((x) => (x.kind ?? 'limit') === 'limit' && x.n && !x.n.scope), `${st.id}/${p.id}: ${l.what}`);
  }
}
o = await out('get_free_stack', { id: 'rag-search' }); assert.ok(o.structuredContent.parts.some((p) => p.role === 'Embeddings' && /embedding/i.test(p.limits[0].what)));
pass('stacks lead with a useful limit; AI search has embeddings');

// --- Topic searches (second Hermes run) ---
const search = async (args) => (await out('search_free_tiers', args)).structuredContent;
const ids = (x) => x.results.map((y) => y.id);
let x = await search({ query: 'hosting', category: 'students' });
for (const id of ['heroku-students', 'azure-for-students', 'appwrite-students', 'github-student-pack']) assert.ok(ids(x).includes(id), id);
assert.ok(x.results.every((y) => y.category === 'students')); assert.equal(x.ended.length, 0);
assert.deepEqual(ids(await search({ query: 'student hosting' })), ids(x));
for (const query of ['hosting', 'postgres', 'database', 'gpu', 'llm models', 'notebook']) assert.equal((await search({ query })).ended.length, 0, query); // a topic never brings up an ended offer
assert.equal((await search({ query: 'Glitch' })).ended[0].id, 'glitch-hosting'); assert.equal((await search({ query: 'Glitch', category: 'hosting' })).ended.length, 1);
x = await search({ query: 'Glitch', category: 'students' }); assert.equal(x.ended.length, 0); assert.equal(x.status, 'not_listed');
x = await search({ query: 'hugging face' }); assert.ok(x.results.length && x.ended.length); r = await tc('search_free_tiers', { query: 'hugging face' });
assert.ok(text(r).indexOf('[id: huggingface-zerogpu]') < text(r).indexOf('NO LONGER FREE')); // active offers first
pass('ended offers appear only by name, inside the category filter, after active ones');

const spellings = []; for (const q of ['free hosting for nextjs', 'hosting next.js', 'Next JS hosting', 'deploy a next-js website']) spellings.push(await search({ query: q, limit: 30 }));
for (const y of spellings) {
  assert.equal(y.results[0].id, 'vercel', y.query); assert.ok(y.results[0].stillfree_note.includes('Next.js')); assert.equal(y.results[0].match, 'words');
  const hosts = entries.filter((e) => e.category === 'hosting').length, rest = y.results.slice(0, hosts);
  assert.ok(rest.every((z) => z.category === 'hosting'), y.query); // every host before any template
  for (const z of rest.slice(1)) if (!z.stillfree_note) assert.deepEqual([z.match, z.words_missing], ['partial', ['nextjs']]); // and no host is claimed to support it
}
pass('framework spellings, hosts before templates, no unproven support');

x = await search({ query: 'speech to text', limit: 30 }); assert.ok(!ids(x).includes('kokoro') && !ids(x).includes('piper'));
assert.deepEqual(ids(await search({ query: 'transcription', limit: 30 })), ids(x));
assert.equal(x.results.find((y) => y.id === 'aws-speech').limits[0].what, 'Transcribe');
assert.ok(x.results.find((y) => y.id === 'speechmatics').limits.every((l) => !/text to speech/i.test(l.what)));
x = await search({ query: 'text to speech', limit: 30 }); assert.ok(ids(x).includes('kokoro') && !ids(x).includes('whisper')); assert.match(x.results.find((y) => y.id === 'aws-speech').limits[0].what, /Polly/);
pass('limits shown match the question');

const types = async (id) => (await out('get_free_tier', { id })).structuredContent.conditions.map((c) => c.type);
assert.ok((await types('vercel')).includes('use')); assert.ok((await types('azure-speech')).includes('card')); assert.ok((await types('heroku-students')).includes('eligibility'));
assert.ok((await types('sambanova')).includes('conflict')); assert.ok((await types('deno-deploy')).includes('closing'));
const block = text(await tc('search_free_tiers', { query: 'vercel', limit: 1 })); assert.ok(block.indexOf('Check first: Personal or non-commercial') < block.indexOf('  - '));
pass('what could rule an offer out comes before its limits');

const stack = async (id) => text(await tc('get_free_stack', { id }));
assert.match(await stack('ai-chat-app'), /Period not stated in the quote\. Errors \(Developer\)/);
assert.match(await stack('rag-search'), /Google Gemini API[^]*?Main limit: No numeric quota listed\./);
assert.doesNotMatch(await stack('rag-search'), /Free of charge/);
assert.ok((await stack('ai-chat-app')).includes('30 1K 8K 200K" [Free Plan Limits table. Columns:')); // raw row, with its columns
const cats = (await out('list_categories', {})).structuredContent.categories; assert.ok(cats.find((c) => c.id === 'email-apis').metrics.includes('emails'));
pass('stack limits admit what the quote leaves out; categories list their metrics');

// --- Polish (third Hermes run) ---
const aws = (y) => y.results.find((z) => z.id === 'aws-speech');
o = await out('get_free_tier', { id: 'aws-speech' }); const cond = o.structuredContent.conditions.find((c) => c.type === 'card');
assert.match(cond.text, /^Transcribe: the provider doesn't say if this offer needs a card/); assert.match(cond.quote, /with the Paid plan/);
assert.match(o.content[0].text, /Check first: Transcribe:/);
assert.ok(aws(await search({ query: 'speech to text', limit: 30 }))); // still listed when nobody asked about cards
r = await tc('search_free_tiers', { query: 'speech to text', no_card_needed: true, limit: 30 }); assert.ok(!aws(r.result.structuredContent)); assert.match(text(r), /Left out because the provider doesn't say if this offer needs a card: Amazon Polly and Transcribe \(Transcribe\)/);
x = await search({ query: 'text to speech', no_card_needed: true, limit: 30 }); assert.ok(aws(x)); assert.ok(aws(x).limits.every((l) => l.what !== 'Transcribe'));
o = await out('compare_free_tiers', { category: 'voice', metric: 'audio_hours', no_card_needed: true }); assert.ok(o.structuredContent.groups.every((g) => g.results.every((z) => z.id !== 'aws-speech'))); assert.ok(o.structuredContent.card_not_stated.includes('aws-speech'));
pass('a no-card fact is not stretched over an offer it does not cover');
assert.match(text(await tc('search_free_tiers', { query: 'free hosting for nextjs' })), /^1 entry matches every word\. The other \d+ fit /);
assert.match(text(await tc('search_free_tiers', { query: 'asana groq' })), /^(No entry|"asana)/); assert.match(text(await tc('search_free_tiers', { query: 'groq' })), /^1 match, showing 1\./);
for (const args of [{ query: 'hosting', category: 'students' }, { query: 'student hosting' }]) {
  const order = ids(await search(args)); assert.equal(order[0], 'heroku-students');
  for (const id of ['heroku-students', 'azure-for-students', 'appwrite-students']) assert.ok(order.indexOf(id) < order.indexOf('github-codespaces-students'), id);
}
pass('plain counts; places to run an app rank above places to write code');
child.stdin.end();

// An older or broken site without the ended list: the rest works, and nothing claims to know.
const old = mkdtempSync(join(tmpdir(), 'stillfree-')); mkdirSync(`${old}/api`);
for (const f of ['entries', 'stacks']) copyFileSync(`${dist}/api/${f}.json`, `${old}/api/${f}.json`);
const run = spawnSync(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], { env: { ...process.env, STILLFREE_BASE_URL: pathToFileURL(old).href }, encoding: 'utf8', maxBuffer: 1e8,
  input: [['check_offer_status', { name: 'Heroku free dynos' }], ['get_free_tier', { id: 'groq' }], ['check_offer_status', { name: 'Heroku' }]].map(([name, args], id) => JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })).join('\n') + '\n' });
rmSync(old, { recursive: true });
const replies = Object.fromEntries(run.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m.result]));
for (const i of [0, 2]) assert.match(replies[i].content[0].text, /could not be loaded/); // Heroku for students is active, so the gap must be stated
assert.equal(replies[1].structuredContent.id, 'groq'); pass('works without the ended list, and says so');
console.log(`\n${ok} checks passed`);
