// Builds the "Copy as AI prompt" text for an entry, only from facts we checked.
// The prompt tells a coding agent what is known, where it came from, and what to do;
// anything not in our data is left for the agent to read in the official docs.
import type { Entry } from './data';
import { FREE_TYPE, categoryName, formatDate } from './data';

const SITE = 'https://stillfree.dev';

// What we ask the agent to do, by category (and by free type where it matters more).
const TASK: Record<string, string> = {
  'llm-apis': 'Add a minimal, working chat call to my project using this free tier.',
  gpus: 'Help me run my workload within this free compute offer: set up the environment and keep the job inside the limits below.',
  voice: 'Add a minimal speech feature (speech-to-text or text-to-speech, whichever fits my project) using this offer.',
  'search-scrape': 'Add a minimal search or page-fetch call to my project using this free tier.',
  hosting: 'Deploy my project to this host on the free plan and tell me which limits it is likely to hit first.',
  auth: 'Add sign-in to my project with this service on the free plan: one working sign-in and sign-out flow.',
  databases: 'Connect my project to this service on the free plan, with a minimal read and write.',
  'vector-databases': 'Add a minimal vector store to my project: create an index, upsert a few embeddings and run one query.',
  'ai-coding': 'Set this tool up for my project on its free plan and tell me what the free limits cover.',
  'email-apis': 'Add a minimal transactional email send (for example a sign-up confirmation) using this free tier.',
  'ai-image-video': 'Add a minimal image or video generation step using this offer.',
  'ci-cd': 'Set up a minimal CI pipeline for my project on this service that stays within the free minutes.',
  'cron-jobs': 'Add one scheduled job to my project with this service on the free plan, and tell me how often it can run within the limits.',
  networking: 'Set this up so I can reach my local app or my own machines, using the free plan.',
  'forms-cms': 'Connect my site to this service on the free plan with one minimal working example.',
  monitoring: 'Add basic monitoring for my project with this service on the free plan.',
  'public-apis': 'Add a minimal call to this public API in my project, with caching so I stay well inside the limits.',
  students: 'Help me check whether I qualify for this student offer, what proof I need, and the steps to claim it.',
  'open-source-maintainers': 'Help me check whether my open-source project qualifies for this programme and draft the application.',
  'startup-credits': 'Help me decide whether I am eligible for this programme and draft my application.',
  templates: 'Start a new project from this template and get it running locally.',
  'oss-alternatives': 'Help me self-host this tool with the simplest setup that works (Docker if available).',
};
const BY_TYPE: Partial<Record<Entry['free_type'], string>> = {
  'open-weights': 'Help me run this model locally or on a free GPU, with the smallest setup that works.',
  'open-source': 'Help me self-host this with the simplest setup that works (Docker if available).',
  application: 'Help me decide whether I am eligible for this programme and draft my application.',
};

function factLine(label: string, f: { value: boolean | null; quote?: string; source?: string }, yes: string, no: string) {
  if (f.value === null) return `- ${label}: not stated by the provider`;
  return `- ${label}: ${f.value ? yes : no}${f.quote ? ` ("${f.quote}", ${f.source})` : ''}`;
}

export function buildPrompt(e: Entry): string {
  const task = BY_TYPE[e.free_type] ?? TASK[e.category] ?? 'Help me start using this in my project.';
  const page = `${SITE}/${e.category}/${e.id}`;
  const q = e.quickstart;
  const lines = [
    `I want to use ${e.name} (${categoryName(e.category)}, ${FREE_TYPE[e.free_type].toLowerCase()}). ${task}`,
    '',
    `Facts checked by stillfree.dev on ${formatDate(e.last_verified)} against the provider's own pages (${page}):`,
    ...e.limits.map((l) => `- ${l.what}: ${l.value} ("${l.quote}", ${l.source})`),
    factLine('Card at sign-up', e.signup.card_required, 'needed', 'not needed'),
    factLine('Phone at sign-up', e.signup.phone_required, 'needed', 'not needed'),
    factLine('Region limits', e.regions.restricted, 'yes, check the provider page', 'none stated'),
  ];
  if (e.models?.length) lines.push(`- Models listed: ${e.models.join(', ')}`);
  if (e.snippet?.base_url_quote) lines.push(`- Endpoint: "${e.snippet.base_url_quote}" (${e.snippet.base_url_source})`);

  lines.push('', 'Where to start:');
  lines.push(`- Website: ${e.url}`);
  if (q) {
    if (q.signup_url) lines.push(`- Sign up: ${q.signup_url}`);
    lines.push(`- Official docs: ${q.docs_url}`);
    lines.push(q.key_env ? `- Put the API key in the environment variable ${q.key_env}.` : q.signup_url ? (q.key_optional ? '- No key is needed to start; a free key from the sign-up link raises the allowance.' : '- Create a free account first, then follow the official docs.') : '- No sign-up or API key is needed.');
  }
  if (e.snippet) lines.push('', `A minimal example (${e.snippet.label ?? e.snippet.language}):`, '```' + e.snippet.language, e.snippet.code, '```');

  const rules = [
    'Read keys from environment variables; never hard-code or commit them.',
    'Stay within the free limits above. Where a rate limit applies, add retries with backoff on HTTP 429 and avoid needless calls.',
    'Use only what the official docs say for anything not listed here, and tell me where a step needs a paid plan or a card.',
    `Free tiers change. If something above no longer matches the provider's page, trust the provider and tell me.`,
  ];
  if (['open-source', 'open-weights', 'application'].includes(e.free_type)) rules.splice(0, 2);
  lines.push('', 'Rules:', ...rules.map((r) => `- ${r}`));
  return lines.join('\n');
}
