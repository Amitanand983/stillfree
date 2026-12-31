#!/usr/bin/env node
// stillfree MCP server: zero dependencies, stdio transport, read-only.
// Data: https://stillfree.dev/api/entries.json, stacks.json and no-longer-free.json (CC BY 4.0).
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;
const BASE = (process.env.STILLFREE_BASE_URL || 'https://stillfree.dev').replace(/\/+$/, '');
const TTL_MS = 60 * 60 * 1000;
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
const FOOTER = "Source: stillfree.dev (CC BY 4.0). Limits change; confirm on the provider's page before relying on them.";
const FREE_TYPE = {
  'free-tier': 'Free tier', 'free-credits': 'Free credits', trial: 'Trial', 'free-models': 'Free models',
  'open-weights': 'Open weights', 'open-source': 'Open source', application: 'By application',
};

const log = (...a) => process.stderr.write(a.join(' ') + '\n');

// ---- data ----
let cache = null; // { at, entries, stacks, ended, changes, updated }
async function load(path) {
  const url = `${BASE}/${path}`;
  if (url.startsWith('file:')) return JSON.parse(await readFile(fileURLToPath(url), 'utf8'));
  const res = await fetch(url, { headers: { 'User-Agent': `stillfree-mcp/${VERSION}`, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`GET ${url} returned ${res.status}`);
  return res.json();
}
async function data() {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  const [e, s, x] = await Promise.all([load('api/entries.json'), load('api/stacks.json'),
    // Without this list the other tools still work, but "not listed" must not be read as "never ended".
    load('api/no-longer-free.json').catch((err) => { log('ended offers unavailable:', err?.message || err); return null; })]);
  // Our own one-line reasons from the stacks, e.g. "Runs Next.js with no extra setup". Not provider quotes, so always labelled.
  const notes = new Map();
  for (const st of s.stacks || []) for (const p of st.parts || []) notes.set(p.entry, [...(notes.get(p.entry) || []), p.why].filter(Boolean));
  const next = { at: Date.now(), notes, entries: e.entries || [], stacks: s.stacks || [], ended: x?.ended || null, changes: x?.changes || [], updated: e.updated };
  if (x) cache = next; // a missing list is tried again on the next call
  return next;
}

// ---- formatting ----
const ft = (e) => FREE_TYPE[e.free_type] || e.free_type;
const date = (e) => e.last_verified || 'unknown';
// A quoted table row means little without its column names, so show them when the entry has them. The quote itself is never changed.
const limitLine = (l) => `${l.what}: ${l.value} ("${l.quote}"${l.quote_context ? ` [${l.quote_context}]` : ''}, ${l.source})`;
function fact(label, f, yes, no) {
  if (!f || f.value === null || f.value === undefined) return `${label}: not stated by the provider`;
  return `${label}: ${f.value ? yes : no}${f.quote ? ` ("${f.quote}", ${f.source})` : ''}`;
}
const cardShort = (e) => {
  const v = e.signup?.card_required?.value;
  const not = v === false ? (e.held || []).concat(e.limits || []).filter((l) => l.card_unclear).map((l) => l.what) : [];
  return v === true ? 'card needed' : v === false ? `no card needed${not.length ? ` to sign up, not stated for ${not.join(', ')}` : ''}` : 'card: not stated';
};
const personal = (e) => (e.use === 'personal' ? ' | personal or non-commercial use only' : '');
// What the free plan gives comes first, then what happens at the limit, then paid prices.
const LAST = { overage: 1, paid: 2 };
// For no-card questions, set aside the limits that the entry's no-card fact doesn't cover.
const noCardView = (e) => ((e.limits || []).some((l) => l.card_unclear) ? { ...e, limits: e.limits.filter((l) => !l.card_unclear), held: e.limits.filter((l) => l.card_unclear) } : e);
const freeFirst = (e) => [...(e.limits || [])].sort((x, y) => (LAST[x.kind] || 0) - (LAST[y.kind] || 0));
const isFree = (l) => !l.kind || l.kind === 'limit';

// What could rule an offer out, to read before the limits.
const QUALIFY = /qualif|eligib|who (?:can|gets)|\bage\b|enrol|exclud|not eligible|founded|which universities|needed$|payment at/i;
function conditions(e) {
  const out = [], add = (type, text, f) => out.push({ type, text, quote: f?.quote ?? null, source: f?.source ?? null });
  if (past(e)) add('ended', `The stated end date has passed (${e.ends.date})`, e.ends); else if (e.ends) add('ends', `Offer ends ${e.ends.date}`, e.ends);
  for (const l of e.limits || []) if (l.kind === 'watch' && /shutting down|\bsunset/i.test(l.what)) add('closing', `${l.what}: ${l.value}`, l);
  if (e.signup?.card_required?.value === true) add('card', 'Card needed', e.signup.card_required);
  // The entry's no-card fact doesn't reach every offer in it: the provider ties this one to something else.
  for (const l of [...(e.held || []), ...(e.limits || [])].filter((x) => x.card_unclear)) {
    const why = e.limits.find((x) => x.what === l.card_unclear);
    add('card', `${l.what}: the provider doesn't say if this offer needs a card${why ? ` (${why.what}: ${why.value})` : ''}`, why);
  }
  if (e.use === 'personal') add('use', 'Personal or non-commercial use only', (e.limits || []).find((l) => ['watch', 'eligibility'].includes(l.kind) && /personal|commercial/i.test(`${l.what} ${l.value} ${l.quote}`)));
  const gated = ['students', 'startup-credits', 'open-source-maintainers'].includes(e.category) || e.free_type === 'application';
  for (const l of (e.limits || []).filter((x) => (gated ? QUALIFY.test(x.what) && x.kind !== 'paid' && !/\bcard\b/i.test(x.what) : x.kind === 'eligibility' && /who (?:gets|qualifies)/i.test(x.what))).slice(0, 3)) add('eligibility', `${l.what}: ${l.value}`, l);
  if (e.regions?.restricted?.value === true) add('region', 'Not available everywhere', e.regions.restricted);
  if (e.conflict) add('conflict', `The provider's pages disagree: ${e.conflict}`);
  return out;
}
const checkFirst = (e) => { const c = conditions(e); return c.length ? [`  Check first: ${c.map((x) => x.text).join('; ')}`] : []; };

// Every result carries the same facts twice: text to read, and structuredContent for programs.
const done = (text, structured) => ({ content: [{ type: 'text', text: `${text}\n\n${FOOTER}` }], structuredContent: { ...structured, notice: FOOTER } });
const fail = (text, structured = {}) => ({ isError: true, ...done(text, { error: text, ...structured }) });
const limitData = (l) => ({
  what: l.what, value: l.value, kind: l.kind || 'limit',
  amount: l.n?.amount ?? null, unlimited: l.n?.unlimited === true, unit: l.n?.unit ?? null, period: l.n?.per ?? null,
  ...(l.n?.scope ? { scope: l.n.scope } : {}), ...(l.card_unclear ? { card_not_stated: true } : {}), quote: l.quote, ...(l.quote_context ? { quote_context: l.quote_context } : {}), source: l.source,
});
const factData = (f) => ({ value: f?.value ?? null, quote: f?.quote ?? null, source: f?.source ?? null });
const entryData = (e, limits) => ({
  id: e.id, name: e.name, status: 'active', category: e.category, free_type: e.free_type, summary: e.summary,
  conditions: conditions(e), card_required: e.signup?.card_required?.value ?? null, personal_use_only: e.use === 'personal',
  ...(e.ends ? { ends: e.ends } : {}), last_verified: e.last_verified ?? null, page: e.page, limits: limits.map(limitData),
});
const alternatives = (g, d) => (g.alternatives || []).map((id) => d.entries.find((e) => e.id === id)).filter(Boolean);
const endedData = (g, d) => ({
  id: g.id, name: g.name, status: 'ended', offer: g.offer || 'free-tier', category: g.category ?? null, what_ended: g.what_ended, ended: g.ended ?? null, noticed: g.noticed, last_verified: g.checked,
  quote: g.quote, source: g.source, ...(g.date_quote ? { date_quote: g.date_quote, date_source: g.date_source } : {}),
  still_offers: g.still_offers ?? null, alternatives: alternatives(g, d).map((e) => ({ id: e.id, name: e.name, page: e.page })), page: g.page,
});
function endedText(g, d) {
  const alt = alternatives(g, d);
  // A used-up promotion is not a free plan that was taken away.
  return [`${g.offer === 'promotion' ? 'PROMOTION ENDED' : 'NO LONGER FREE'}: ${g.name} [id: ${g.id}]`, `  ${g.what_ended}`,
    `  ${g.ended ? `Ended: ${g.ended}` : `End date: not stated by the provider; we noticed on ${g.noticed}`} | Checked: ${g.checked}`,
    `  Provider's words: "${g.quote}" (${g.source})`,
    ...(g.date_quote ? [`  On the date: "${g.date_quote}" (${g.date_source})`] : []),
    ...(g.still_offers ? [`  Still offered: ${g.still_offers}`] : []),
    ...(alt.length ? [`  Alternatives: ${alt.map((e) => `${e.name} [id: ${e.id}]`).join(', ')}`] : []),
    `  Page: ${g.page}`].join('\n');
}
const NO_ENDED_LIST = 'The list of ended offers could not be loaded, so this may be an offer that ended.';

// ---- matching ----
// FILLER says nothing about what is wanted. GENERIC is in too many names to identify a provider by itself.
const FILLER = new Set('a an and any are best can do for free get good i in is it me my need of on or some still that the tier tiers to use want which with without'.split(' '));
const GENERIC = new Set('ai api apis app apps cloud credit credits dev developer developers inc io labs platform plan plans service services small tool tools'.split(' '));
const plain = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const split = (s) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
// "Next.js" is found by next, js and nextjs.
const ALIASES = [
  [/\b(next|nuxt|node|vue|react|express|three|angular|ember|nest)[\s.-]?js\b/g, '$1js'], [/\bsvelte[\s-]kit\b/g, 'sveltekit'], [/\bc[ib]\s*\/\s*cd\b/g, 'ci'],
  [/\bspeech[\s-]+to[\s-]+text\b|\bspeech recognition\b|\btranscri(?:be|bing|ption)\b|\basr\b/g, 'stt'],
  [/\btext[\s-]+to[\s-]+speech\b|\bspeech synthesis\b|\bvoice generation\b/g, 'tts'],
];
const typedWords = (q) => split(ALIASES.reduce((s, [re, to]) => s.replace(re, to), plain(q)));
// Speech words are close to each other, so these two are matched by meaning and not by "speech" and "text".
const MEANS = {
  stt: /speech[- ]to[- ]text|transcri(?:be|bes|ption)\b|speech recognition|\bstt\b|\basr\b/i,
  tts: /text[- ]to[- ]speech|\btts\b|speech synthesis|\bpolly\b|\bvoices\b/i,
};
const OPPOSITE = { stt: MEANS.tts, tts: MEANS.stt };
// Words that name a kind of service, and the category they mean.
const TOPICS = Object.fromEntries(Object.entries({
  hosting: 'hosting host hosts deploy deployment website websites', databases: 'database databases db dbs sql', auth: 'auth authentication login sso', 'email-apis': 'email emails smtp mail', gpus: 'gpu gpus',
  'cron-jobs': 'cron scheduler scheduling', monitoring: 'monitoring uptime logging', 'ci-cd': 'ci cicd', 'ai-coding': 'coding copilot', 'llm-apis': 'llm llms', 'search-scrape': 'scraping scraper crawler crawling',
  'vector-databases': 'vector', voice: 'stt tts', networking: 'tunnel tunnels', templates: 'template templates', students: 'student students', 'startup-credits': 'startup startups', 'open-source-maintainers': 'maintainer maintainers',
}).flatMap(([c, ws]) => ws.split(' ').map((w) => [w, c])));
const AUDIENCE = ['students', 'startup-credits', 'open-source-maintainers']; // who an offer is for, not what it does
// Other words for the same thing, for offers outside the category itself ("dynos" are hosting).
const RELATED = { hosting: /\bdynos?\b|\bdeploy\w*|\bcompute\b|\bweb ?sites?\b|\bweb apps?\b|\bhosting\b/i, databases: /\bpostgres\w*|\bmysql\b|\bsqlite\b|\bmongodb\b|\bdatabases?\b/i };
// Only these may match our stack notes: the notes are prose, so ordinary words in them mean nothing.
const FRAMEWORKS = new Set('nextjs nuxtjs nuxt astro react reactjs vue vuejs svelte sveltekit remix angular angularjs django flask fastapi rails laravel nodejs node express expressjs python php'.split(' '));
const tokens = (s) => [...new Set([...split(s), ...plain(s).split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean)])];
const hit = (word, list) => list.some((w) => w === word || (word.length >= 3 && w.startsWith(word)) || (word.length > 4 && word.endsWith('s') && w === word.slice(0, -1)));
const baseName = (n) => String(n).replace(/\([^)]*\)/g, ' ');
const squash = (s) => split(s).join('');
const core = (s) => split(s).filter((w) => !FILLER.has(w) && !GENERIC.has(w));

