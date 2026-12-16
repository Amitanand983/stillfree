// One plain sentence that answers "Is X still free?", built only from checked fields of an entry.
// Used as the visible answer block at the top of an entry page and in its structured data.
import type { Entry } from './data';

// Standalone on purpose (no runtime import of data.ts) so node:test can load it. These three
// mirror headline, limitShort and formatDate in data.ts: keep them in step.
const headline = (e: Entry) => e.limits.find((l) => !l.kind || l.kind === 'limit') ?? e.limits[0];
const limitShort = (l: { what: string; value: string }) =>
  /[a-z]/i.test(l.value) ? l.value : `${l.value} ${l.what.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase()}`;
const formatDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const TYPE_LABEL: Record<Entry['free_type'], string> = {
  'free-tier': 'Free tier', 'free-credits': 'Free credits', trial: 'Trial', 'free-models': 'Free models',
  'open-weights': 'Open weights', 'open-source': 'Open source', application: 'By application',
};

const WHAT: Record<Entry['free_type'], string> = {
  'free-tier': 'a free tier',
  'free-credits': 'free credits',
  trial: 'a free trial',
  'free-models': 'free models',
  'open-weights': 'open weights you can run yourself',
  'open-source': 'an open-source version you can run yourself',
  application: 'a free programme you apply for',
};

export function cardClause(e: Entry): string {
  const v = e.signup.card_required.value;
  return v === false ? 'No card is needed to sign up.' : v === true ? 'A payment method is needed to sign up.' : 'Whether a card is needed is not stated.';
}

export function answerText(e: Entry): string {
  const l = headline(e);
  const lead = e.free_type === 'trial' ? 'Free to try.' : 'Yes.';
  const offer = `${e.name} offers ${WHAT[e.free_type]}${l ? `: ${limitShort(l)}` : ''}.`;
  return `${lead} ${offer} ${cardClause(e)} Checked against the provider's own page on ${formatDate(e.last_verified)}.`;
}

// Title: the question people type, then the plain fact. Keeps the old promise (limits and sign-up).
export function answerTitle(e: Entry): string {
  return `Is ${e.name} free? ${TYPE_LABEL[e.free_type]} limits and sign-up | stillfree.dev`;
}

// SoftwareApplication with a price-0 Offer, only for entries that are free to use now.
export function offerJsonLd(e: Entry) {
  const free = e.free_type !== 'trial' && e.free_type !== 'application';
  return {
    '@type': 'SoftwareApplication',
    name: e.name,
    url: e.url,
    applicationCategory: 'DeveloperApplication',
    description: e.summary,
    ...(free ? { offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: answerText(e) } } : {}),
  };
}
