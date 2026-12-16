import type { ChangeRecord } from './change-records';
export type PublicChange = Omit<ChangeRecord, 'status' | 'confirmedBy' | 'reviewReason'>;

export type LegacyChange = { date: string; provider: string; change: string; quote: string; source: string };
// Only these historical records have a known graveyard identity. Their old limits were not recorded.
const legacyIds: Record<string, string> = {
  'GitHub Models': 'github-models',
  'Mistral AI': 'mistral-api-free',
  'Hugging Face Inference Providers': 'huggingface-inference-credits',
};
export function legacyRecords(rows: LegacyChange[]): PublicChange[] {
  return rows.filter((row) => legacyIds[row.provider]).map((row) => ({
    id: `history-${legacyIds[row.provider]}`, entryId: legacyIds[row.provider], category: 'llm-apis',
    provider: row.provider, fact: 'Free offering', date: row.date, type: 'ended',
    old: { value: '', quote: '' }, new: { value: row.quote, quote: row.quote },
    source: row.source,
  }));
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