// How surely a typed name means this record: exact, strong (same apart from words like "AI" or "API"),
// close (part of the name) or null.
function nameMatch(typed, r) {
  const t = squash(typed);
  if (!t) return null;
  if (t === squash(r.id) || t === squash(r.name)) return 'exact';
  if (t === squash(baseName(r.name))) return 'strong'; // "Workers AI" is not "Workers AI (images)"
  const a = core(typed), b = core(baseName(r.name));
  if (!a.length) return null;
  if (a.join('') === b.join('') || a.join('') === core(r.id).join('')) return 'strong';
  const names = [...tokens(baseName(r.name)), ...split(r.id)];
  return a.every((w) => hit(w, names)) ? 'close' : null;
}
// All records a name could mean, surest first. A sure match hides the merely close ones.
function lookup(typed, d) {
  const all = [...d.entries.map((e) => ({ e, match: nameMatch(typed, e) })), ...(d.ended || []).map((g) => ({ g, match: nameMatch(typed, g) }))].filter((x) => x.match);
  const best = ['exact', 'strong', 'close'].find((m) => all.some((x) => x.match === m));
  return { match: best || null, found: all.filter((x) => x.match === best), related: all.filter((x) => x.match !== best) };
}
const today = () => new Date().toISOString().slice(0, 10);
const past = (e) => !!e.ends && e.ends.date < today();

