import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSeo } from '../src/lib/seo-plan.ts';
import type { Entry } from '../src/lib/data.ts';
import { readdirSync, readFileSync } from 'node:fs';

const category = [{ id: 'llm-apis', name: 'LLM APIs', title: 'Free LLM APIs' }];
const entry = (id: string): Entry => ({ id, name: id, category: 'llm-apis', url: 'https://example.org', summary: 'Hosted model API', free_type: 'free-tier', limits: [{what:'Requests', value:'10 per day', quote:'10 requests per day', source:'https://example.org/pricing'}], signup: {card_required:{value:null},phone_required:{value:null}}, regions:{restricted:{value:null}}, sources:[{url:'https://example.org/pricing',title:'Pricing'}], status:'verified', verified_by:'manual', last_verified:'2026-12-01' });

test('metadata gives counts and the latest checked date without overstating freshness', () => {
  const entries = ['groq', 'google-gemini', 'openrouter'].map(entry);
  entries[0].name = 'Groq';
  entries[1].last_verified = '2026-12-11';
  const pages = planSeo(entries, category, '2026-12-12').pages;
  const alt = pages.find(p => p.slug === 'alternatives/groq')!;
  assert.equal(alt.title, 'Free alternatives to Groq: limits compared (2026)');
  assert.equal(alt.description, 'Compare Groq with 2 free alternatives: quoted limits, card needed, commercial use and sources. Latest check 11 Dec 2026.');
  const compared = pages.find(p => p.kind === 'compared')!;
  assert.equal(compared.title, 'Free LLM APIs compared: limits and catches (2026)');
  assert.equal(compared.description, '3 free LLM APIs compared: quoted limits, card needed, commercial use and sources. Latest check 11 Dec 2026.');
});

test('compared page requires three checked entries and includes each', () => {
  const entries = ['groq', 'google-gemini', 'openrouter'].map(entry);
  const {pages} = planSeo(entries, category, '2026-12-12');
  const page = pages.find(p => p.slug === 'compared/llm-apis');
  assert.ok(page);
  assert.equal(page.rows.length, 3);
});

test('unchecked, expired and unquoted entries cannot qualify', () => {
  const entries = ['groq', 'google-gemini', 'openrouter', 'cohere'].map(entry);
  entries[1].status = 'unverified';
  entries[2].ends = {date:'2026-12-11',quote:'ends',source:'https://example.org'};
  entries[3].limits[0].quote = '';
  const plan = planSeo(entries, category, '2026-12-12');
  assert.equal(plan.pages.length, 0);
  assert.equal(plan.skipped.length, 5);
  for (const e of entries) assert.ok(plan.skipped.some(s => s.path === `alternatives/${e.id}` && s.reason));
});

test('alternatives use reviewed peers and need two other checked entries', () => {
  const entries = ['groq', 'google-gemini', 'openrouter'].map(entry);
  const result = planSeo(entries, category, '2026-12-12');
  const page = result.pages.find(p => p.slug === 'alternatives/groq');
  assert.ok(page);
  assert.equal(page.rows[0].id, 'groq');
  assert.equal(page.rows.length, 3);
  assert.ok(planSeo(entries.slice(0, 2), category, '2026-12-12').skipped.some(s => s.path === 'alternatives/groq'));
  const unknown = entries.map((e, i) => ({...e, id: `unknown-${i}`}));
  assert.equal(planSeo(unknown, category, '2026-12-12').pages.filter(p => p.kind === 'alternatives').length, 0);
});

test('reviewed catalogue functions have comparable peers without mixing speech directions', () => {
  const root = new URL('../data/', import.meta.url);
  const dirs = readdirSync(root, {withFileTypes:true}).filter(d => d.isDirectory()).map(d => d.name);
  const entries: Entry[] = dirs.flatMap(dir => readdirSync(new URL(`${dir}/`, root)).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(`${dir}/${f}`, root), 'utf8'))));
  const cats = dirs.map(id => ({id, name:id, title:id}));
  const find = (id: string) => {
    const subject = entries.find(e => e.id === id)!;
    assert.ok(subject, id);
    const page = planSeo(entries.filter(e => e.category === subject.category), cats.filter(c => c.id === subject.category), new Date().toISOString().slice(0, 10)).pages.find(p => p.slug === `alternatives/${id}`);
    assert.ok(page, id);
    return page.rows.map(e => e.id);
  };
  for (const id of ['nvidia-build', 'moonshine', 'vosk', 'cron-job-org', 'astro-examples', 'plausible', 'sentry-students', 'aws-activate', 'jina-reader', 'crawl4ai']) find(id);
  assert.ok(find('whisper').includes('vosk'));
  assert.ok(find('whisper').includes('moonshine'));
  assert.ok(!find('assemblyai').includes('piper'));
  assert.ok(!find('assemblyai').includes('kokoro'));
  assert.ok(!find('piper').includes('whisper'));
  assert.ok(!find('gladia').includes('parakeet'));
});

