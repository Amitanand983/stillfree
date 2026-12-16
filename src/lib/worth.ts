// What a free plan is worth at the provider's own paid price.
// Only from checked facts: the free amount is a quoted limit with a machine-readable `n`, and the price is a
// quoted paid fact with a machine-readable `price`. Nothing here is estimated or taken from another provider.
// Pure functions: used by the site and by scripts/validate.ts.

export type Price = { amount: number; amount_max?: number; currency: 'USD' | 'EUR'; per: number; unit: string; note?: string };
/** Same as worth rows' price units; GB has no plural. */
type L = { what: string; value: string; n?: ({ amount: number; unlimited?: never } | { unlimited: true; amount?: never }) & { unit: string; per: string; scope?: string }; kind?: string; price?: Price };
type E = { name: string; limits: L[]; worth?: { free: string; price: string }[]; next_plan?: string };

// Free-limit units and the price units they can be priced in, with the factor from one to the other.
const CONVERT: Record<string, Record<string, number>> = {
  tokens: { tokens: 1 },
  neurons: { neurons: 1 },
  characters: { characters: 1 },
  audio_hours: { minutes: 60, hours: 1 },
  compute_hours: { cu_hours: 1 },
  gb_transfer: { gb: 1 },
  gb_ingest: { gb: 1 },
  emails: { emails: 1 },
  operations: { operations: 1 },
};
// Recurring free amounts only, counted over a 30-day month. One-off credits already say what they're worth.
const MONTH: Record<string, number> = { day: 30, month: 1 };

export type WorthRow = {
  free: L; price: L;
  monthly: number;          // free amount over a month, in the price's unit
  low: number; high: number; // value of that amount at the paid price
  currency: Price['currency'];
};
export type Worth = { rows: WorthRow[]; low: number; high: number; currency: Price['currency'] };

/** Why a worth pair can't be computed, or null when it can. validate.ts reports these. */
export function worthProblem(e: E, pair: { free: string; price: string }): string | null {
  const free = e.limits.find((l) => l.what === pair.free);
  const price = e.limits.find((l) => l.what === pair.price);
  if (!free) return `worth.free "${pair.free}" is not a limit on this entry`;
  if (!price) return `worth.price "${pair.price}" is not a limit on this entry`;
  if (!free.n) return `worth.free "${pair.free}" has no machine-readable n`;
  if (free.n.unlimited) return `worth.free "${pair.free}" is unlimited and cannot be priced`;
  if (!(free.n.per in MONTH)) return `worth.free "${pair.free}" must be per day or per month (is per ${free.n.per})`;
  if (price.kind !== 'paid' && price.kind !== 'overage') return `worth.price "${pair.price}" must be a paid or overage fact`;
  if (!price.price) return `worth.price "${pair.price}" has no price`;
  if (!CONVERT[free.n.unit]?.[price.price.unit]) return `can't price ${free.n.unit} in ${price.price.unit}`;
  return null;
}

export function worth(e: E): Worth | null {
  if (!e.worth?.length) return null;
  const rows: WorthRow[] = [];
  for (const pair of e.worth) {
    if (worthProblem(e, pair)) continue;
    const free = e.limits.find((l) => l.what === pair.free)!;
    const price = e.limits.find((l) => l.what === pair.price)!;
    const p = price.price!;
    if (!free.n || free.n.unlimited) continue;
    const monthly = free.n.amount * MONTH[free.n.per] * CONVERT[free.n.unit][p.unit];
    rows.push({ free, price, monthly, low: (monthly / p.per) * p.amount, high: (monthly / p.per) * (p.amount_max ?? p.amount), currency: p.currency });
  }
  if (!rows.length || new Set(rows.map((r) => r.currency)).size > 1) return null;
  return { rows, low: rows.reduce((s, r) => s + r.low, 0), high: rows.reduce((s, r) => s + r.high, 0), currency: rows[0].currency };
}

/** The cheapest flat paid plan, for plans that aren't priced per use. */
export function nextPlan(e: E): { fact: L; price: Price } | null {
  const fact = e.next_plan ? e.limits.find((l) => l.what === e.next_plan) : undefined;
  return fact?.price && fact.price.unit === 'month' ? { fact, price: fact.price } : null;
}

const SYM = { USD: '$', EUR: '€' } as const;
/** Totals: $3.30, $16.96, $16, $1,200. Cents under $100 so the rows add up to the total. */
export function money(v: number, c: Price['currency'] = 'USD') {
  const r = Math.round(v * 100) / 100;
  const s = r >= 100 ? Math.round(r).toLocaleString('en-US') : Number.isInteger(r) ? String(r) : r.toFixed(2);
  return `${SYM[c]}${s}`;
}
/** Unit prices exactly as quoted: $0.016, $0.33, $4, $6. */
export function unitMoney(v: number, c: Price['currency'] = 'USD') {
  return `${SYM[c]}${Number.isInteger(v) ? v : v < 1 ? String(v) : v.toFixed(2)}`;
}
/** "$3.30" or "$1.98–$4.26" */
export function moneyRange(low: number, high: number, c: Price['currency'] = 'USD') {
  return Math.abs(high - low) < 0.005 ? money(low, c) : `${money(low, c)}–${money(high, c)}`;
}
/** 6000000 → "6M", 300000 → "300K", 60 → "60" */
export function compact(n: number) {
  if (n >= 1e6) return `${+(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `${+(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString('en-US');
}
const UNIT_WORD: Record<string, string> = { tokens: 'tokens', neurons: 'Neurons', characters: 'characters', minutes: 'minutes', hours: 'hours', month: 'month', cu_hours: 'CU-hours', gb: 'GB', emails: 'emails', operations: 'operations' };
export const unitWord = (u: string) => UNIT_WORD[u] ?? u;
/** "per 1M tokens", "per 1,000 Neurons", "a minute" */
export function perText(p: Price) {
  if (p.per === 1) { const w = unitWord(p.unit).replace(/s$/, ''); return `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`; }
  return `per ${compact(p.per)} ${unitWord(p.unit)}`;
}
