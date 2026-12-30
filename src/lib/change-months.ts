// Monthly roundups: group checked change records (and ended offers) by the month they were recorded.
import type { PublicChange } from './change-feed';

export type EndedLike = { id: string; name: string; ended?: string; noticed: string };
export type MonthRoundup<G extends EndedLike = EndedLike> = {
  month: string; // YYYY-MM
  changes: PublicChange[];
  // Ended offers noticed this month that have no change record of their own.
  alsoEnded: G[];
};

export const monthOf = (day: string) => day.slice(0, 7);

export function monthRoundups<G extends EndedLike>(changes: PublicChange[], graveyard: G[]): MonthRoundup<G>[] {
  const covered = new Set(changes.map((c) => c.entryId));
  // An offer that ended in an earlier month (say 2022) is history, not news of the month we noticed it.
  const fresh = graveyard.filter((g) => !covered.has(g.id) && (!g.ended || monthOf(g.ended) === monthOf(g.noticed)));
  const months = new Set<string>([...changes.map((c) => monthOf(c.date)), ...fresh.map((g) => monthOf(g.noticed))]);
  return [...months].sort().reverse().map((month) => ({
    month,
    changes: changes.filter((c) => monthOf(c.date) === month),
    alsoEnded: fresh.filter((g) => monthOf(g.noticed) === month),
  }));
}

export function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
