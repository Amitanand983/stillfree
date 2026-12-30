// Sitemap of every public page, with the last check date for entries.
import type { APIRoute } from 'astro';
import { ENTRIES, LIVE, LATEST, CHANGE_RECORDS, GRAVEYARD, byCategory } from '../lib/data';
import { STACKS } from '../lib/stacks';
import { monthRoundups } from '../lib/change-months';
import { SEO_PAGES } from '../lib/seo-pages';

export const GET: APIRoute = ({ site }) => {
  // Pages are served with a trailing slash (other forms redirect), so list that form.
  const u = (p: string) => new URL(p === '/' ? p : p + '/', site).href;
  const rows: [string, string][] = [
    ['/', LATEST], ['/stacks', LATEST], ['/fit', LATEST], ['/shortlists', LATEST], ['/compare', LATEST], ['/contribute', LATEST], ['/about', LATEST], ['/how-we-check', LATEST], ['/no-longer-free', LATEST], ['/search', LATEST], ['/privacy', LATEST],
    ...LIVE.map((c): [string, string] => [`/${c.id}`, byCategory(c.id).map((e) => e.last_verified).sort().at(-1)!]),
    ...ENTRIES.map((e): [string, string] => [`/${e.category}/${e.id}`, e.last_verified]),
    ...STACKS.map((s): [string, string] => [`/stacks/${s.id}`, LATEST]),
    ['/changes', CHANGE_RECORDS[0]?.date ?? LATEST],
    ...CHANGE_RECORDS.map((c): [string, string] => [`/changes/${c.id}`, c.date]),
    ...monthRoundups(CHANGE_RECORDS, GRAVEYARD).map((r): [string, string] => [`/changes/month/${r.month}`, [...r.changes.map((c) => c.date), ...r.alsoEnded.map((g) => g.noticed)].sort().at(-1)!]),
    ...SEO_PAGES.map((p): [string, string] => [`/${p.slug}`, p.lastmod]),
  ];
  const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const unique = new Map<string, string>();
  for (const [p, d] of rows) {
    const url = u(p);
    if (!unique.has(url)) unique.set(url, d);
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    [...unique].map(([url, d]) => `  <url><loc>${escapeXml(url)}</loc><lastmod>${escapeXml(d)}</lastmod></url>`).join('\n') + '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
