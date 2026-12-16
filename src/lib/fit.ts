// "Will it fit?": what a project needs, and which limit units answer each need.
// Needs are scoped to categories so "requests" for an LLM never matches a hosting limit.
import { ENTRIES, type Entry } from './data';
import { restrictionFact } from './restriction';

export type Need = { key: string; label: string; unit: string[]; cats: string[]; per: 'day' | 'month' | 'week' | 'cap'; suffix: string; group: string };
export const NEEDS: Need[] = [
  { key: 'llmreq', group: 'AI model', label: 'Model requests', unit: ['requests'], cats: ['llm-apis'], per: 'day', suffix: 'a day' },
  { key: 'llmtok', group: 'AI model', label: 'Model tokens', unit: ['tokens'], cats: ['llm-apis'], per: 'day', suffix: 'a day' },
  { key: 'bw', group: 'Hosting', label: 'Bandwidth', unit: ['gb_transfer'], cats: ['hosting'], per: 'month', suffix: 'GB a month' },
  { key: 'fn', group: 'Hosting', label: 'Server or function requests', unit: ['requests'], cats: ['hosting'], per: 'day', suffix: 'a day' },
  { key: 'users', group: 'Database and sign-in', label: 'Monthly active users', unit: ['users'], cats: ['auth', 'databases'], per: 'month', suffix: 'users' },
  { key: 'db', group: 'Database and sign-in', label: 'Database storage', unit: ['gb_storage'], cats: ['databases'], per: 'cap', suffix: 'GB' },
  { key: 'vec', group: 'Database and sign-in', label: 'Vector storage', unit: ['gb_storage'], cats: ['vector-databases'], per: 'cap', suffix: 'GB' },
  { key: 'email', group: 'Email', label: 'Emails sent', unit: ['emails'], cats: ['email-apis'], per: 'month', suffix: 'a month' },
  { key: 'search', group: 'Search and scraping', label: 'Searches or page fetches', unit: ['requests', 'searches', 'pages'], cats: ['search-scrape'], per: 'month', suffix: 'a month' },
  { key: 'stt', group: 'Voice', label: 'Audio to transcribe', unit: ['audio_hours'], cats: ['voice'], per: 'month', suffix: 'hours a month' },
  { key: 'tts', group: 'Voice', label: 'Text to speak', unit: ['characters'], cats: ['voice'], per: 'month', suffix: 'characters a month' },
  { key: 'ci', group: 'CI and monitoring', label: 'CI build minutes', unit: ['build_minutes', 'vcpu_minutes'], cats: ['ci-cd'], per: 'month', suffix: 'minutes a month' },
  { key: 'err', group: 'CI and monitoring', label: 'Errors tracked', unit: ['errors', 'events'], cats: ['monitoring'], per: 'month', suffix: 'a month' },
  { key: 'logs', group: 'CI and monitoring', label: 'Logs ingested', unit: ['gb_ingest'], cats: ['monitoring'], per: 'month', suffix: 'GB a month' },
  { key: 'gpu', group: 'GPU', label: 'GPU time', unit: ['gpu_hours'], cats: ['gpus'], per: 'week', suffix: 'hours a week' },
];

// Starting points, so the page is useful before anyone types.
export const PRESETS: { id: string; label: string; v: Record<string, number> }[] = [
  { id: 'side', label: 'Side project', v: { llmreq: 200, bw: 20, fn: 5000, users: 500, db: 0.2, email: 500 } },
  { id: 'chat', label: 'AI chat app', v: { llmreq: 1000, llmtok: 500000, bw: 50, users: 2000, db: 0.5, email: 2000, err: 2000 } },
  { id: 'saas', label: 'SaaS launch', v: { bw: 100, fn: 50000, users: 10000, db: 1, email: 10000, ci: 1000, err: 5000 } },
  { id: 'rag', label: 'AI search', v: { llmreq: 500, llmtok: 1000000, search: 3000, vec: 1, fn: 10000 } },
];

// Only what the browser needs: entries with at least one numeric limit in a need's categories.
const cats = new Set(NEEDS.flatMap((n) => n.cats));
const usable = (l: Entry['limits'][number]) => l.n && !l.n.scope && (!l.kind || l.kind === 'limit');
export const FIT_DATA = ENTRIES.filter((e: Entry) => cats.has(e.category) && e.free_type !== 'open-source' && e.free_type !== 'open-weights' && e.limits.some(usable))
  .map((e) => ({
    id: e.id, name: e.name, c: e.category, ft: e.free_type, card: e.signup.card_required.value, use: e.use,
    personalFact: restrictionFact(e),
    fairUse: e.limits.filter((l) => l.kind === 'watch' && /fair[ -]use|acceptable use/i.test(`${l.what} ${l.value} ${l.quote}`)),
    // Side-product limits (scope set, e.g. Workers KV) are left out: Fit compares the main product only.
    l: e.limits.filter(usable).map((l) => ({ w: l.what, v: l.value, q: l.quote, qc: l.quote_context, s: l.source, ...l.n! })),
  }));
