import { createHash } from 'node:crypto';

// Keep the search text and hash in one place for both embedding and offline checks.
export const embeddingText = (e, catName) => [e.name, catName[e.category] ?? e.category, e.summary, ...(e.models ?? []),
  ...e.limits.filter((l) => (l.kind ?? 'limit') === 'limit').map((l) => `${l.what}: ${l.value}`)].join('. ').slice(0, 2000);
export const embeddingHash = (model, e, catName) => createHash('sha1').update(model + embeddingText(e, catName)).digest('hex').slice(0, 12);
export function checkFreshness(entries, store, catName) {
  const missing = [], stale = [];
  for (const e of entries) {
    const vector = store.entries[e.id];
    if (!vector || !Array.isArray(vector.v) || !vector.v.length) missing.push(e.id);
    else if (vector.h !== embeddingHash(store.model, e, catName)) stale.push(e.id);
  }
  return { missing: missing.sort(), stale: stale.sort() };
}