test('a later sourced limit cannot hide an unsourced headline limit', () => {
  const entries = ['groq', 'google-gemini', 'openrouter'].map(entry);
  entries[0].limits.unshift({what:'Headline', value:'unlimited', quote:'', source:''});
  const result = planSeo(entries, category, '2026-12-12');
  assert.ok(result.skipped.some(s => s.path === 'alternatives/groq'));
  assert.ok(!result.pages.some(p => p.rows.some(e => e.id === 'groq')));
});

test('cap records every omitted eligible path', () => {
  const cats = Array.from({length: 165}, (_, i) => ({ id:`c${String(i).padStart(3, '0')}`, name:`Category ${i}`, title:`Category ${i}` }));
  const entries = cats.flatMap(c => [0, 1, 2].map(i => ({...entry(`${c.id}-${i}`), category:c.id})));
  const result = planSeo(entries, cats, '2026-12-12');
  assert.equal(result.pages.length, 160);
  assert.equal(result.skipped.filter(s => s.reason.includes('cap')).length, 5);
  assert.equal(result.pages.length + result.skipped.length, cats.length + entries.length);
});

test('real catalogue output is unique, deterministic, evidenced and accounts for every path', () => {
  const root = new URL('../data/', import.meta.url);
  const dirs = readdirSync(root, {withFileTypes:true}).filter(d => d.isDirectory()).map(d => d.name).sort();
  const entries: Entry[] = dirs.flatMap(dir => readdirSync(new URL(`${dir}/`, root)).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(`${dir}/${f}`, root), 'utf8'))));
  const source = readFileSync(new URL('../src/lib/data.ts', import.meta.url), 'utf8');
  const cats = [...source.matchAll(/\{ id: '([^']+)', name: '([^']+)', title: '([^']+)'/g)].map(([, id, name, title]) => ({id, name, title}));
  const today = new Date().toISOString().slice(0, 10);
  const result = planSeo(entries, cats, today);
  console.info(`Catalogue: ${entries.length} entries, ${result.pages.length} pages, ${result.skipped.length} skipped`);
  assert.deepEqual(result, planSeo([...entries].reverse(), [...cats].reverse(), today));
  assert.ok(result.pages.length > 0 && result.pages.length <= 160);
  for (const prop of ['slug', 'title', 'description'] as const) {
    const values = result.pages.map(p => p[prop]);
    assert.deepEqual(values.filter((v, i) => values.indexOf(v) !== i), [], `duplicate ${prop}`);
  }
  assert.equal(result.pages.length + result.skipped.length, entries.length + cats.length);
  for (const p of result.pages) {
    assert.ok(p.title.length < 60, `${p.slug}: ${p.title}`);
    assert.doesNotMatch(p.title, / (and|for|or|with): limits compared/);
    assert.ok(p.description.length <= 160, `${p.slug}: ${p.description}`);
    assert.match(p.description, /Latest check \d{1,2} [A-Z][a-z]{2} \d{4}\.$/);
    assert.ok(!p.slug.startsWith('/') && !p.slug.endsWith('/'));
    assert.ok(p.intro && p.lastmod);
    assert.ok(p.rows.every(e => e.category === p.category && e.status !== 'unverified' && e.last_verified <= today && (!e.ends || e.ends.date >= today) && e.limits.some(l => (!l.kind || l.kind === 'limit') && l.quote && l.source)));
    if (p.kind === 'alternatives') assert.ok(p.subject && p.rows[0].id === p.subject.id && p.rows.length >= 3 && p.rows.length <= 7);
    else assert.ok(p.rows.length >= 3);
  }
  assert.ok(result.skipped.every(s => s.path && s.reason));
  for (const id of ['open-meteo', 'clerk-students', 'piper', 'whisper']) {
    const p = result.pages.find(p => p.slug === `alternatives/${id}`);
    if (p && id === 'piper') assert.ok(!p.rows.some(e => e.id === 'whisper'));
    if (p && id === 'whisper') assert.ok(!p.rows.some(e => e.id === 'piper'));
    if (id === 'open-meteo' || id === 'clerk-students') assert.equal(p, undefined);
  }
});
