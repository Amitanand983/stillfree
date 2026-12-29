// "New from the community": a small homepage row of entries a provider suggested for itself
// (data/community.json). Each one is a normal, checked entry. It only gets a short stay on the
// homepage: LIVE_DAYS after its `added` date it drops out by itself, at build time and again in
// the browser (src/components/Community.astro), so nothing needs editing to take it down.
import raw from '../../data/community.json';
import { ENTRIES, type Entry } from './data';
import { LIVE_DAYS, lastDay, expired, started } from './community-dates';
export { LIVE_DAYS, lastDay, expired };

// Same bar as the billboard: an entry that hasn't been re-checked lately doesn't get the spot.
export const FRESH_DAYS = 14;
export const MAX_SHOWN = 4;

type Raw = { id: string; added: string; by: 'provider'; art?: string; art_pos?: string };
export type Pick = Raw & { e: Entry; until: string };

const day = 86_400_000;
const age = (iso: string, now: number) => (now - Date.parse(iso + 'T00:00:00Z')) / day;

export function community(now = Date.now()): Pick[] {
  const byId = new Map(ENTRIES.map((e) => [e.id, e]));
  return (raw as Raw[])
    .filter((r) => !expired(r.added, now) && started(r.added, now))
    .map((r) => ({ ...r, e: byId.get(r.id)!, until: lastDay(r.added) }))
    .filter((p) => p.e && age(p.e.last_verified, now) <= FRESH_DAYS)
    // Newest suggestion first; keep a stable order within a day.
    .sort((a, b) => b.added.localeCompare(a.added))
    .slice(0, MAX_SHOWN);
}
