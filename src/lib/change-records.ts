// Browser-safe validation for the public change history. Human review is still required.
export type ChangeRecord = {
  id: string; entryId: string; category: string; provider: string; fact: string; date: string;
  type: 'ended' | 'reduced' | 'increased' | 'new-card-requirement' | 'moved';
  old: { value: string; quote: string }; new: { value: string; quote: string };
  source: string; status: 'confirmed'; reviewReason: string; confirmedBy: 'Amit'; big?: boolean;
  oldSource?: string; verified_by?: 'manual';
};

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = (x: unknown): x is string => typeof x === 'string' && !!x.trim() && !/[\u0000-\u001f\u007f]/.test(x);
function safeSource(value: unknown): boolean {
  if (!text(value) || /\s/.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      u.hostname.includes('.') && !/^(?:localhost|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname) &&
      !/\.(?:localhost|local|internal)$/.test(u.hostname) && !u.hostname.includes(':');
  } catch { return false; }
}
function supportedNumbers(value: string, quote: string): boolean {
  const numbers = (s: string) => s.replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '').match(/\d+(?:\.\d+)?/g) ?? [];
  const quoted = new Set(numbers(quote));
  return numbers(value).every((n) => quoted.has(n));
}
// Require the entire value, including its units and currency, in its own quote.
// Do not let a short value match inside a larger word, number, or amount.
function quotedFragment(value: string, quote: string): boolean {
  const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');
  const needle = normalize(value);
  const haystack = normalize(quote);
  const token = /[\p{L}\p{N}\p{M}\p{Sc}_]/u;
  let from = 0;
  while (from <= haystack.length - needle.length) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return false;
    const before = Array.from(haystack.slice(0, at)).at(-1) ?? '';
    const after = Array.from(haystack.slice(at + needle.length))[0] ?? '';
    const left = haystack.slice(0, at);
    const right = haystack.slice(at + needle.length);
    // A decimal/grouped amount or a spaced currency symbol is not a standalone number.
    const amountContinuation = (/\d$/.test(needle) && /^[.,]\d/.test(right)) ||
      (/^\d/.test(needle) && /\d[.,]$/.test(left)) ||
      (/^\d/.test(needle) && /\p{Sc}\s*$/u.test(left)) ||
      (/\d$/.test(needle) && /^\s*\p{Sc}/u.test(right));
    if (!amountContinuation && (!before || !token.test(before)) && (!after || !token.test(after))) return true;
    from = at + 1;
  }
  return false;
}
function proof(x: unknown): boolean {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const p = x as Record<string, unknown>;
  return text(p.value) && text(p.quote) && quotedFragment(p.value, p.quote);
}
export function confirmedRecords(rows: unknown[]): ChangeRecord[] {
  if (!Array.isArray(rows)) throw new Error('change records must be an array');
  const seen = new Set<string>();
  return rows.map((row, i) => {
    const fail = (why: string): never => { throw new Error(`change record ${i}: ${why}`); };
    if (!row || typeof row !== 'object' || Array.isArray(row)) return fail('must be an object');
    const r = row as Record<string, unknown>;
    for (const key of ['id', 'entryId', 'category']) if (typeof r[key] !== 'string' || !slug.test(r[key] as string)) fail(`unsafe ${key}`);
    if (seen.has(r.id as string)) fail('duplicate id');
    seen.add(r.id as string);
    for (const key of ['provider', 'fact', 'reviewReason']) if (!text(r[key])) fail(`missing or unsafe ${key}`);
    if (!text(r.date) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
      !Number.isFinite(Date.parse(r.date)) || new Date(r.date).toISOString().slice(0, 10) !== r.date || r.date > new Date().toISOString().slice(0, 10)) fail('invalid or future date');
    if (!['ended', 'reduced', 'increased', 'new-card-requirement', 'moved'].includes(r.type as string)) fail('invalid type');
    if (r.status !== 'confirmed' || r.confirmedBy !== 'Amit') fail('requires Amit confirmation');
    if (r.big !== undefined && typeof r.big !== 'boolean') fail('invalid big');
    if (!safeSource(r.source)) fail('unsafe source');
    if (r.oldSource !== undefined && !safeSource(r.oldSource)) fail('unsafe previous source');
    if (r.type === 'moved' && (!r.oldSource || r.oldSource === r.source)) fail('moved records require the original URL');
    if (r.verified_by !== undefined && r.verified_by !== 'manual') fail('unknown review method');
    if (!proof(r.old) || !proof(r.new)) fail('old and new values must be exact quoted fragments');
    const old = r.old as { quote: string }; const next = r.new as { quote: string };
    if (!supportedNumbers(r.fact as string, `${old.quote} ${next.quote}`)) fail('fact numbers need quoted support');
    return r as ChangeRecord;
  });
}
