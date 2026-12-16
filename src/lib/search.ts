// Word search shared by ⌘K, the homepage window and /search. Runs in the browser; no dependencies.
// Ranks by where a word matches (name > models > category > summary > facts), accepts synonyms,
// word prefixes and small typos, and rewards documents that match more of the query.

export type Doc = { id: string; fields: Record<string, string> };
export type Hit = { id: string; score: number };

const STOP = new Set(['a', 'an', 'the', 'for', 'to', 'of', 'and', 'or', 'in', 'on', 'with', 'my', 'i', 'me', 'is', 'it', 'free', 'tier', 'tiers', 'best', 'good', 'cheap', 'alternative', 'alternatives', 'like', 'similar', 'service', 'services', 'tool', 'tools', 'want', 'need', 'something', 'that', 'can', 'do', 'how', 'what', 'which']);
// h is the summary's first sentence, which says what the thing is ("Serverless Postgres.").
export const WEIGHTS: Record<string, number> = { n: 10, m: 5, h: 4, c: 4, s: 3, f: 1 };

export const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9.+#]+/g, ' ').replace(/(^|\s)[.+]+|[.+]+(\s|$)/g, ' ').trim();
const tokens = (s: string) => norm(s).split(' ').filter(Boolean);

// Damerau-free Levenshtein, stopping early once over the limit.
function close(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

export function createSearch(docs: Doc[], synonyms: string[][] = [], weights = WEIGHTS) {
  const prepared = docs.map((d) => {
    const f: Record<string, Set<string>> = {};
    const phrase: Record<string, string> = {};
    for (const [k, v] of Object.entries(d.fields)) { f[k] = new Set(tokens(v)); phrase[k] = ' ' + norm(v) + ' '; }
    return { id: d.id, f, phrase, name: norm(d.fields.n ?? '') };
  });
  const vocab = new Set(prepared.flatMap((p) => Object.values(p.f).flatMap((s) => [...s])));
  const groups = synonyms.map((g) => g.map(norm).filter(Boolean));

  // Each query word becomes a set of alternatives: itself, its synonyms, and near spellings from our vocabulary.
  function expand(q: string) {
    const nq = ' ' + norm(q) + ' ';
    const words = tokens(q).filter((w) => !STOP.has(w));
    const alts = words.map((w) => {
      const out = new Map<string, number>([[w, 1]]);
      if (w.length >= 4 && !vocab.has(w)) for (const v of vocab) if (v[0] === w[0] && close(w, v, w.length >= 8 ? 2 : 1)) out.set(v, 0.6);
      for (const g of groups) if (g.includes(w)) for (const t of g) if (!out.has(t)) out.set(t, 0.7);
      return out;
    });
    // Multi-word synonyms ("text to speech") match as phrases on top of single words.
    const phrases = new Map<string, number>();
    for (const g of groups) if (g.some((t) => t.includes(' ') && nq.includes(' ' + t + ' '))) for (const t of g) phrases.set(t, 0.8);
    return { words, alts, phrases };
  }

  // A term's score is the sum over fields, so a word in the name and the summary beats one in the summary only.
  function score(p: (typeof prepared)[number], term: string, w: number, skipFacts = false) {
    let sum = 0;
    for (const [k, set] of Object.entries(p.f)) {
      if (skipFacts && k === 'f') continue;
      const fw = weights[k] ?? 1;
      if (term.includes(' ')) { if (p.phrase[k].includes(' ' + term + ' ')) sum += fw * w; continue; }
      if (set.has(term)) sum += fw * w;
      else if (term.length >= 3) for (const t of set) if (t.startsWith(term)) { sum += fw * w * 0.7; break; }
    }
    return sum;
  }

  return function search(q: string, limit = 50): Hit[] {
    const { words, alts, phrases } = expand(q);
    if (!words.length && !phrases.size) return [];
    const nq = norm(q);
    const hits: Hit[] = [];
    for (const p of prepared) {
      let total = 0, matched = 0;
      alts.forEach((alt) => {
        // The word itself counts in full; its best synonym or near spelling adds half on top.
        let direct = 0, other = 0;
        for (const [t, w] of alt) { const v = score(p, t, w); if (w === 1) direct = v; else other = Math.max(other, v); }
        const best = direct + (direct ? 0.5 : 0.6) * other;
        if (best > 0) { matched++; total += best; }
      });
      let ph = 0;
      for (const [t, w] of phrases) ph = Math.max(ph, score(p, t, w, true));
      if (ph > 0) { total += ph; if (!matched) matched = Math.max(1, Math.ceil(words.length / 2)); }
      if (!total) continue;
      // Most of the query should match; a one-word hit on a five-word query is noise.
      const need = words.length <= 2 ? words.length : Math.ceil(words.length * 0.6);
      if (matched < Math.min(need, words.length) && !ph) continue;
      let s = total * (words.length ? (matched / words.length) ** 2 : 1);
      if (p.name === nq) s += 40;
      else if (nq && p.name.startsWith(nq)) s += 15;
      hits.push({ id: p.id, score: s });
    }
    hits.sort((a, b) => b.score - a.score);
    // Drop the long tail of weak matches: anything under a fifth of the best score.
    const floor = (hits[0]?.score ?? 0) * 0.2;
    return hits.filter((h) => h.score >= floor).slice(0, limit);
  };
}