// The limit to lead with: one with a number for the main product, per day to per month before totals before rates.
const PERIOD_ORDER = ['month', 'day', 'week', 'once', 'cap', 'hour', 'minute', 'second'];
function headline(e, what) {
  const pinned = what && (e.limits || []).find((l) => l.what === what);
  if (pinned) return pinned;
  const free = (e.limits || []).filter(isFree);
  const counted = free.filter((l) => l.n && !l.n.scope).map((l, i) => ({ l, i })).sort((x, y) => PERIOD_ORDER.indexOf(x.l.n.per) - PERIOD_ORDER.indexOf(y.l.n.per) || x.i - y.i);
  return counted[0]?.l || free[0] || freeFirst(e)[0];
}

// The three limits that answer the question: for "speech to text", transcription before voices.
function pickLimits(e, words, n = 3) {
  const own = new Set([...tokens(e.name), ...split(e.category)]);
  const ws = words.filter((w) => MEANS[w] || (!own.has(w) && !TOPICS[w]));
  const points = (l) => ws.reduce((sum, w) => sum + (MEANS[w]
    ? (MEANS[w].test(`${l.what} ${l.value} ${l.quote}`) ? 2 : 0) : hit(w, tokens(l.what)) ? 2 : hit(w, tokens(l.value)) ? 1 : 0), 0);
  const off = (l) => ws.some((w) => OPPOSITE[w]?.test(`${l.what} ${l.value}`) && !MEANS[w].test(`${l.what} ${l.value} ${l.quote}`));
  const all = freeFirst(e), fitting = all.filter((l) => !off(l));
  return (fitting.length ? fitting : all).map((l, i) => ({ l, i, g: LAST[l.kind] || 0, p: points(l) - (isFree(l) ? 0 : 0.5) })).map((x) => (ws.length ? x : { ...x, p: 0 }))
    .sort((x, y) => x.g - y.g || y.p - x.p || x.i - y.i).slice(0, n).map((x) => x.l);
}
// A stack's main limit without a number, or a number without a period, says so instead of leaving it to be guessed.
function limitGap(e, l) {
  if (!l || l.n || ['open-source', 'open-weights'].includes(e.free_type)) return '';
  if (!/\d/.test(l.value)) return 'No numeric quota listed. ';
  return /^[\d.,]+\s*[kmb]?$/i.test(l.value.trim()) && !/\b(?:per|a|each|every) (?:second|minute|hour|day|week|month|year)|\/\s?(?:s|min|h|d|day|mo|month)\b|monthly|daily/i.test(`${l.what} ${l.quote} ${l.quote_context || ''}`) ? 'Period not stated in the quote. ' : '';
}

// ---- comparing ----
const METRICS = {
  requests: 'requests', tokens: 'tokens', emails: 'emails', searches: 'searches', pages: 'pages', characters: 'characters of speech', audio_hours: 'hours of audio',
  gb_storage: 'GB of storage', gb_transfer: 'GB of transfer', gb_ingest: 'GB ingested', users: 'users', projects: 'projects', databases: 'databases',
  build_minutes: 'build minutes', compute_hours: 'compute hours', gpu_hours: 'GPU hours', credits_usd: 'US dollars of credit', errors: 'errors',
  events: 'events', monitors: 'monitors', rows_read: 'rows read', operations: 'operations', neurons: 'neurons', contacts: 'contacts', jobs: 'jobs',
};
const PERIODS = ['second', 'minute', 'hour', 'day', 'week', 'month', 'once', 'cap'];
const PER = { once: 'one-off', cap: 'in total' };
const per = (p) => PER[p] || `per ${p}`;
const num = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
const amountText = (l) => (l.n.unlimited ? 'unlimited' : num(l.n.amount));
// Does the amount come back? A monthly number inside a trial, or for the first 12 months only, does not.
const timeLimited = (e, l) => e.free_type === 'trial' || /\bfirst \d+ months?\b|\btrial\b|\bexpires?\b/i.test(`${l.what} ${l.value}`);
const renews = (e, l) => !['once', 'cap'].includes(l.n.per) && !timeLimited(e, l);

