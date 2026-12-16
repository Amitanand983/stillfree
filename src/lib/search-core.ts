// Dependency-free search lifecycle helpers; fetch and time are injectable for tests.
export function createIndexLoader<T = unknown>(fetcher: typeof fetch, convert: (data: any) => T = (data) => data as T) {
  let loading: Promise<T> | null = null;
  return function load(): Promise<T> {
    if (!loading) loading = Promise.resolve().then(() => fetcher('/api/search-index.json')).then((r) => {
      if (!r.ok) throw new Error(`Search index: ${r.status}`);
      return r.json();
    }).then(convert).catch((error) => { loading = null; throw error; });
    return loading;
  };
}

export function createMeaningClient(fetcher: typeof fetch, now: () => number, cooldown = 60_000) {
  let ctrl: AbortController | null = null, downUntil = 0;
  const cache = new Map<string, string[]>();
  return async function meaning(q: string): Promise<string[] | null> {
    const key = q.trim().toLowerCase();
    if (key.length < 3 || now() < downUntil) return null;
    if (cache.has(key)) return cache.get(key)!;
    ctrl?.abort();
    ctrl = new AbortController();
    try {
      const r = await fetcher(`/api/search?q=${encodeURIComponent(key)}`, { signal: ctrl.signal });
      if (r.status === 503 || r.status === 429 || r.status === 404) { downUntil = now() + cooldown; return null; }
      if (!r.ok) return null;
      const ids = ((await r.json()) as { results: { id: string }[] }).results.map((x) => x.id);
      downUntil = 0; cache.set(key, ids); return ids;
    } catch { return null; }
  };
}

// Word results are immediate; only ask meaning if there are no word hits.
export async function firstResult<T>(q: string, words: (q: string) => T[], meaning: (q: string) => Promise<T[] | null>, current: () => string): Promise<T | null> {
  if (!q.trim() || current() !== q) return null;
  const first = words(q)[0] ?? (await meaning(q))?.[0] ?? null;
  return current() === q ? first : null;
}
