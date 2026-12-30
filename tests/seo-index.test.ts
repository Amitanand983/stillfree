import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const pages = [
  { kind: 'alternatives', slug: 'alternatives/example', title: 'Example alternatives', description: 'Compare options', lastmod: '2026-12-01' },
  { kind: 'compared', slug: 'compared/hosting', title: 'Hosting compared', description: 'Compare hosting', lastmod: '2026-12-02' },
];
const moduleUrl = (source: string) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const stubs: Record<string, string> = {
  '../lib/data': `export const OPEN_SOURCE = true, REPO = 'https://github.com/example/repo', ENTRIES = [], LIVE = [], CHANGE_RECORDS = [{id:'example',date:'2026-01-01'}], LATEST = '2026-01-01', GRAVEYARD = []; export const byCategory = () => []; export const headline = () => null; export const limitShort = () => '';`,
  '../lib/stacks': 'export const STACKS = [];',
  '../lib/change-months': 'export const monthRoundups = () => [];',
  '../lib/seo-pages': `export const SEO_PAGES = ${JSON.stringify(pages)};`,
};
async function loadPage(file: string) {
  let source = readFileSync(new URL(`../src/pages/${file}`, import.meta.url), 'utf8');
  for (const [name, code] of Object.entries(stubs)) source = source.replaceAll(`'${name}'`, `'${moduleUrl(code)}'`);
  return import(moduleUrl(stripTypeScriptTypes(source, { mode: 'strip' })));
}

test('sitemap includes each SEO canonical URL and its lastmod exactly once, with XML escaping', async () => {
  const { GET } = await loadPage('sitemap.xml.ts');
  const response = GET({ site: new URL('https://example.test/?a=1&b=2') });
  const xml = await response.text();
  assert.ok(xml.includes('<loc>https://example.test/changes/example/</loc>'));
  for (const page of pages) {
    const loc = `https://example.test/${page.slug}/`;
    assert.equal(xml.split(`<loc>${loc}</loc>`).length - 1, 1);
    assert.ok(xml.includes(`<loc>${loc}</loc><lastmod>${page.lastmod}</lastmod>`));
  }
  assert.ok(!xml.includes('&b='));
});

test('llms.txt lists each SEO page by its canonical URL and title', async () => {
  const { GET } = await loadPage('llms.txt.ts');
  const text = await GET({}).text();
  for (const page of pages) assert.ok(text.includes(`[${page.title}](https://stillfree.dev/${page.slug}/)`));
});

test('sitemap escapes XML characters and deduplicates canonical paths', async () => {
  let source = readFileSync(new URL('../src/pages/sitemap.xml.ts', import.meta.url), 'utf8');
  const duplicatePages = [{ slug: 'alternatives/a&b', lastmod: '2026-01-01' }, { slug: 'alternatives/a&b', lastmod: '2026-01-01' }];
  for (const [name, code] of Object.entries({ ...stubs, '../lib/seo-pages': `export const SEO_PAGES = ${JSON.stringify(duplicatePages)};` })) source = source.replaceAll(`'${name}'`, `'${moduleUrl(code)}'`);
  const { GET } = await import(moduleUrl(stripTypeScriptTypes(source, { mode: 'strip' })));
  const xml = await GET({ site: new URL('https://example.test') }).text();
  assert.equal(xml.split('<loc>https://example.test/alternatives/a&amp;b/</loc>').length - 1, 1);
  assert.ok(!xml.includes('/alternatives/a&b/'));
});

test('SEO OG paths map each slug to the same key and use a dedicated text tree', () => {
  const og = readFileSync(new URL('../src/lib/og.ts', import.meta.url), 'utf8');
  assert.match(og, /SEO_PAGES\.map\(\(\w+\)\s*=>\s*\(\{\s*slug:\s*\w+\.slug,\s*kind:\s*'seo' as const,\s*key:\s*\w+\.slug\s*\}\)\)/);
  assert.match(og, /kind === 'seo'\s*\?\s*seoTree\(key!\)/);
});
