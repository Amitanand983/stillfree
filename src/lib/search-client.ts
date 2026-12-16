// Browser side of search: loads the index once, ranks by words instantly, and asks the
// meaning search (/api/search, a Cloudflare function) for more. If that is unavailable, words alone.
import { createSearch, type Hit } from './search';
import { createIndexLoader, createMeaningClient, firstResult } from './search-core';

export type IndexDoc = { id: string; c: string; url: string; name: string; cn: string; s: string; logo: string; mark: string; v: string; ft: string; fields: Record<string, string>; sim: string[] };
type Index = { docs: IndexDoc[]; byId: Map<string, IndexDoc>; words: (q: string, limit?: number) => Hit[] };

export const loadIndex = createIndexLoader<Index>(fetch, (j: { docs: IndexDoc[]; synonyms: string[][] }) => ({
  docs: j.docs, byId: new Map(j.docs.map((d) => [d.id, d])), words: createSearch(j.docs, j.synonyms),
}));

export const meaning = createMeaningClient(fetch, Date.now);

// Resolve against the submitted input, never the previously painted list.
export async function pickCurrent(q: string, current: () => string) {
  const idx = await loadIndex();
  return firstResult(q, (value) => idx.words(value, 1).map((h) => idx.byId.get(h.id)!).filter(Boolean),
    async (value) => (await meaning(value))?.map((id) => idx.byId.get(id)!).filter(Boolean) ?? null, current);
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
