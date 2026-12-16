// Shortlists built from the checked facts, so they update with the data.
import { ENTRIES, type Entry } from './data';
export type Shortlist = { id: string; title: string; note: string; items: Entry[] };
export const SHORTLISTS: Shortlist[] = [
  { id: 'no-card', title: 'No card needed', note: 'The provider says so on its page.', items: ENTRIES.filter((e) => e.signup.card_required.value === false) },
  { id: 'ongoing', title: 'Ongoing free tiers', note: 'Free every month, not a one-off.', items: ENTRIES.filter((e) => e.free_type === 'free-tier') },
  { id: 'self-host', title: 'Run it yourself', note: 'Open weights or open source.', items: ENTRIES.filter((e) => e.free_type === 'open-weights' || e.free_type === 'open-source') },
  { id: 'credits', title: 'Credits to start', note: 'A one-off or monthly credit.', items: ENTRIES.filter((e) => e.free_type === 'free-credits') },
  { id: 'students', title: 'Student offers', note: 'Free while you study.', items: ENTRIES.filter((e) => e.category === 'students') },
].filter((l) => l.items.length);
