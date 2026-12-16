// Deliberately conservative: a reviewer can leave n unset when prose is ambiguous.
const aliases: Record<string, string> = {
  gb_storage: '(?:storage|stored data)', gb_transfer: '(?:bandwidth|transfer|egress)', gb_ingest: '(?:ingest|ingestion)',
  build_minutes: 'build minutes?', compute_hours: 'compute hours?', gpu_hours: 'gpu hours?', instance_hours: 'instance hours?',
  audio_hours: 'audio hours?', vcpu_minutes: 'vcpu minutes?', credits_usd: '(?:usd credits?|dollar credits?)', rows_read: 'rows read',
};
export function unlimitedProblem(fact: { n?: { unlimited?: boolean; unit: string; per: string; scope?: string }; quote: string; quote_context?: string; kind?: string }): string | null {
  if (!fact.n?.unlimited) return null;
  if (fact.kind && fact.kind !== 'limit') return 'unlimited must be a free limit';
  const q = fact.quote;
  const evidence = [q, fact.quote_context ?? ''];
  const unit = fact.n.unit === 'requests' ? '(?:API )?requests?' : fact.n.unit === 'users' && fact.n.scope === 'basic-users' ? '(?:basic )?users?' : aliases[fact.n.unit] ?? fact.n.unit.replace(/s$/, '') + 's?';
  if (evidence.some(text => /\b(?:not|never|no|isn['’]t|aren['’]t)\s+(?:\w+\s+){0,2}unlimited\b/i.test(text) || /\bunlimited\b[^.!?;]{0,90}\b(?:not|never|isn['’]t|aren['’]t|excluded|unavailable|requires?)\b/i.test(text) || /\b(?:paid|pro|business|enterprise)\s+(?:plan|tier)\b/i.test(text) || /\bunlimited\s+\w+(?:\s+\w+){0,4}\s+(?:only\s+)?(?:on|for|with)\s+(?:the\s+)?(?:paid|pro|business|enterprise)\b/i.test(text))) return 'unlimited claim is negated or applies to a paid plan';
  const direct = new RegExp(`\\bunlimited\\s+${unit}\\b|\\b${unit}\\s+(?:is|are)\\s+unlimited\\b`, 'i').test(q);
  // Also accept an explicit unit in a simple coordinated list, not a later clause.
  const list = q.match(/\bunlimited\s+([a-z]+(?:, [a-z]+)*,? and [a-z]+)\./i)?.[1];
  const listed = list?.split(/,? and |, /).some(item => new RegExp(`^${unit}$`, 'i').test(item));
  if (!direct && !listed) return 'quote must assert unlimited for the same unit';
  const periods = new Set(evidence.flatMap(text => [...text.matchAll(/(?:\b(?:per|each|a|every)\s+|\/\s*)(second|minute|hour|day|week|month|year)s?\b|\b(daily|weekly|monthly|yearly|annually|one[- ]time|once)\b/gi)].map(m => m[1]?.toLowerCase() ?? ({ daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annually: 'year' } as Record<string, string>)[m[2].toLowerCase()] ?? 'once')));
  if (fact.n.per === 'cap' ? periods.size !== 0 : periods.size !== 1 || !periods.has(fact.n.per)) return 'unlimited period must match the quote or quote context; use cap for no stated period';
  return null;
}
