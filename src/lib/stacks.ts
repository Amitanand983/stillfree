// Free stacks: hand-picked combinations of directory entries. The picks and "why" notes
// are editorial; every limit shown comes from the entries themselves.
import raw from '../../stacks/stacks.json';
import { ENTRIES, FREE_TYPE, categoryName, formatDate, headline, type Entry } from './data';
import { restrictionFact } from './restriction';

type RawStack = { id: string; title: string; summary: string; parts: { role: string; entry: string; why: string; limit?: string }[]; swaps?: string[] };
const byId = new Map(ENTRIES.map((e) => [e.id, e]));
const get = (id: string) => byId.get(id)!;

export const STACKS = (raw as RawStack[]).map((s) => {
  // `limit` names the limit that matters for this part, when it isn't the entry's headline.
  const parts = s.parts.map((p) => { const e = get(p.entry); return { ...p, e, l: e.limits.find((l) => l.what === p.limit) ?? headline(e) }; });
  // Card questions only apply to hosted services, not to code you download.
  const all = parts.map((p) => p.e).filter((e) => !['open-source', 'open-weights'].includes(e.free_type));
  return {
    ...s,
    parts,
    swaps: (s.swaps ?? []).map(get),
    personal: parts.map((p) => p.e).filter((e) => e.use === 'personal'),
    cardNeeded: all.filter((e) => e.signup.card_required.value === true),
    cardNotStated: all.filter((e) => e.signup.card_required.value === null),
    noCard: all.filter((e) => e.signup.card_required.value === false),
    checked: parts.map((p) => p.e.last_verified).sort()[0],
  };
});
export type Stack = (typeof STACKS)[number];

// One prompt for the whole stack, built only from checked fields.
export function stackPrompt(s: Stack): string {
  const L = [
    `I'm building ${s.title.replace(/^An /, 'an ').replace(/^A /, 'a ').replace(/^Train/, 'a project to train')}: ${s.summary} Use this free stack, set it up step by step, and keep every service inside its free limits.`,
    '',
    `Each service below was checked by stillfree.dev against the provider's own pages (oldest check ${formatDate(s.checked)}):`,
  ];
  for (const p of s.parts) {
    const e: Entry = p.e;
    L.push('', `${p.role}: ${e.name} (${FREE_TYPE[e.free_type].toLowerCase()}) - https://stillfree.dev/${e.category}/${e.id}`);
    for (const l of [p.l, ...e.limits.filter((x) => x !== p.l)].slice(0, 3)) L.push(`- ${l.what}: ${l.value} ("${l.quote}", ${l.source})`);
    const c = e.signup.card_required.value;
    const r = restrictionFact(e);
    if (e.use === 'personal') L.push(`- Personal or non-commercial use only${r ? ` ("${r.quote}", ${r.source})` : ''}`);
    if (!['open-source', 'open-weights'].includes(e.free_type)) L.push(`- Card at sign-up: ${c === null ? 'not stated' : c ? 'needed' : 'not needed'}`);
    if (e.quickstart) {
      if (e.quickstart.signup_url) L.push(`- Sign up: ${e.quickstart.signup_url}`);
      L.push(`- Docs: ${e.quickstart.docs_url}`);
      if (e.quickstart.key_env) L.push(`- Key in env var ${e.quickstart.key_env}`);
    } else L.push(`- Website: ${e.url}`);
  }
  L.push('', 'Rules:',
    '- Keep every key in environment variables; never commit them.',
    ...(s.personal.length ? [`- ${s.personal.map((e) => e.name).join(', ')}: free for personal or non-commercial use only. If this project is commercial, tell me before building on ${s.personal.length === 1 ? 'it' : 'them'}.`] : []),
    '- Respect each free limit above; add retries with backoff on HTTP 429 and cache where you can.',
    '- Tell me which limit this app is likely to hit first, and what it would cost to go past it, using only the providers\' pages.',
    "- Free tiers change. If something above no longer matches the provider's page, trust the provider and tell me.");
  return L.join('\n');
}

export { categoryName };
