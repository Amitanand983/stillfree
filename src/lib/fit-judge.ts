// Pure comparison logic shared by Fit's browser UI and fixture tests.
type Need = { key: string; unit: string[]; per: string };
type Limit = ({ amount: number; unlimited?: never } | { unlimited: true; amount?: never }) & { unit: string; per: string; w?: string; v?: string; q?: string; qc?: string; s?: string };
type Entry = { l: Limit[]; use?: string };
const DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };
const RATE = new Set(['second', 'minute', 'hour']);

function convert(l: Limit, need: Need): number | null {
  const amount = l.unlimited ? Infinity : l.amount;
  if (need.per === 'cap') return l.per === 'cap' ? amount : null;
  if (l.per === 'cap') return l.unlimited || need.key === 'users' ? amount : null;
  if (!(l.per in DAYS) || !(need.per in DAYS)) return null;
  return amount * DAYS[need.per] / DAYS[l.per];
}

export function judgeEntry<T extends Entry>(e: T, needs: Need[], vals: Record<string, number>, commercial: boolean) {
  if (!needs.some((n) => e.l.some((l) => n.unit.includes(l.unit)))) return null;
  const js = needs.map((need) => {
    const ls = e.l.filter((l) => need.unit.includes(l.unit));
    const comparable = ls.map((l) => ({ l, v: convert(l, need) })).filter((x): x is { l: Limit; v: number } => x.v !== null);
    const rates = ls.filter((l) => RATE.has(l.per));
    const once = ls.filter((l) => l.per === 'once');
    if (!comparable.length) return { need, state: once.length ? 'once' : 'unknown', rates, once, ratio: undefined, limit: undefined };
    const best = comparable.sort((a, b) => a.v - b.v)[0];
    const constrained = best.l.unlimited && ls.some((l) => !l.unlimited && convert(l, need) === null);
    return { need, state: best.v < vals[need.key] ? 'over' : constrained ? 'partial' : 'fits', ratio: best.v / vals[need.key], limit: best, rates, once };
  });
  const judged = js.filter((j) => j.state === 'fits' || j.state === 'over');
  const state = commercial && e.use === 'personal' ? 'personal' : judged.some((j) => j.state === 'over') ? 'over' : judged.length === js.length ? 'fits' : judged.length || js.some((j) => j.state === 'partial') ? 'partial' : js.some((j) => j.state === 'once') ? 'once' : 'unknown';
  const first = judged.slice().sort((a, b) => (a.ratio ?? 0) - (b.ratio ?? 0))[0];
  return { e, js, state, first };
}
