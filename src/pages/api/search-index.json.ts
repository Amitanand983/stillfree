// What the browser needs to search: one compact doc per entry, the synonym list, and similar entries.
import type { APIRoute } from 'astro';
import { ENTRIES, categoryName, FREE_TYPE, logo, monogram, headline, limitShort } from '../../lib/data';
import { SIMILAR } from '../../lib/similar';
import synonyms from '../../../search/synonyms.json';

export const GET: APIRoute = () => new Response(JSON.stringify({
  synonyms,
  docs: ENTRIES.map((e) => ({
    id: e.id, c: e.category, url: `/${e.category}/${e.id}/`, name: e.name, cn: categoryName(e.category), s: e.summary, logo: logo(e.id) ?? '', mark: monogram(e.id, e.name), v: limitShort(headline(e)), ft: FREE_TYPE[e.free_type],
    fields: {
      n: e.name, m: (e.models ?? []).join(' '), c: `${categoryName(e.category)} ${FREE_TYPE[e.free_type]}`, h: e.summary.split(/(?<=[.:])\s/)[0], s: e.summary,
      f: e.limits.map((l) => `${l.what} ${l.value}`).join(' '),
    },
    sim: SIMILAR[e.id],
  })),
}), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
