// "Grab it while it's free": Amit's premium billboard at the top of the homepage.
// Only his picks go in (data/spotlight.json), in the order he lists them. Every slide is an
// existing, checked entry: kind, a short display value taken from the entry's quotes, a one-line
// pitch and an art scene. Stale or ended slides drop out at build time and again in the browser
// (src/components/Spotlight.astro), so nothing out of date stays up between deploys.
import raw from '../../data/spotlight.json';
import { ENTRIES, type Entry } from './data';

export type SpotKind = 'ends' | 'new' | 'value' | 'sponsored';
// Art scenes drawn in src/components/SpotArt.astro; "drawing" is the category illustration.
export type SpotArt = 'drawing' | 'voice' | 'transcript' | 'race' | 'cluster';
type Raw = { id: string; kind: SpotKind; added: string; big: string; unit: string; pitch: string; upto?: boolean; art?: SpotArt; tab?: string };
export type Spot = Raw & { art: SpotArt; e: Entry };

// A slide needs a check within this many days; "new" turns into "Big value" after this long.
export const FRESH_DAYS = 14;
export const NEW_DAYS = 14;

const day = 86_400_000;
const age = (iso: string, now: number) => (now - Date.parse(iso + 'T00:00:00Z')) / day;
// An offer that runs "through" a date is live until the end of that day.
const ended = (iso: string, now: number) => now > Date.parse(iso + 'T23:59:59Z');

export function spotlight(now = Date.now()): Spot[] {
  const byId = new Map(ENTRIES.map((e) => [e.id, e]));
  const live = (raw as Raw[])
    .map((r) => ({ ...r, art: r.art ?? 'drawing', e: byId.get(r.id)! }))
    .filter((s) => s.e)
    .map((s) => (s.kind === 'new' && age(s.added, now) > NEW_DAYS ? { ...s, kind: 'value' as const } : s))
    .filter((s) => age(s.e.last_verified, now) <= FRESH_DAYS)
    .filter((s) => !s.e.ends || !ended(s.e.ends.date, now));
  // At most one sponsored slide, never first: it goes second.
  const own = live.filter((s) => s.kind !== 'sponsored');
  const ad = live.find((s) => s.kind === 'sponsored');
  if (ad) own.splice(Math.min(1, own.length), 0, ad);
  return own;
}
