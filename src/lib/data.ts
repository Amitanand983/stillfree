// Loads directory data from /data at build time.
import type { Price } from './worth';
import { entryStatus, type Status } from './status';
export type Fact = { value: boolean | null; quote?: string; source?: string };
export type LimitN = ({ amount: number; unlimited?: never } | { unlimited: true; amount?: never }) & { unit: string; per: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year' | 'once' | 'cap'; scope?: string };
export type LimitKind = 'limit' | 'overage' | 'paid' | 'watch' | 'eligibility';
export type Outcome = 'blocked' | 'paused' | 'slowed' | 'charged' | 'upgrade';
export type Limit = { what: string; value: string; quote: string; source: string; quote_context?: string; n?: LimitN; kind?: LimitKind; highlight?: 1 | 2 | 3; outcome?: Outcome; price?: Price; card_unclear?: string };
export type Entry = {
  id: string;
  name: string;
  category: string;
  url: string;
  summary: string;
  free_type: 'free-tier' | 'free-credits' | 'trial' | 'free-models' | 'open-weights' | 'open-source' | 'application';
  models?: string[];
  limits: Limit[];
  signup: { card_required: Fact; phone_required: Fact; notes?: string };
  regions: { restricted: Fact; notes?: string };
  try_it?: { url: string; params?: { key: string; label: string; default: string; raw?: boolean }[] };
  quickstart?: { signup_url?: string; docs_url: string; key_env?: string; key_optional?: boolean };
  snippet?: { language: string; label?: string; code: string; base_url_quote?: string; base_url_source?: string };
  ends?: { date: string; quote: string; source: string };
  use?: 'personal';
  conflict?: string; // our note that the provider's own pages disagree
  added_by?: string; // GitHub username of the person who added the entry
  worth?: { free: string; price: string }[];
  next_plan?: string;
  sources: { url: string; title: string }[];
  status: Status; // worked out from the facts, see status.ts
  verified_by: string;
  last_verified: string;
};
export type Change = { date: string; provider: string; change: string; quote: string; source: string };

export const CATEGORIES = [
  { id: 'llm-apis', name: 'LLM APIs', title: 'Free LLM APIs', blurb: 'Hosted models you can call for free' },
  { id: 'ai-coding', name: 'AI coding tools', title: 'Free AI coding tools', blurb: 'Free plans for AI code editors, assistants and agents' },
  { id: 'gpus', name: 'GPUs and compute', title: 'Free GPUs and compute', blurb: 'Notebooks, credits and quotas' },
  { id: 'voice', name: 'Voice', title: 'Free voice APIs and models', blurb: 'Speech-to-text, text-to-speech, open weights' },
  { id: 'search-scrape', name: 'Search and scraping', title: 'Free search and scraping APIs', blurb: 'Search, fetch and crawl APIs' },
  { id: 'hosting', name: 'Hosting', title: 'Free hosting', blurb: 'Static sites, servers and edge functions' },
  { id: 'databases', name: 'Databases', title: 'Free databases', blurb: 'Postgres, key-value and storage' },
  { id: 'auth', name: 'Auth and identity', title: 'Free auth and identity providers', blurb: 'Sign-in, user management and SSO' },
  { id: 'oss-alternatives', name: 'Open-source alternatives', title: 'Open-source alternatives', blurb: 'Free swaps for paid tools' },
  { id: 'templates', name: 'Templates', title: 'Free templates', blurb: 'Starter sites and examples' },
  { id: 'vector-databases', name: 'Vector databases', title: 'Free vector databases', blurb: 'Hosted free tiers and self-hosted engines' },
  { id: 'email-apis', name: 'Email APIs', title: 'Free email APIs', blurb: 'Transactional and product email' },
  { id: 'ai-image-video', name: 'AI image and video', title: 'Free AI image and video models', blurb: 'Free allowances and open-weight models' },
  { id: 'ci-cd', name: 'CI/CD', title: 'Free CI/CD build minutes', blurb: 'Hosted build minutes and runners' },
  { id: 'monitoring', name: 'Monitoring and logs', title: 'Free monitoring, logging and error tracking', blurb: 'Uptime, logs, metrics and errors' },
  { id: 'cron-jobs', name: 'Cron and background jobs', title: 'Free cron jobs and background workers', blurb: 'Scheduled jobs, queues and background workflows' },
  { id: 'networking', name: 'Tunnels and networking', title: 'Free tunnels and private networking', blurb: 'Expose localhost, reach your own machines' },
  { id: 'forms-cms', name: 'Forms and CMS', title: 'Free form backends and headless CMS', blurb: 'Collect submissions and manage content' },
  { id: 'public-apis', name: 'Public APIs', title: 'Free public APIs', blurb: 'Open data APIs you can call today' },
  { id: 'students', name: 'Student offers', title: 'Free student offers for developers', blurb: 'Free plans and credits for students, and how to qualify' },
  { id: 'open-source-maintainers', name: 'Open-source maintainers', title: 'Free programs for open-source maintainers', blurb: 'Free tools, credits and funding if you maintain an open-source project' },
  { id: 'startup-credits', name: 'Startup credits', title: 'Free startup credits', blurb: 'Credits you apply for' },
] as const;

const files = import.meta.glob<Entry>('../../data/*/*.json', { eager: true, import: 'default' });
// Ongoing free tiers first, then free models, credits and trials.
const ORDER: Entry['free_type'][] = ['free-tier', 'free-models', 'open-weights', 'open-source', 'free-credits', 'trial', 'application'];
export const ENTRIES: Entry[] = Object.values(files).map((e) => ({ ...e, status: entryStatus(e) })).sort(
  (a, b) => ORDER.indexOf(a.free_type) - ORDER.indexOf(b.free_type) || a.name.localeCompare(b.name),
);
import popularity from '../../data/popularity.json';
import changes from '../../data/changes.json';
export const CHANGES = changes as Change[];
import { confirmedRecords } from './change-records';
import { legacyRecords, mergeChanges, changeShareText, type PublicChange } from './change-feed';
const confirmedFiles = import.meta.glob<unknown>('../../data/changes/confirmed/*.json', { eager: true, import: 'default' });
export const CONFIRMED_CHANGES = confirmedRecords(Object.values(confirmedFiles));
export const CHANGE_RECORDS = mergeChanges(legacyRecords(CHANGES), CONFIRMED_CHANGES);
import graveyard from '../../data/graveyard.json';
export type Ended = { id: string; category: string; offer?: 'promotion'; name: string; provider_url: string; what_ended: string; ended?: string; noticed: string; quote: string; source: string;
  date_quote?: string; date_source?: string; still_offers?: string; alternatives?: string[]; checked: string; was_entry?: boolean };
// Newest first, by the stated end date or, failing that, the date we noticed.
export const GRAVEYARD = (graveyard as Ended[]).slice().sort((a, b) => (b.ended ?? b.noticed).localeCompare(a.ended ?? a.noticed));

// Inside a category the well-known ones lead, in the order set by data/popularity.json.
// Ids not listed there keep the order of ENTRIES and come after the listed ones.
const RANK: Record<string, string[]> = popularity;
const rank = (e: Entry) => { const i = RANK[e.category]?.indexOf(e.id) ?? -1; return i < 0 ? Infinity : i; };
export const byCategory = (id: string) => ENTRIES.filter((e) => e.category === id).sort((a, b) => rank(a) === rank(b) ? 0 : rank(a) - rank(b));
export const categoryName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name ?? id;
export const categoryTitle = (id: string) => CATEGORIES.find((c) => c.id === id)?.title ?? id;
export const LIVE = CATEGORIES.filter((c) => byCategory(c.id).length);
export const LATEST = ENTRIES.map((e) => e.last_verified).sort().at(-1)!;

// A mix across categories (round-robin), so the globe is not all LLM APIs.
export function mixed(n: number) {
  const lists = LIVE.map((c) => byCategory(c.id));
  const out: Entry[] = [];
  for (let i = 0; out.length < n && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
  return out;
}

export const FREE_TYPE: Record<Entry['free_type'], string> = {
  'free-tier': 'Free tier',
  'free-credits': 'Free credits',
  trial: 'Trial',
  'free-models': 'Free models',
  'open-weights': 'Open weights',
  'open-source': 'Open source',
  application: 'By application',
};

export function cardLabel(e: Entry) {
  const v = e.signup.card_required.value;
  return v === true ? 'Payment method needed' : v === false ? 'No card needed' : 'Card: not stated';
}

// A limit's value that reads on its own: bare numbers get the unit from what they count,
// e.g. "30" + "Requests per minute (gpt-oss, Free plan)" -> "30 requests per minute".
// The fact to lead with on cards: the first free limit (not a paid plan or a catch).
export const headline = (e: Entry) => e.limits.find((l) => !l.kind || l.kind === 'limit') ?? e.limits[0];

export function limitShort(l: { what: string; value: string }) {
  if (/[a-z]/i.test(l.value)) return l.value;
  return `${l.value} ${l.what.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase()}`;
}
// Prefilled text for "Post on X" on an entry page. Uses the same quoted headline limit as the page.
export function shareText(e: Entry): string;
export function shareText(e: PublicChange): string;
export function shareText(e: Entry | PublicChange) {
  if ('entryId' in e) return changeShareText(e);
  const l = headline(e);
  const kind = FREE_TYPE[e.free_type].toLowerCase();
  return l ? `Is ${e.name} still free? ${limitShort(l)} (${kind}), checked ${formatDate(e.last_verified)}.` : `Is ${e.name} still free? ${FREE_TYPE[e.free_type]}, checked ${formatDate(e.last_verified)}.`;
}
// Open source and open weights are downloads: card, phone and region questions don't apply.
export const isDownload = (e: Entry) => e.free_type === 'open-source' || e.free_type === 'open-weights';

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
}

// Short text marks for the globe (no third-party logos).
const MARKS: Record<string, string> = {
  'google-gemini': 'Ge', groq: 'Gq', openrouter: 'OR', 'cloudflare-workers-ai': 'CF', cohere: 'Co',
  cerebras: 'Cb', sambanova: 'SN', 'alibaba-model-studio': 'Al', 'nvidia-build': 'NV',
};
export const monogram = (id: string, name: string) => MARKS[id] ?? name.slice(0, 2);

// Logos: simple-icons (CC0) or each provider's own site icon, stored in public/logos (see scripts/build-logos.mjs).
import LOGOS from './logos.json';
export const logo = (id: string): string | undefined => (LOGOS as Record<string, string>)[id];
// Entries with a logo, one per brand (several Cloudflare/Google/AWS entries share a mark).
export function logoFaces(n: number) {
  const seen = new Set<string>();
  return mixed(ENTRIES.length).filter((e) => {
    const brand = e.name.split(/[\s/]/)[0].toLowerCase();
    if (!logo(e.id) || seen.has(brand)) return false;
    seen.add(brand); return true;
  }).slice(0, n);
}

// The repo stays private while the owner decides on open source (2026-12-09). While false, every
// GitHub link on the site is replaced by "coming soon", and reports go to X instead.
export const OPEN_SOURCE = true;
export const X_URL = 'https://x.com/stillfreedev';
// Contact for suggestions, reports and questions: Amit's own X account.
export const CONTACT_URL = 'https://x.com/meowsbyamit';
export { REPO, ISSUE } from './github';

export const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');