// ---- tools ----
const tools = [
  {
    name: 'search_free_tiers',
    description: 'Search stillfree.dev, a verified directory of free developer tiers (LLM APIs, GPUs, hosting, databases, email, etc.). Provider names come first, then the kind of service asked for. Each hit starts with what could rule it out (card, eligibility, personal use, closing) and shows the limits that fit the question. Partial matches name the words they miss. Offers that ended show up when you search their name. Returns each hit with its top limits (with exact quotes and sources), card status, last-checked date and page URL. To rank by an amount, use compare_free_tiers.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'A provider name or a few plain words, e.g. "groq", "postgres", "hosting for nextjs", "speech to text".' },
        category: { type: 'string', description: 'Category id, e.g. "llm-apis". See list_categories.' },
        free_type: { type: 'string', enum: Object.keys(FREE_TYPE), description: 'Kind of free offer.' },
        no_card_needed: { type: 'boolean', description: 'Only entries where the provider states no card is needed at sign-up. Many providers do not say, and those are left out.' },
        limit: { type: 'integer', minimum: 1, maximum: 30, description: 'Max results (default 10, max 30).' },
      },
      additionalProperties: false,
    },
    async run(a, d) {
      const typed = typedWords(a.query);
      const useful = [...new Set(typed.filter((w) => !FILLER.has(w) && !GENERIC.has(w)))];
      const words = useful.length ? useful : [...new Set(typed.filter((w) => !FILLER.has(w)))];
      const limit = Math.min(30, Math.max(1, Math.floor(a.limit ?? 10)));
      const pool = d.entries.filter((e) => (!a.category || e.category === a.category) && (!a.free_type || e.free_type === a.free_type)
        && (!a.no_card_needed || e.signup?.card_required?.value === false)).map((e) => (a.no_card_needed ? noCardView(e) : e));
      // The categories the words ask for. "vector database" is one category, not two.
      const asked = new Set(words.map((w) => TOPICS[w]).filter(Boolean));
      if (asked.has('vector-databases')) asked.delete('databases');
      const services = [...asked].filter((c) => !AUDIENCE.includes(c));
      const audience = AUDIENCE.includes(a.category) ? a.category : AUDIENCE.find((c) => asked.has(c));
      const allText = (e) => [e.summary, ...(e.limits || []).flatMap((l) => [l.what, l.value])].join(' ');
      const note = (e, w) => (FRAMEWORKS.has(w) ? (d.notes.get(e.id) || []).find((n) => typedWords(n).includes(w)) : undefined);
      // How well one word fits an entry: 4 its kind of service, 3 its name, 2 what it is, 1 somewhere in the limits, below 1 another word for it.
      const onlyHeld = (e, w) => !!MEANS[w] && (e.held || []).some((l) => MEANS[w].test(l.what)) && !(e.limits || []).some((l) => isFree(l) && MEANS[w].test(`${l.what} ${l.value}`));
      const fits = (e, w) => {
        if (onlyHeld(e, w)) return 0;
        if (TOPICS[w] === e.category) return MEANS[w] ? (MEANS[w].test(allText(e)) ? 4 : 0) : 4;
        if (MEANS[w]) return MEANS[w].test(e.summary) ? 2 : MEANS[w].test(allText(e)) ? 1 : 0;
        if (hit(w, [...tokens(e.name), ...split(e.id)])) return 3;
        if (hit(w, [...tokens(`${e.category} ${e.category_name || ''}`), ...tokens(e.summary)]) || note(e, w)) return 2;
        return hit(w, tokens([...(e.models || []), ...(e.limits || []).flatMap((l) => [l.what, l.value])].join(' '))) ? 1 : 0;
      };
      const relates = (e, w) => {
        const re = RELATED[TOPICS[w]];
        if (!re) return 0;
        // "Appwrite Education plan" is about the same product as "Appwrite".
        const base = e.category === 'students' && d.entries.find((x) => x.category !== 'students' && e.id.replace(/-(?:students?|education)$/, '') === x.id);
        if (!re.test(allText(e)) && !(base && (base.category === TOPICS[w] || re.test(base.summary)))) return 0;
        // A place to write code is not a place to run an app, and running one ("dynos") says more than "compute".
        return /\bcodespaces?\b|\bdevelopment environments?\b/i.test(allText(e)) ? 0.3 : /\bdynos?\b|\bdeploy\w*|\bhosting\b/i.test(allText(e)) ? 0.7 : 0.5;
      };
      const POINTS = { 4: 60, 3: 30, 2: 15, 1: 3 };
      const scored = pool.map((e) => {
        const fit = Object.fromEntries(words.map((w) => [w, fits(e, w) || relates(e, w)]));
        const sure = useful.length ? nameMatch(a.query, e) : null;
        const score = ({ exact: 1000, strong: 800, close: 400 }[sure] || 0) + words.reduce((n, w) => n + (POINTS[fit[w]] ?? fit[w]), 0)
          - (!sure && conditions(e).some((c) => ['closing', 'ended'].includes(c.type)) ? 10 : 0); // a service that is shutting down goes below its equals
        return { e, sure, score, fit, has: words.filter((w) => fit[w] >= 1), near: words.filter((w) => fit[w] > 0) };
      }).sort((x, y) => y.score - x.score);
      const full = scored.filter((x) => x.has.length === words.length);
      const rest = scored.filter((x) => x.has.length < words.length);
      // Not every word fits. Which of the rest are still an honest answer?
      let more = [];
      if (audience && services.length && full.length < 3) {
        // "hosting" for students: student offers that are about hosting, then bundles that may include it.
        const inAudience = rest.filter((x) => x.e.category === audience && words.every((w) => TOPICS[w] || x.has.includes(w)));
        more = [...inAudience.filter((x) => services.every((c) => words.some((w) => TOPICS[w] === c && x.fit[w] > 0))),
          ...inAudience.filter((x) => /\bbundle\b/i.test(x.e.summary))].filter((x, i, l) => l.indexOf(x) === i);
      } else if (services.length && words.length > 1 && full.length < 3) {
        // "hosting for nextjs": every host is a candidate, even if its entry doesn't mention the framework. Templates and others follow.
        const inService = rest.filter((x) => services.includes(x.e.category));
        more = [...inService, ...rest.filter((x) => !inService.includes(x) && words.some((w) => x.fit[w] === 3 && !TOPICS[w]))];
      } else if (!full.length && words.length > 1) {
        const part = rest.filter((x) => x.has.length * 2 >= words.length && x.has.some((w) => x.fit[w] >= 2));
        const most = part.reduce((m, x) => Math.max(m, x.has.length), 0);
        more = part.filter((x) => x.has.length === most);
      }
      const hits = [...full, ...more];
      // An ended offer is shown only when its name was typed, in its own category, and never because a topic word is in it.
      const named = useful.length ? (d.ended || []).map((g) => ({ g, match: nameMatch(a.query, g) })).filter(({ g, match }) => match === 'exact' || match === 'strong'
        || (match === 'close' && useful.some((w) => !TOPICS[w] && core(baseName(g.name))[0] === w))) : [];
      const old = named.filter(({ g }) => !a.category || !g.category || g.category === a.category);
      const oldFirst = old.some((x) => x.match !== 'close') && !full.some((x) => x.sure);
      const base = { query: a.query ?? null, words_used: words, total: hits.length, ended: old.map(({ g, match }) => ({ ...endedData(g, d), match })) };
      const left = pool.filter((e) => words.some((w) => onlyHeld(e, w)));
      const gap = (left.length ? `\n\nLeft out because the provider doesn't say if this offer needs a card: ${left.map((e) => `${e.name} (${e.held.map((l) => l.what).join(', ')})`).join('; ')}.` : '') + (d.ended ? '' : `\n${NO_ENDED_LIST}`);
      if (!hits.length && !old.length) {
        const filters = [a.category, a.free_type, a.no_card_needed && 'no card needed'].filter(Boolean).join(', ');
        const why = words.length ? `"${a.query}" is not listed on stillfree${filters ? ` with these filters (${filters})` : ''}.` : 'No entries match these filters.';
        const elsewhere = named.length ? `\nOutside these filters: ${named.map(({ g }) => `${g.name} [id: ${g.id}] has ended`).join(', ')}.` : '';
        return done(`${why} That doesn't mean it has no free plan, only that stillfree hasn't checked it. Try fewer words or call list_categories.${elsewhere}${gap}`, { ...base, status: 'not_listed', results: [], ended_list_available: !!d.ended });
      }
      const shown = hits.slice(0, limit);
      const missing = words.filter((w) => !hits.some((x) => x.has.includes(w)));
      const say = { stt: 'speech to text', tts: 'text to speech' };
      const list = (ws) => ws.map((w) => say[w] || w).join(', ');
      const blocks = [];
      if (shown.length) {
        const head = `${hits.length} ${hits.length === 1 ? 'match' : 'matches'}, showing ${shown.length}. Use get_free_tier with an id for full details.`;
        const why = !more.length ? '' : full.length
          ? `${full.length} ${full.length === 1 ? 'entry matches' : 'entries match'} every word. The other ${more.length === 1 ? 'one fits' : `${more.length} fit`} only part of the request, so check ${more.length === 1 ? 'it' : 'them'} for: ${list(words.filter((w) => more.some((x) => !x.has.includes(w))))}.\n`
          : `No entry matches every word.${missing.length ? ` No entry here mentions: ${list(missing)}.` : ''} These are the closest.\n`;
        blocks.push(`${why}${head}`, ...shown.map(({ e, has, near }) => {
          const top = pickLimits(e, words).map((l) => `  - ${limitLine(l)}`).join('\n') || '  - (no limits listed)';
          const said = words.map((w) => note(e, w)).find(Boolean);
          const lacks = words.filter((w) => !has.includes(w)), by = lacks.filter((w) => near.includes(w));
          return [`${e.name} [id: ${e.id}]`, ...checkFirst(e), `  Category: ${e.category_name || e.category} (${e.category}) | Type: ${ft(e)} | ${cardShort(e)} | Checked: ${date(e)}`,
            ...(lacks.length ? [`  Partial match: ${by.length ? `related to ${list(by)}` : `doesn't mention ${list(lacks)}`}`] : []),
            ...(said ? [`  stillfree's own note, not a provider quote: ${said}`] : []), top, `  Page: ${e.page}`].join('\n');
        }));
      }
      const ended = old.map(({ g }) => endedText(g, d));
      return done((oldFirst ? [...ended, ...blocks] : [...blocks, ...ended]).join('\n\n') + gap, { ...base, status: full.length ? 'found' : hits.length ? 'partial' : 'ended', words_not_matched: missing,
        results: shown.map((x) => {
          const said = words.map((w) => note(x.e, w)).find(Boolean);
          return { ...entryData(x.e, pickLimits(x.e, words)), match: x.sure || (x.has.length === words.length ? 'words' : x.near.length === words.length ? 'related' : 'partial'), words_missing: words.filter((w) => !x.has.includes(w)), ...(said ? { stillfree_note: said } : {}) };
        }) });
    },
  },
  {
    name: 'get_free_tier',
    description: 'Get the full stillfree.dev entry for one provider by id or name (e.g. "groq", "Cloudflare Pages"): every limit with exact quote and source, card/phone/region facts, quickstart links, code snippet if any, and last-checked date. If the offer ended, says it is no longer free, with the provider\'s words and alternatives.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Entry id or provider name, e.g. "groq" or "Google Gemini API".' } },
      required: ['id'],
      additionalProperties: false,
    },
    async run(a, d) {
      const { match, found } = lookup(a.id, d);
      if (!found.length) return fail(`"${a.id}" is not listed on stillfree. Use search_free_tiers to look by topic.${d.ended ? '' : ` ${NO_ENDED_LIST}`}`, { status: 'not_listed', ended_list_available: !!d.ended });
      if (found.length > 1) {
        const line = (x) => (x.e ? `- ${x.e.name} [id: ${x.e.id}]` : `- ${x.g.name} [id: ${x.g.id}] (no longer free)`);
        return fail(`"${a.id}" could mean ${found.length} listings. Call again with one of these ids:\n${found.map(line).join('\n')}`,
          { status: 'ambiguous', options: found.map((x) => ({ id: (x.e || x.g).id, name: (x.e || x.g).name, status: x.e ? 'active' : 'ended' })) });
      }
      const near = match === 'close' ? `Nothing is listed as exactly "${a.id}". This is the only listing with that in its name, so check it's the one you mean.\n\n` : '';
      const { e, g } = found[0];
      if (g) return done(near + endedText(g, d), { ...endedData(g, d), match });
      const L = [`${e.name} [id: ${e.id}]`, e.summary, ...checkFirst(e).map((x) => x.trim()), '',
        `Category: ${e.category_name || e.category} (${e.category})`, `Type: ${ft(e)}`, `Website: ${e.url}`, `Status: ${e.status} (verified by ${e.verified_by}), last checked ${date(e)}`];
      if (past(e)) L.splice(1, 0, `THE OFFER'S STATED END DATE HAS PASSED (${e.ends.date}). Treat it as ended unless the provider says otherwise.`);
      if (e.models?.length) L.push(`Models: ${e.models.join(', ')}`);
      if (e.use === 'personal') L.push('Use: personal or non-commercial use only');
      if (e.ends) L.push(`Offer ends: ${e.ends.date} ("${e.ends.quote}", ${e.ends.source})`);
      const of = (n) => (e.limits || []).filter((l) => (LAST[l.kind] || 0) === n).map((l) => `- ${limitLine(l)}`);
      L.push('', 'Limits:', ...(of(0).length ? of(0) : ['- (none listed)']));
      if (of(1).length) L.push('', 'When you reach a limit:', ...of(1));
      if (of(2).length) L.push('', 'Paid options (not free):', ...of(2));
      L.push('', 'Sign-up and region:', `- ${fact('Card', e.signup?.card_required, 'needed', 'not needed')}`,
        `- ${fact('Phone', e.signup?.phone_required, 'needed', 'not needed')}`);
      if (e.signup?.notes) L.push(`- Notes: ${e.signup.notes}`);
      L.push(`- ${fact('Region restricted', e.regions?.restricted, 'yes', 'no')}`);
      if (e.regions?.notes) L.push(`- Region notes: ${e.regions.notes}`);
      const changes = d.changes.filter((c) => c.entryId === e.id);
      if (changes.length) L.push('', 'What changed:', ...changes.map((c) => `- ${c.date}: ${c.fact}: ${c.old.value || 'not recorded'} -> ${c.new.value} ("${c.new.quote}", ${c.source})`));
      const q = e.quickstart;
      if (q) {
        L.push('', 'Quickstart:');
        if (q.signup_url) L.push(`- Sign up: ${q.signup_url}`);
        L.push(`- Docs: ${q.docs_url}`);
        if (q.key_env) L.push(`- API key env var: ${q.key_env}`);
        if (q.key_optional) L.push('- API key is optional');
      }
      const s = e.snippet;
      if (s) {
        L.push('', `Snippet${s.label ? ` (${s.label})` : ''}:`, '```' + (s.language || ''), s.code, '```');
        if (s.base_url_quote) L.push(`Endpoint quote: "${s.base_url_quote}" (${s.base_url_source})`);
      }
      if (e.sources?.length) L.push('', 'Sources:', ...e.sources.map((x) => `- ${x.title}: ${x.url}`));
      L.push('', `Page: ${e.page}`);
      return done(near + L.join('\n'), { ...entryData(e, freeFirst(e)), ...(past(e) ? { status: 'ended' } : {}), match, url: e.url, models: e.models || [],
        signup: { card_required: factData(e.signup?.card_required), phone_required: factData(e.signup?.phone_required), notes: e.signup?.notes ?? null },
        regions: { restricted: factData(e.regions?.restricted), notes: e.regions?.notes ?? null }, changes, quickstart: q ?? null, snippet: s ?? null });
    },
  },
  {
    name: 'check_offer_status',
    description: 'Is this provider\'s free offer still there? Answers active, ended, related_only (no listing by that name, but similar ones) or not_listed, with the provider\'s words, source and last-checked date.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Provider or product name, e.g. "Mistral API" or "Heroku".' } },
      required: ['name'],
      additionalProperties: false,
    },
    async run(a, d) {
      const { match, found, related } = lookup(a.name, d);
      const gap = d.ended ? '' : `\n${NO_ENDED_LIST}`;
      const ref = (x) => ({ id: (x.e || x.g).id, name: (x.e || x.g).name, status: x.g || past(x.e) ? 'ended' : 'active', page: (x.e || x.g).page });
      const refLine = (x) => { const r = ref(x); return `- ${r.name} [id: ${r.id}]: ${r.status === 'ended' ? 'no longer free' : 'active'}`; };
      if (!found.length) return done(`NOT LISTED: "${a.name}" is not on stillfree. That doesn't mean it has no free plan, only that stillfree hasn't checked it.${gap}`,
        { status: 'not_listed', name: a.name, results: [], ended_list_available: !!d.ended });
      const describe = ({ e, g }) => {
        if (g) return endedText(g, d);
        const l = headline(e);
        return [`${past(e) ? `ENDED: stated end date ${e.ends.date} has passed` : 'ACTIVE'}: ${e.name} [id: ${e.id}]`, ...checkFirst(e), `  ${ft(e)} | ${cardShort(e)}${personal(e)} | Checked: ${date(e)}`,
          ...(l ? [`  ${limitLine(l)}`] : []), ...(e.ends ? [`  Offer ends: ${e.ends.date} ("${e.ends.quote}", ${e.ends.source})`] : []), `  Page: ${e.page}`].join('\n');
      };
      if (match === 'close') return done(`RELATED ONLY: nothing is listed as exactly "${a.name}". ${found.length === 1 ? `The only listing with that in its name:\n\n${describe(found[0])}` : `Listings with that in their name:\n${found.map(refLine).join('\n')}\nCheck one with get_free_tier before you answer.`}${gap}`,
        { status: 'related_only', name: a.name, results: found.map(ref), ended_list_available: !!d.ended });
      const out = found.map(describe);
      if (related.length) out.push(`Related listings:\n${related.slice(0, 5).map(refLine).join('\n')}`);
      const states = new Set(found.map((x) => ref(x).status));
      return done(out.join('\n\n'), { status: states.size === 1 ? [...states][0] : 'mixed', name: a.name, match,
        results: found.map(({ e, g }) => (g ? endedData(g, d) : { ...entryData(e, [headline(e)].filter(Boolean)), ...(past(e) ? { status: 'ended' } : {}) })), related: related.slice(0, 5).map(ref) });
    },
  },
  {
    name: 'compare_free_tiers',
    description: 'Rank the free limits in one category by a number, e.g. the most emails per month or tokens per day. list_categories shows which metrics each category has. Only limits stated for the same unit and period are ranked together. Amounts stated for another period are listed separately and never converted, except for figures marked "computed".',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Category id, e.g. "email-apis". See list_categories.' },
        metric: { type: 'string', enum: Object.keys(METRICS), description: 'What to compare, e.g. "emails", "tokens", "gb_storage".' },
        period: { type: 'string', enum: PERIODS, description: '"once" is a one-off amount and "cap" a standing total such as storage. Omit to rank every period in its own group.' },
        sort: { type: 'string', enum: ['most', 'least'], description: 'Default "most".' },
        no_card_needed: { type: 'boolean', description: 'Only entries where the provider states no card is needed.' },
        renewal: { type: 'string', enum: ['recurring', 'one-off'], description: '"recurring" comes back every period. "one-off" is used once or only for a limited time.' },
        limit: { type: 'integer', minimum: 1, maximum: 30, description: 'Max results per period (default 10, max 30).' },
      },
      required: ['category', 'metric'],
      additionalProperties: false,
    },
    async run(a, d) {
      const inCat = d.entries.filter((e) => e.category === a.category);
      if (!inCat.length) return fail(`No category "${a.category}". Categories: ${[...new Set(d.entries.map((e) => e.category))].sort().join(', ')}.`, { status: 'unknown_category' });
      const counted = (e) => (e.limits || []).filter((l) => isFree(l) && l.n && !l.n.scope);
      const value = (l) => (l.n.unlimited ? Infinity : l.n.amount);
      const card = inCat.filter((e) => !a.no_card_needed || e.signup?.card_required?.value === false).map((e) => (a.no_card_needed ? noCardView(e) : e));
      const unstated = a.no_card_needed ? inCat.filter((e) => (e.signup?.card_required?.value == null ? counted(e) : e.signup.card_required.value === false ? counted(e).filter((l) => l.card_unclear) : []).some((l) => l.n.unit === a.metric)) : [];
      // One row per entry and period. If a provider states two, the stricter one is what you can rely on.
      const rows = [];
      for (const e of card) {
        const best = new Map();
        for (const l of counted(e).filter((x) => x.n.unit === a.metric && (!a.renewal || (a.renewal === 'recurring') === renews(e, x)))) {
          if (a.renewal === 'one-off' && l.n.per === 'cap') continue; // a standing total is neither
          if (!best.has(l.n.per) || value(l) < value(best.get(l.n.per))) best.set(l.n.per, l);
        }
        for (const l of best.values()) rows.push({ e, l });
      }
      const rank = (p) => rows.filter((r) => r.l.n.per === p).sort((x, y) => (a.sort === 'least' ? value(x.l) - value(y.l) : value(y.l) - value(x.l)) || x.e.name.localeCompare(y.e.name));
      const limit = a.limit ?? 10;
      const groups = (a.period ? [a.period] : PERIOD_ORDER).map((p) => ({ p, all: rank(p) })).filter((g) => g.all.length);
      const what = METRICS[a.metric];
      const filters = { category: a.category, metric: a.metric, period: a.period ?? null, sort: a.sort ?? 'most', no_card_needed: a.no_card_needed ?? false, renewal: a.renewal ?? null };
      // With a period asked for, entries that only state another one are shown, not ranked.
      const ranked = new Set(groups.flatMap((g) => g.all.map((r) => r.e.id)));
      const others = a.period ? rows.filter((r) => !ranked.has(r.e.id)) : [];
      const computed = (r) => (a.period === 'month' && r.l.n.per === 'day' && !r.l.n.unlimited ? { amount: r.l.n.amount * 30, how: `${num(r.l.n.amount)} x 30 days` } : null);
      const uncounted = card.filter((e) => !counted(e).some((l) => l.n.unit === a.metric));
      const row = (r) => {
        const also = counted(r.e).filter((l) => l.n.unit === a.metric && l.n.per !== r.l.n.per);
        const c = computed(r);
        return { also, c, data: { ...entryData(r.e, [r.l]), limits: undefined, ...limitData(r.l), limit_renews: renews(r.e, r.l), time_limited: timeLimited(r.e, r.l), also_limited_to: also.map(limitData), ...(c ? { computed_month: c } : {}) } };
      };
      const textOf = (r, i) => {
        const { also, c } = row(r);
        return `${i === undefined ? '-' : `${i + 1}.`} ${r.e.name} [id: ${r.e.id}]: ${amountText(r.l)} ${what} ${per(r.l.n.per)}${timeLimited(r.e, r.l) ? ' (time-limited)' : ''}\n   ${limitLine(r.l)}`
          + (c ? `\n   Computed, not stated by the provider: about ${num(c.amount)} in a 30-day month (${c.how})` : '')
          + (also.length ? `\n   Also limited to: ${also.map((l) => `${amountText(l)} ${per(l.n.per)}`).join(', ')}` : '')
          + `\n   ${ft(r.e)} | ${cardShort(r.e)}${personal(r.e)} | Checked: ${date(r.e)} | ${r.e.page}`;
      };
      const out = groups.map((g) => [`${what} ${per(g.p)}, ${a.sort === 'least' ? 'least' : 'most'} first (${Math.min(limit, g.all.length)} of ${g.all.length}):`, ...g.all.slice(0, limit).map(textOf)].join('\n'));
      if (!groups.length) {
        const units = [...new Set(inCat.flatMap((e) => counted(e).map((l) => `${l.n.unit} (${l.n.per})`)))].sort();
        out.push(`No entry in ${a.category} states a free limit in ${what}${a.period ? ` ${per(a.period)}` : ''}${a.no_card_needed || a.renewal ? ' with these filters' : ''}.${units.length ? ` Numbers in this category: ${units.join(', ')}.` : ''}`);
      }
      if (others.length) out.push([`Stated for another period, so not ranked:`, ...others.map((r) => textOf(r))].join('\n'));
      const notes = ['Only the main product is compared: limits for side products are left out, and limits can depend on the model or plan named in each line.'];
      if (uncounted.length) notes.push(`${uncounted.length} of ${card.length} entries state no comparable number: ${uncounted.map((e) => e.name).join(', ')}.`);
      const otherRenewal = a.renewal ? card.filter((e) => !rows.some((r) => r.e === e) && counted(e).some((l) => l.n.unit === a.metric && l.n.per !== 'cap')) : [];
      if (otherRenewal.length) notes.push(`Left out because the amount is ${a.renewal === 'recurring' ? 'one-off or time-limited' : 'recurring'}: ${otherRenewal.map((e) => e.name).join(', ')}.`);
      if (unstated.length) notes.push(`Left out because the provider doesn't say whether a card is needed: ${unstated.map((e) => e.name).join(', ')}.`);
      return done(`${out.join('\n\n')}\n\n${notes.join('\n')}`, { filters, groups: groups.map((g) => ({ period: g.p, total: g.all.length, results: g.all.slice(0, limit).map((r, i) => ({ rank: i + 1, ...row(r).data })) })),
        other_periods: others.map((r) => row(r).data), no_comparable_number: uncounted.map((e) => e.id), card_not_stated: unstated.map((e) => e.id), notes });
    },
  },
  {
    name: 'list_categories',
    description: 'List the stillfree.dev categories (ids to use as the category filter in other tools) with entry counts and the metrics compare_free_tiers can rank in each.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async run(_a, d) {
      const counts = new Map(), names = new Map();
      for (const e of d.entries) { counts.set(e.category, (counts.get(e.category) || 0) + 1); if (e.category_name) names.set(e.category, e.category_name); }
      const sorted = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
      const metrics = (c) => [...new Set(d.entries.filter((e) => e.category === c).flatMap((e) => (e.limits || []).filter((l) => isFree(l) && l.n && !l.n.scope && METRICS[l.n.unit]).map((l) => l.n.unit)))].sort();
      const rows = sorted.map(([c, n]) => { const m = metrics(c); return `- ${c}${names.has(c) ? ` (${names.get(c)})` : ''}: ${n}${m.length ? `. Compare by: ${m.join(', ')}` : ''}`; });
      return done(`${counts.size} categories, ${d.entries.length} entries${d.updated ? ` (data updated ${d.updated})` : ''}:\n${rows.join('\n')}${d.ended ? `\n\n${d.ended.length} offers are no longer free. Look one up with check_offer_status.` : ''}`,
        { updated: d.updated ?? null, entries: d.entries.length, ended: d.ended?.length ?? null, categories: sorted.map(([id, n]) => ({ id, name: names.get(id) ?? id, entries: n, metrics: metrics(id) })) });
    },
  },
  {
    name: 'get_free_stack',
    description: 'Free stacks are curated combinations of free tiers for a kind of project (e.g. an AI chat app). Without id, lists the stacks. With id, shows each part with its most useful limit and quote.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Stack id, e.g. "ai-chat-app". Omit to list all stacks.' } },
      additionalProperties: false,
    },
    async run(a, d) {
      if (!a.id) {
        if (!d.stacks.length) return done('No stacks available.', { stacks: [] });
        return done(`${d.stacks.length} stacks:\n` + d.stacks.map((s) => `- ${s.id}: ${s.title}. ${s.summary}`).join('\n'), { stacks: d.stacks.map(({ id, title, summary, page }) => ({ id, title, summary, page })) });
      }
      const s = d.stacks.find((x) => x.id.toLowerCase() === String(a.id).toLowerCase());
      if (!s) return fail(`No stack with id "${a.id}". Available: ${d.stacks.map((x) => x.id).join(', ')}.`, { available: d.stacks.map((x) => x.id) });
      const L = [`${s.title} [id: ${s.id}]`, s.summary, '', 'Parts:'];
      const parts = [];
      for (const p of s.parts || []) {
        const e = d.entries.find((x) => x.id === p.entry);
        L.push(`- ${p.role}: ${e ? e.name : p.entry} [id: ${p.entry}]${p.why ? ` - ${p.why}` : ''}`);
        if (e) {
          const l = headline(e, p.limit);
          L.push(`    ${l ? `Main limit: ${limitGap(e, l)}${limitLine(l)}` : 'Main limit: (none listed)'}`, `    ${cardShort(e)} | Checked: ${date(e)} | ${e.page}`);
          if (e.use === 'personal') L.push('    Personal or non-commercial use only');
          parts.push({ role: p.role, why: p.why, limit_note: limitGap(e, l).trim() || null, ...entryData(e, l ? [l] : []) });
        } else { L.push('    (entry not found in the directory data)'); parts.push({ role: p.role, why: p.why, id: p.entry, status: 'not_found' }); }
      }
      if (s.swaps?.length) L.push('', `Swaps: ${s.swaps.join(', ')}`);
      if (s.page) L.push('', `Page: ${s.page}`);
      return done(L.join('\n'), { id: s.id, title: s.title, summary: s.summary, parts, swaps: s.swaps || [], page: s.page ?? null });
    },
  },
];

