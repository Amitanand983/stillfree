// Open data: free offers that ended, and confirmed changes to free plans (CC BY 4.0).
import type { APIRoute } from 'astro';
import { GRAVEYARD, CHANGE_RECORDS, LATEST } from '../../lib/data';
export const GET: APIRoute = () => new Response(JSON.stringify({
  licence: 'CC BY 4.0 (credit stillfree.dev with a link)', source: 'https://stillfree.dev/no-longer-free/', updated: LATEST,
  ended: GRAVEYARD.map((g) => ({ ...g, page: `https://stillfree.dev/no-longer-free/#${g.id}` })),
  changes: CHANGE_RECORDS.map(({ id, entryId, category, provider, fact, date, type, old, new: next, source, oldSource }) =>
    ({ id, entryId, category, provider, fact, date, type, old, new: next, source, oldSource, page: `https://stillfree.dev/changes/${id}/` })),
}, null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
