// Open data: the free stacks, with entry ids (CC BY 4.0).
import type { APIRoute } from 'astro';
import raw from '../../../stacks/stacks.json';
export const GET: APIRoute = () => new Response(JSON.stringify({
  licence: 'CC BY 4.0 (credit stillfree.dev with a link)', source: 'https://stillfree.dev/stacks',
  stacks: raw.map((s) => ({ ...s, page: `https://stillfree.dev/stacks/${s.id}/` })),
}, null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