// ---- JSON-RPC ----
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const rpcError = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    if (msg && 'id' in msg) rpcError(msg.id, -32600, 'Invalid Request');
    return;
  }
  const { id, method, params } = msg;
  const isNote = !('id' in msg);
  if (isNote) return; // notifications (initialized, cancelled, ...) need no response
  switch (method) {
    case 'initialize': {
      const v = params?.protocolVersion;
      return send({ jsonrpc: '2.0', id, result: {
        protocolVersion: SUPPORTED.includes(v) ? v : SUPPORTED[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'stillfree', version: VERSION },
      } });
    }
    case 'ping': return send({ jsonrpc: '2.0', id, result: {} });
    case 'tools/list':
      return send({ jsonrpc: '2.0', id, result: { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params?.name);
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${params?.name}`);
      // A null argument object or optional argument means "not given"; null is still invalid for required ones.
      const given = params.arguments ?? {};
      if (typeof given !== 'object' || Array.isArray(given)) return rpcError(id, -32602, 'arguments must be an object');
      const bad = validate(tool.inputSchema, given);
      if (bad) return rpcError(id, -32602, bad);
      const args = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== null));
      try {
        return send({ jsonrpc: '2.0', id, result: await tool.run(args, await data()) });
      } catch (err) {
        log('tool error:', err?.stack || err);
        return send({ jsonrpc: '2.0', id, result: fail(`Could not load stillfree.dev data: ${err?.message || err}`) });
      }
    }
    default: return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

// Minimal validation of the flat schemas above.
function validate(schema, args) {
  const required = schema.required || [];
  for (const k of required) if (args[k] === undefined) return `Missing required argument: ${k}`;
  for (const [k, v] of Object.entries(args)) {
    if (!Object.hasOwn(schema.properties, k)) return `Unknown argument: ${k}`;
    const p = schema.properties[k];
    if (v === null && !required.includes(k)) continue;
    if (p.type === 'integer' ? !Number.isInteger(v) : typeof v !== p.type) return `Argument ${k} must be a ${p.type}`;
    if (p.enum && !p.enum.includes(v)) return `Argument ${k} must be one of: ${p.enum.join(', ')}`;
    if (p.minimum !== undefined && v < p.minimum) return `Argument ${k} must be at least ${p.minimum}`;
    if (p.maximum !== undefined && v > p.maximum) return `Argument ${k} must be at most ${p.maximum}`;
  }
  return null;
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
const pending = new Set();
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return rpcError(null, -32700, 'Parse error'); }
  const p = Promise.resolve(handle(msg)).catch((err) => {
    log('internal error:', err?.stack || err);
    if (msg && 'id' in msg) rpcError(msg.id, -32603, 'Internal error');
  });
  pending.add(p); p.finally(() => pending.delete(p));
});
// When the client closes stdin, finish any requests still in flight, then exit.
rl.on('close', () => Promise.allSettled([...pending]).then(() => process.exit(0)));
log(`stillfree-mcp ${VERSION} ready (data: ${BASE})`);
