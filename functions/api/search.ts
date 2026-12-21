// Meaning search: GET /api/search?q=… → entries closest in meaning to the query.
// Runs as a Cloudflare Pages Function. Needs the Workers AI binding "AI" (Pages settings → Bindings)
// and the vectors from `npm run embed`. Without either, it answers 503 and the site uses word search.
// Daily limits (per network and for the whole site) protect the free Workers AI allowance; past them it
// answers 429 and the site uses word search too. Repeated queries come from the cache and don't count.
import vectors from '../../search/embeddings.json';
import { clientId, secondsToMidnight, take, utcDay, type D1 } from '../../src/lib/daily-guard.ts';

type Env = { AI?: { run: (model: string, input: unknown) => Promise<{ data: number[][] }> }; VISITS?: D1 };
// The site asks while you type, so one search can be a few calls. 20,000 calls is roughly a fifth of the
// 10,000 free Neurons a day (usually under 50 tokens a call, 1,841 Neurons per million tokens).
export const PER_CLIENT = 300;
export const PER_DAY = 20_000;
const data = vectors as { model: string; entries: Record<string, { v: number[] }> };
const ids = Object.keys(data.entries);
// bge models work best when short queries carry this instruction; entry text was embedded without it.
const PREFIX = 'Represent this sentence for searching relevant passages: ';
const json = (body: unknown, status = 200, cache = 'public, max-age=86400') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });

export const onRequestGet = async ({ request, env, waitUntil }: { request: Request; env: Env; waitUntil: (p: Promise<unknown>) => void }) => {
  // Cut by code point, not code unit: slice() can split an emoji in half, and the lone surrogate then makes encodeURIComponent throw.
  const q = Array.from((new URL(request.url).searchParams.get('q') ?? '').trim().toLowerCase().replace(/\s+/g, ' ')).slice(0, 120).join('');
  if (q.length < 3) return json({ results: [] });
  if (!env.AI || !ids.length) return json({ error: 'meaning search is not set up' }, 503, 'no-store');

  // Same query, same answer: keep it at the edge for a day so repeats cost nothing.
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(`https://stillfree.dev/api/search?q=${encodeURIComponent(q)}`);
  const hit = await cache.match(key);
  if (hit) return hit;

  // If the daily tables can't be used, search still answers: Workers AI's own free allowance is the backstop.
  let allowed = true;
  if (env.VISITS) try {
    const day = utcDay();
    allowed = await take(env.VISITS, day, 'search', await clientId(env.VISITS, request, 'search', day), PER_CLIENT)
      && await take(env.VISITS, day, 'search', 'all', PER_DAY);
  } catch { /* allowed */ }
  if (!allowed) {
    const res = json({ error: 'daily limit for meaning search reached' }, 429, 'no-store');
    res.headers.set('retry-after', String(secondsToMidnight()));
    return res;
  }

  let answer: unknown;
  try { answer = (await env.AI.run(data.model, { text: [PREFIX + q] })).data[0]; }
  catch { return json({ error: 'meaning search is unavailable right now' }, 503, 'no-store'); }
  // A reply that isn't one vector of the stored size would score every entry as NaN, so treat it as unavailable.
  const dims = data.entries[ids[0]].v.length;
  const unavailable = () => json({ error: 'meaning search is unavailable right now' }, 503, 'no-store');
  if (!Array.isArray(answer) || answer.length !== dims || !answer.every((x) => typeof x === 'number' && Number.isFinite(x)))
    return unavailable();
  const v = answer as number[];
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  // A zero vector (or one whose squares underflow or overflow) ranks nothing: the first three entries would be
  // returned and cached for a day as if they were a real answer.
  if (!(norm > 0 && Number.isFinite(norm))) return unavailable();
  const results = ids.map((id) => {
    const e = data.entries[id].v;
    let s = 0;
    for (let i = 0; i < e.length; i++) s += e[i] * v[i];
    return { id, score: Math.round((s / norm) * 1000) / 1000 };
  }).sort((a, b) => b.score - a.score).filter((r, i) => i < 3 || r.score >= 0.55).slice(0, 12);

  const res = json({ results });
  waitUntil(cache.put(key, res.clone()));
  return res;
};
