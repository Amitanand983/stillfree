// Open data: every entry, as stored in data/ except status, which is worked out from the facts (CC BY 4.0).
import type { APIRoute } from 'astro';
import { ENTRIES, LATEST, categoryName } from '../../lib/data';
export const GET: APIRoute = () => new Response(JSON.stringify({
  licence: 'CC BY 4.0 (credit stillfree.dev with a link)', source: 'https://stillfree.dev', updated: LATEST, count: ENTRIES.length,
  entries: ENTRIES.map((e) => ({ ...e, category_name: categoryName(e.category), page: `https://stillfree.dev/${e.category}/${e.id}/` })),
}, null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
