import type { ChangeRecord } from './change-records';
export type PublicChange = Omit<ChangeRecord, 'status' | 'confirmedBy' | 'reviewReason'>;

export type LegacyChange = { date: string; provider: string; change: string; quote: string; source: string };
// Only these historical records have a known graveyard identity. Their old limits were not recorded.
const legacyIds: Record<string, string> = {
  'GitHub Models': 'github-models',
  'Mistral AI': 'mistral-api-free',
  'Hugging Face Inference Providers': 'huggingface-inference-credits',
};
const isDay = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(s);
};
const isText = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '';
// The change page calls host(source), which throws on anything that is not an absolute URL.
const isWebUrl = (s: unknown): s is string => {
  if (!isText(s)) return false;
  try { return ['https:', 'http:'].includes(new URL(s).protocol); } catch { return false; }
};
// Own keys only: a provider called "constructor" or "toString" must not match an object's inherited property.
// A null or non-object row (malformed history JSON) has no provider, so it maps to nothing instead of throwing.
// A recognized provider still needs a real date, quote and source: sorting, feeds and share text rely on them.
const legacyEntryId = (row: unknown): string | undefined => {
  const r = row as Record<string, unknown> | null | undefined;
  if (!r || typeof r !== 'object') return undefined;
  const provider = r.provider;
  if (typeof provider !== 'string' || !Object.hasOwn(legacyIds, provider)) return undefined;
  return isDay(r.date) && isText(r.quote) && isWebUrl(r.source) ? legacyIds[provider] : undefined;
};
export function legacyRecords(rows: LegacyChange[]): PublicChange[] {
  // The history document is outside data: if it is not an array at all (null, an object, a string), it has no records.
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const entryId = legacyEntryId(row);
    return entryId ? [{
      id: `history-${entryId}`, entryId, category: 'llm-apis',
      provider: row.provider, fact: 'Free offering', date: row.date, type: 'ended',
      old: { value: '', quote: '' }, new: { value: row.quote, quote: row.quote },
      source: row.source,
    } as PublicChange] : [];
  });
}
export function mergeChanges(legacy: PublicChange[], confirmed: PublicChange[]): PublicChange[] {
  const seen = new Set(confirmed.map((c) => `${c.category}/${c.entryId}/${c.date}`));
  const ids = new Set(confirmed.map((c) => c.id));
  return [...confirmed, ...legacy.filter((c) => !ids.has(c.id) && !seen.has(`${c.category}/${c.entryId}/${c.date}`))]
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
export type ChangeFilters = { category?: string; type?: string; last30?: boolean };
export function filterChanges<T extends { category: string; type: string; date: string }>(rows: T[], filters: ChangeFilters, today: string): T[] {
  const now = Date.parse(`${today}T00:00:00Z`);
  return rows.filter((c) => {
    const age = (now - Date.parse(`${c.date}T00:00:00Z`)) / 86400000;
    return (!filters.category || filters.category === c.category) && (!filters.type || filters.type === c.type)
      && (!filters.last30 || (age >= 0 && age < 30));
  });
}
export function changeDescription(c: PublicChange): string {
  return `${c.provider}: ${c.fact}. ${c.old.value ? `Before: ${c.old.value}. ` : 'Previous value not recorded. '}Now: ${c.new.value}`;
}
// Leave room for the URL and X's attribution. Keep both sides visible when known.
export function changeShareText(c: PublicChange): string {
  const shorten = (s: string, max: number) => s.length <= max ? s : s.slice(0, max - 1).trimEnd() + '…';
  const title = shorten(`${c.provider}: ${c.fact}`, 75);
  const values = c.old.value
    ? `${shorten(c.old.value, 65)} → ${shorten(c.new.value, 65)}`
    : shorten(c.new.value, 133);
  return `${title}. ${values} (${c.date}).`;
}
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
export function rssFeed(rows: PublicChange[]): string {
  const items = rows.map((c) => {
    const url = `https://stillfree.dev/changes/${encodeURIComponent(c.id)}/`;
    const previous = c.old.quote ? `Previous proof: “${c.old.quote}” (${c.oldSource ?? c.source}). ` : '';
    const proof = `${changeDescription(c)} ${previous}${c.new.quote !== c.new.value ? `New proof: “${c.new.quote}” ` : ''}(${c.source})`;
    return `<item><title>${esc(`${c.provider}: ${c.fact}`)}</title><link>${esc(url)}</link><guid>${esc(url)}</guid><pubDate>${new Date(c.date + 'T00:00:00Z').toUTCString()}</pubDate><description>${esc(proof)}</description></item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>stillfree.dev: what changed</title><link>https://stillfree.dev/changes/</link><description>Confirmed changes with provider evidence.</description><language>en</language>\n${items}\n</channel></rss>\n`;
}
