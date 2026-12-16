// An entry's status, worked out from its facts instead of stored in its file, so it can't go stale.
// - unverified: the file says so (nobody has checked the entry yet).
// - verified: every fact the entry states has a quote and a source link, and a person has reviewed it.
// - partial: anything else.
// A null fact is one the provider doesn't state. The page says "not stated", which is itself the checked
// answer, so it doesn't hold an entry back.
import type { Entry, Fact } from './data';
export type Status = 'verified' | 'partial' | 'unverified';

const quoted = (f: { quote?: string; source?: string }) => Boolean(f.quote?.trim() && f.source?.trim());

// The facts an entry states without a quote and source, by name.
export function unquotedFacts(e: Pick<Entry, 'limits' | 'signup' | 'regions' | 'ends' | 'snippet'>): string[] {
  const stated = (what: string, f: Fact) => (f.value !== null && !quoted(f) ? [what] : []);
  return [
    ...e.limits.filter((l) => !quoted(l)).map((l) => l.what),
    ...stated('card', e.signup.card_required), ...stated('phone', e.signup.phone_required), ...stated('regions', e.regions.restricted),
    ...(e.ends && !quoted(e.ends) ? ['ends'] : []),
    ...(e.snippet?.base_url_quote && !e.snippet.base_url_source ? ['base url'] : []),
  ];
}

export function entryStatus(e: Pick<Entry, 'limits' | 'signup' | 'regions' | 'ends' | 'snippet' | 'verified_by'> & { status?: string }): Status {
  if (e.status === 'unverified') return 'unverified';
  return e.verified_by === 'agent' || unquotedFacts(e).length ? 'partial' : 'verified';
}
