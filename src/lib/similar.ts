// "Similar free tiers": the closest entries to each entry, worked out at build time.
// Uses the meaning vectors in search/embeddings.json when every entry has one; until then,
// shared distinctive words (TF-IDF) over the entry's summary, category, models and fact names.
import { ENTRIES, categoryName, type Entry } from './data';
import embeddings from '../../search/embeddings.json';
import { norm } from './search';

export const docText = (e: Entry) =>
  [e.name, categoryName(e.category), e.summary, ...(e.models ?? []), ...e.limits.filter((l) => (l.kind ?? 'limit') === 'limit').map((l) => l.what)].join('. ');

const STOP = new Set('a an and or the of to in on for with by per is are be at as from up it its this that your you free plan tier limit limits month day minute hour year requests request per not no yes more most first each all any one two can student students education educational pack school academic verified startup startups credits credit program self hosted open source api'.split(' '));
// Categories that group things by who they're for, not what they do: similarity there comes from purpose, not the shared label.
const MIXED = new Set(['students', 'startup-credits', 'open-source-maintainers', 'oss-alternatives', 'public-apis']);
const cos = (a: number[], b: number[]) => { let s = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return s / (Math.sqrt(x * y) || 1); };

const brand = (name: string) => name.toLowerCase().replace(/^(github|google|the)\s+/, '$1 ').split(/[\s.(]/).filter(Boolean).slice(0, name.toLowerCase().startsWith('github') || name.toLowerCase().startsWith('google') ? 2 : 1).join(' ');
const vecs = (embeddings as { entries: Record<string, { v: number[] }> }).entries;
export const SIMILAR_METHOD = ENTRIES.every((e) => vecs[e.id]?.v?.length) ? 'meaning' : 'words';

function wordVectors() {
  const docs = ENTRIES.map((e) => norm(docText(e).replace(/\(.*?\)/g, ' ')).split(' ').filter((w) => w.length > 2 && !STOP.has(w) && !/^\d/.test(w)));
  const df = new Map<string, number>();
  docs.forEach((d) => new Set(d).forEach((w) => df.set(w, (df.get(w) ?? 0) + 1)));
  const vocab = [...df.keys()].filter((w) => df.get(w)! >= 2 && df.get(w)! < ENTRIES.length * 0.3);
  const ix = new Map(vocab.map((w, i) => [w, i]));
  return docs.map((d) => {
    const v = new Array(vocab.length).fill(0);
    d.forEach((w) => { const i = ix.get(w); if (i !== undefined) v[i] += Math.log(ENTRIES.length / df.get(w)!); });
    return v;
  });
}

const V = SIMILAR_METHOD === 'meaning' ? ENTRIES.map((e) => vecs[e.id].v) : wordVectors();

// Same category gets a nudge: a developer looking at Groq mostly wants other LLM APIs.
export const SIMILAR: Record<string, string[]> = Object.fromEntries(ENTRIES.map((e, i) => {
  const ranked = ENTRIES.map((o, j) => ({ id: o.id, s: i === j ? -1 : cos(V[i], V[j]) + (o.category === e.category && !MIXED.has(e.category) ? 0.25 : 0) }))
    .sort((a, b) => b.s - a.s).filter((x) => x.s > (SIMILAR_METHOD === 'meaning' ? 0.6 : 0.2)).slice(0, 4).map((x) => x.id);
  // Shared words can't tell what an open-source tool or a public API does. Until meaning vectors exist,
  // those categories only link the same brand (Clerk for students → Clerk).
  if (SIMILAR_METHOD === 'words' && MIXED.has(e.category)) return [e.id, ENTRIES.filter((o) => o.id !== e.id && brand(o.name) === brand(e.name)).slice(0, 4).map((o) => o.id)];
  return [e.id, ranked];
}));
