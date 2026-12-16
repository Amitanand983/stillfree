import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { planSeo } from '../src/lib/seo-plan.ts';
import { comparisonProof } from '../src/lib/seo-proof.ts';
import type { Entry } from '../src/lib/data.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('SEO routes render generated pages through the shared comparison view', () => {
  for (const route of ['alternatives/[id]', 'compared/[category]']) {
    const path = `src/pages/${route}.astro`;
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)));
    const source = read(path);
    assert.match(source, /SEO_PAGES/);
    assert.match(source, /SeoComparison/);
    assert.match(source, /getStaticPaths/);
  }
});

test('category and provider discovery links only point at available SEO pages', () => {
  const category = read('src/pages/[category]/index.astro');
  const entry = read('src/pages/[category]/[id].astro');
  assert.match(category, /SEO_PAGES\.find/);
  assert.match(category, /comparedPage\.slug/);
  assert.match(entry, /SEO_PAGES\.find/);
  assert.match(entry, /alternativesPage\.slug/);
});

test('comparison uses the proof model in a responsive table with metadata and restrictions', () => {
  const view = read('src/components/SeoComparison.astro');
  assert.match(view, /itemListElement: page\.rows\.map/);
  assert.match(view, /comparisonProof\(page\.rows\)/);
  assert.match(view, /proof\.map/);
  assert.match(view, /proof\.quote/);
  assert.match(view, /proof\.anchor/);
  assert.match(view, /proof\.source/);
  assert.match(view, /entry\.category.*entry\.id/);
  assert.match(view, /commercial\.value/);
  assert.match(view, /commercial\.source/);
  assert.match(view, /Not confirmed/);
  assert.match(view, /entry\.ends/);
  assert.match(view, /entry\.last_verified/);
  assert.match(view, /Personal or non-commercial use only/);
  assert.match(view, /<table\b/);
  assert.match(view, /<thead\b/);
  assert.match(view, /<tbody\b/);
  for (const heading of ['Provider', 'Free limit', 'Card required', 'Commercial use', 'Checked']) assert.ok(view.includes(heading));
  assert.match(view, /scope="col"/);
  assert.match(view, /scope="row"/);
  assert.match(view, /@media/);
  assert.doesNotMatch(view, /entry\.limits\.map|quote_context/);
});

test('real generated alternatives and compared pages show each exact proof once', () => {
  const root = new URL('../data/', import.meta.url);
  const dirs = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  const entries: Entry[] = dirs.flatMap(dir => readdirSync(new URL(`${dir}/`, root)).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(`${dir}/${f}`, root), 'utf8'))));
  const pages = planSeo(entries, dirs.map(id => ({ id, name: id, title: id })), new Date().toISOString().slice(0, 10)).pages;
  for (const kind of ['alternatives', 'compared']) assert.ok(pages.some(p => p.kind === kind));
  for (const page of pages) {
    const rows = comparisonProof(page.rows);
    assert.equal(rows.length, page.rows.length, page.slug);
    const quotes = rows.filter(r => r.proof?.quote).map(r => r.proof!.quote);
    assert.equal(new Set(quotes).size, quotes.length, page.slug);
    const anchors = new Set(rows.filter(r => r.proof?.quote).map(r => r.proof!.anchor));
    for (const [i, row] of rows.entries()) {
      const expected = page.rows[i].limits.find(l => !l.kind || l.kind === 'limit');
      assert.equal(row.limit, expected, page.slug);
      assert.equal(row.proof?.source, expected?.source, page.slug);
      assert.ok(row.proof && anchors.has(row.proof.anchor), page.slug);
    }
  }
});

test('shared exact proof is quoted once and later rows link to it with their own source', () => {
  const make = (id: string, source: string) => ({ id, limits: [{ what: 'Requests', value: '10', quote: '10 requests', source }] }) as Entry;
  const rows = comparisonProof([make('one', 'https://one.example'), make('two', 'https://two.example')]);
  assert.equal(rows[0].proof?.quote, '10 requests');
  assert.equal(rows[1].proof?.quote, undefined);
  assert.equal(rows[1].proof?.anchor, rows[0].proof?.anchor);
  assert.equal(rows[1].proof?.source, 'https://two.example');
});
