// Conservative suggestions only: a person must verify every pending record.
import { createHash } from 'node:crypto';

const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'fact';

// Accept only plain-text blocks: do not turn hidden, encoded, or markup text into a quote.
export function candidate(html: string, fact: any): string | null {
  if (!html || /checking your browser|verify you are human|captcha|access denied/i.test(html)) return null;
  const clean = html.replace(/<(script|style|nav|header|footer|aside|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<([a-z][\w-]*)\b[^>]*(?:\bhidden\b|aria-hidden\s*=\s*["']?true|display\s*:\s*none|visibility\s*:\s*hidden)[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const label = String(fact.what).toLowerCase().trim();
  if (!label) return null;
  const matches = [...clean.matchAll(/<(?:p|li|td|th|h[1-6])\b[^>]*>([^<>]{10,500})<\/(?:p|li|td|th|h[1-6])\s*>/gi)]
    .map(m => m[1].trim())
    .filter(s => !/[&\r\n]/.test(s) && (s.toLowerCase().includes(label) || label === 'ends' && /\bfree (?:plan|tier|offer)\b/i.test(s)) && (/\d/.test(s) || /\b(?:credit card (?:is )?(?:now )?required|requires? a credit card|free (?:plan|tier|offer) (?:has )?(?:ended|discontinued))\b/i.test(s)));
  return matches.length === 1 ? matches[0] : null;
}

export function makePending({ entry, fact, date, reason, html }: any) {
  const id = `${slug(entry.id)}-${slug(fact.what)}-${digest(JSON.stringify([entry.category, entry.id, fact.what, fact.source, fact.quote])).slice(0, 12)}`;
  const quote = candidate(html || '', fact);
  let type = 'unverifiable';
  let value: string | null = null;
  if (quote) {
    const oldNumbers = String(fact.quote).match(/\d+(?:\.\d+)?/g) || [];
    const newNumbers = quote.match(/\d+(?:\.\d+)?/g) || [];
    if (oldNumbers.length === 1 && newNumbers.length === 1 && !/\b(?:not|no|never|up to|at least|over|under|more than|less than)\b/i.test(quote) &&
        quote.replace(newNumbers[0], '#').toLowerCase().includes(String(fact.quote).replace(oldNumbers[0], '#').toLowerCase())) {
      const before = Number(oldNumbers[0]), after = Number(newNumbers[0]);
      if (after < before) type = 'reduced';
      if (after > before) type = 'increased';
      value = newNumbers[0];
    }
    if (/\bfree (?:plan|tier|offer) (?:has )?(?:ended|discontinued)\b/i.test(quote) && !/\b(?:not|never|may|might|will)\b/i.test(quote)) type = 'ended';
    else if (/\b(?:credit card (?:is )?(?:now )?required|requires? a credit card)\b/i.test(quote) && !/\b(?:no|not|never|may|might)\b/i.test(quote)) type = 'new-card-requirement';
  }
  return { id, entryId: entry.id, category: entry.category, provider: entry.name, fact: fact.what, date,
    type, old: { value: fact.value?.value ?? fact.value?.date ?? null, quote: fact.quote },
    new: quote ? { quote, value } : null, source: fact.source, status: 'pending',
    reviewReason: reason };
}

const escape = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/@/g, '&#64;').replace(/[\[\]()`*_~|\\]/g, c => `&#${c.charCodeAt(0)};`).replace(/[\r\n\u0000-\u001f]/g, ' ').slice(0, 500);
export function pendingMarkdown(items: any[], artifact = '') {
  if (!items.length) return '';
  const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
  // Date is deliberately excluded from the news identity.
  const hash = digest(JSON.stringify(sorted.map(({ id, old, new: next, source, reviewReason }) => [id, old, next, source, reviewReason]))).slice(0, 16);
  const lines = ['### Pending changes — human review required', '', 'Download the review artifact. Open each named JSON under data/changes/pending/, check the provider, exact old and new wording, units, date and eligibility. Reject false alarms; only Amit can approve publication. A missing quote is not proof of an ended plan.', ''];
  let shown = 0;
  for (const p of sorted) {
    const url = /^https?:\/\//i.test(p.source) ? escape(p.source) : '(invalid source)';
    const itemDigest = digest(JSON.stringify([p.id, p.old, p.new, p.source, p.reviewReason])).slice(0, 12);
    const file = `${escape(p.id)}.json`;
    const record = artifact ? `[${file}](${artifact})` : `\`${file}\``;
    const line = `- [ ] ${escape(p.provider)} — ${escape(p.fact)} (${escape(p.type)}) — ${record} — proof: ${url} — digest \`${itemDigest}\``;
    if (lines.join('\n').length + line.length > 40000) break;
    lines.push(line); shown++;
  }
  if (shown < sorted.length) lines.push(`- ${sorted.length - shown} more; see the complete review artifact.`);
  lines.push('', `<!-- pending:${hash} -->`);
  return lines.join('\n');
}
