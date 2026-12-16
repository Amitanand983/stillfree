// What /compare needs for every entry. Kept out of the page so the page stays small and this file caches on its own.
import type { APIRoute } from 'astro';
import { ENTRIES, categoryName, FREE_TYPE, formatDate, logo, monogram, host } from '../../lib/data';

const fact = (f: { value: boolean | null; quote?: string; source?: string }, yes: string, no: string) =>
  ({ text: f.value === null ? 'Not stated' : f.value ? yes : no, quote: f.quote ?? '', source: f.source ?? '' });

export const GET: APIRoute = () => new Response(JSON.stringify(ENTRIES.map((e) => ({
  id: e.id, name: e.name, cat: e.category, catName: categoryName(e.category), type: FREE_TYPE[e.free_type],
  url: e.url, host: host(e.url), logo: logo(e.id) ?? '', mark: monogram(e.id, e.name), checked: formatDate(e.last_verified), use: e.use,
  limits: e.limits.map((l) => ({ what: l.what, value: l.value, quote: l.quote, source: l.source, kind: l.kind ?? 'limit', quote_context: l.quote_context })),
  card: fact(e.signup.card_required, 'Needed', 'Not needed'),
  phone: fact(e.signup.phone_required, 'Needed', 'Not needed'),
  regions: fact(e.regions.restricted, 'Limited', 'Worldwide'),
}))), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
