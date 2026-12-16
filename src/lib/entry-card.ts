import type { Limit } from './data';

export function primaryMetric(limits: Limit[]): Limit {
  const recurring = new Set(['second', 'minute', 'hour', 'day', 'week', 'month', 'year']);
  return limits.filter((l) => (!l.kind || l.kind === 'limit') && l.highlight && l.n && recurring.has(l.n.per))
    .sort((a, b) => a.highlight! - b.highlight!)[0] ?? limits.find((l) => !l.kind || l.kind === 'limit') ?? limits[0];
}

// Do not repeat the same allowance, even when it is described under another scope.
export function secondaryMetric(limits: Limit[], primary: Limit): Limit | undefined {
  const recurring = new Set(['second', 'minute', 'hour', 'day', 'week', 'month', 'year']);
  return limits.filter((l) => {
    if (l === primary || (l.kind && l.kind !== 'limit') || !l.n || !recurring.has(l.n.per)) return false;
    if (!primary.n) return true;
    return !(l.n.unit === primary.n.unit && l.n.per === primary.n.per &&
      l.n.unlimited === primary.n.unlimited && l.n.amount === primary.n.amount);
  }).sort((a, b) => (a.highlight ?? Infinity) - (b.highlight ?? Infinity))[0];
}

export function proofKey(l: Pick<Limit, 'quote' | 'source' | 'quote_context'>): string {
  return JSON.stringify([l.quote, l.quote_context ?? '', l.source]);
}

export function sameProof(a: Pick<Limit, 'quote' | 'source' | 'quote_context'>, b: Pick<Limit, 'quote' | 'source' | 'quote_context'>): boolean {
  return proofKey(a) === proofKey(b);
}
