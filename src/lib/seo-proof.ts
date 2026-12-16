import type { Entry } from './data.ts';

// Keep the displayed limit and its proof together; share identical excerpts on a page.
export function comparisonProof(entries: Entry[]) {
  const seen = new Map<string, string>();
  return entries.map((entry, index) => {
    const limit = entry.limits.find(l => !l.kind || l.kind === 'limit');
    if (!limit?.quote || !limit.source) return { entry, limit, proof: undefined };
    let anchor = seen.get(limit.quote);
    const first = !anchor;
    if (!anchor) {
      anchor = `proof-${index + 1}`;
      seen.set(limit.quote, anchor);
    }
    return { entry, limit, proof: { anchor, source: limit.source, quote: first ? limit.quote : undefined } };
  });
}
