// Sort options for category pages, built from the checked numbers in limits[].n.
import type { Entry } from './data';

const UNIT: Record<string, string> = {
  requests: 'requests', tokens: 'tokens', neurons: 'neurons', emails: 'emails', contacts: 'contacts',
  gb_storage: 'GB of storage', gb_transfer: 'GB of bandwidth', gb_ingest: 'GB of data ingested',
  build_minutes: 'build minutes', compute_hours: 'compute hours', gpu_hours: 'GPU hours', instance_hours: 'instance hours',
  users: 'users', projects: 'projects', databases: 'databases', monitors: 'monitors', events: 'events', errors: 'errors',
  characters: 'characters', audio_hours: 'hours of audio', credits_usd: 'credit (US$)', rows_read: 'rows read',
  operations: 'operations', collections: 'collections', searches: 'searches', pages: 'pages', files: 'files',
  builds: 'builds', sites: 'sites', seats: 'seats', jobs: 'jobs', vcpu_minutes: 'vCPU minutes', series: 'series',
};
const PER: Record<string, string> = { second: 'a second', minute: 'a minute', hour: 'an hour', day: 'a day', week: 'a week', month: 'a month', year: 'a year', once: 'one-off', cap: '' };
// Seconds in each period, so limits over different periods can be compared.
const SECS: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 };
// Short-term rate limits and long-term quotas answer different questions, so they sort separately.
const bucket = (per: string) => (per === 'cap' || per === 'once' ? per : SECS[per] < 86400 ? 'rate' : 'quota');

export type SortOption = { key: string; label: string };
export type SortValues = Record<string, { v: number; i: number }>;

export function sortOptions(list: Entry[]) {
  const pers: Record<string, Record<string, number>> = {};
  const per: Record<string, SortValues> = {};
  list.forEach((e) => e.limits.forEach((l) => {
    if (!l.n || l.n.scope) return;
    const k = `${l.n.unit}.${bucket(l.n.per)}`;
    (pers[k] ??= {})[l.n.per] = (pers[k][l.n.per] ?? 0) + 1;
  }));
  const options: (SortOption & { per: string })[] = [];
  for (const [k, counts] of Object.entries(pers)) {
    // Show values in the period most entries use.
    const p = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const [unit] = k.split('.');
    const label = p === 'once' ? `Most one-off ${UNIT[unit]}` : `Most ${UNIT[unit]}${PER[p] ? ' ' + PER[p] : ''}`;
    options.push({ key: k, label, per: p });
  }
  for (const e of list) {
    per[e.id] = {};
    e.limits.forEach((l, i) => {
      if (!l.n || l.n.scope) return;
      const o = options.find((x) => x.key === `${l.n!.unit}.${bucket(l.n!.per)}`)!;
      const amount = l.n.unlimited ? Number.MAX_VALUE : l.n.amount;
      const v = l.n.unlimited ? amount : l.n.per in SECS ? amount * (SECS[o.per] / SECS[l.n.per]) : amount;
      // The stricter limit wins when one provider lists two of the same kind.
      if (!per[e.id][o.key] || v < per[e.id][o.key].v) per[e.id][o.key] = { v, i };
    });
  }
  // Only worth offering when at least two entries can be compared.
  const useful = options.filter((o) => list.filter((e) => per[e.id][o.key]).length >= 2)
    .sort((a, b) => list.filter((e) => per[e.id][b.key]).length - list.filter((e) => per[e.id][a.key]).length)
    .map(({ key, label }) => ({ key, label }));
  return { options: useful, values: per };
}
