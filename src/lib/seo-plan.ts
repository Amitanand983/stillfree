import type { Entry } from './data.ts';

export type SeoPage = {
  kind: 'alternatives' | 'compared';
  slug: string;
  title: string;
  description: string;
  intro: string;
  category: string;
  subject?: Entry;
  rows: Entry[];
  lastmod: string;
};

type Category = { id: string; title: string; name: string };

// Reviewed by function, not by quota, audience, or category alone. Unlisted entries
// intentionally have no alternatives page. Downloads and hosted services stay apart.
const GROUPS: Record<string, readonly (readonly string[])[]> = {
  'llm-apis': [['google-gemini', 'groq', 'openrouter', 'cloudflare-workers-ai', 'cohere', 'cerebras', 'sambanova', 'alibaba-model-studio', 'vercel-ai-gateway', 'nvidia-build']],
  hosting: [['github-pages', 'cloudflare-pages', 'netlify', 'vercel', 'firebase-hosting'], ['cloudflare-workers', 'deno-deploy', 'render', 'railway', 'fly-io']],
  databases: [['neon', 'supabase', 'prisma-postgres'], ['cloudflare-d1', 'turso'], ['cloudflare-r2', 'tigris']],
  auth: [['firebase-auth', 'clerk', 'auth0', 'logto']],
  voice: [
    ['gnani', 'cartesia', 'azure-speech', 'deepgram', 'elevenlabs', 'google-cloud-speech', 'aws-speech', 'speechmatics', 'assemblyai', 'gladia'],
    ['gnani', 'cartesia', 'azure-speech', 'deepgram', 'elevenlabs', 'google-cloud-speech', 'aws-speech', 'speechmatics'],
    ['whisper', 'parakeet', 'moonshine', 'vosk'], ['piper', 'kokoro', 'moonshine'],
  ],
  'search-scrape': [['brave-search-api', 'exa', 'tavily', 'serper', 'serpapi', 'tinyfish'], ['firecrawl', 'scrapingbee', 'scraperapi', 'apify', 'jina-reader', 'tinyfish', 'crawl4ai']],
  'email-apis': [['resend', 'postmark', 'plunk', 'mailgun', 'mailjet', 'brevo', 'mailersend', 'loops']],
  'ci-cd': [['github-actions', 'gitlab-ci', 'bitbucket-pipelines', 'buildkite', 'circleci', 'azure-pipelines', 'codemagic']],
  'vector-databases': [['weaviate-cloud', 'zilliz-cloud', 'qdrant', 'pinecone'], ['milvus', 'chroma', 'lancedb']],
  'ai-coding': [['github-copilot-free', 'windsurf', 'amazon-q-developer', 'kiro', 'jetbrains-ai-free', 'zed']],
  monitoring: [['uptimerobot', 'better-stack', 'checkly'], ['grafana-cloud', 'new-relic', 'honeycomb']],
  gpus: [['google-colab', 'kaggle-notebooks', 'paperspace-gradient']],
  'ai-image-video': [['stable-diffusion-3-5', 'flux-schnell'], ['hunyuanvideo', 'wan-2-1']],
  'cron-jobs': [['netlify-scheduled-functions', 'google-cloud-scheduler', 'upstash-qstash', 'trigger-dev', 'hatchet-cloud', 'cloudflare-cron-triggers', 'cron-job-org', 'inngest', 'vercel-cron-jobs']],
  templates: [['html5up', 'astro-examples', 'cruip-free', 'nextjs-examples']],
  'oss-alternatives': [['plausible', 'umami', 'posthog']],
  students: [['new-relic-students', 'datadog-students', 'sentry-students']],
  'startup-credits': [['aws-activate', 'cloudflare-startups', 'microsoft-startups']],
};

const iso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const url = (s: string) => { try { return ['https:', 'http:'].includes(new URL(s).protocol); } catch { return false; } };
const mainLimit = (e: Entry) => {
  const l = e.limits?.find(l => !l.kind || l.kind === 'limit');
  return l && l.what?.trim() && l.value?.trim() && l.quote?.trim() && url(l.source) ? l : undefined;
};
function problem(e: Entry, today: string): string | undefined {
  if (e.status !== 'verified' && e.status !== 'partial') return 'Entry is not checked';
  if (!iso(e.last_verified) || e.last_verified > today) return 'Invalid or future verification date';
  if (e.ends && (!iso(e.ends.date) || e.ends.date < today)) return 'Offer expired or has an invalid end date';
  if (!mainLimit(e)) return 'No quoted main limit with a valid source';
}
const cmp = (a: Entry, b: Entry) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en');
const lastmod = (rows: Entry[]) => rows.map(e => e.last_verified).sort().at(-1)!;
const dateLabel = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
// Keep the product identity when dropping the year alone isn't enough.
const shortNames: Record<string, string> = {
  'alibaba-model-studio': 'Alibaba Model Studio', 'astro-examples': 'Astro templates',
  'aws-speech': 'Polly & Transcribe', 'cloudflare-cron-triggers': 'Cloudflare Cron',
  'cloudflare-startups': 'Cloudflare Startups', 'firebase-auth': 'Firebase Auth',
  'google-cloud-scheduler': 'Cloud Scheduler', 'microsoft-startups': 'Microsoft Startups',
  'netlify-scheduled-functions': 'Netlify Cron', 'new-relic-students': 'New Relic Students',
};
function titleWithName(name: string, prefix: string, suffix: string, year: string): string {
  const build = (n: string, y: boolean) => `${prefix}${n}${suffix}${y ? ` (${year})` : ''}`;
  if (build(name, true).length < 60) return build(name, true);
  const short = name.replace(/\s*\([^)]*\)/g, '').trim();
  if (build(short, true).length < 60) return build(short, true);
  if (build(short, false).length < 60) return build(short, false);
  const max = 59 - prefix.length - suffix.length;
  const clipped = short.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/\s+(and|for|or|with)$/i, '').trim() || short.slice(0, max);
  return build(clipped, false);
}

// Reads as one plain sentence in search results. The limits themselves are on the page, each with its quote.
function describe(lead: string, rows: Entry[]) {
  return `${lead}: quoted limits, card needed, commercial use and sources. Latest check ${dateLabel(lastmod(rows))}.`;
}

export function planSeo(entries: Entry[], categories: readonly Category[], today: string): { pages: SeoPage[]; skipped: { path: string; reason: string }[] } {
  if (!iso(today)) throw new Error('today must be a valid YYYY-MM-DD date');
  const pages: SeoPage[] = [];
  const skipped: { path: string; reason: string }[] = [];
  const add = (page: SeoPage) => {
    if (pages.length >= 160) skipped.push({ path: page.slug, reason: 'Page cap of 160 reached' });
    else pages.push(page);
  };
  const known = new Set(categories.map(c => c.id));
  for (const c of [...categories].sort((a, b) => a.id.localeCompare(b.id, 'en'))) {
    const rows = entries.filter(e => e.category === c.id && !problem(e, today)).sort(cmp);
    const slug = `compared/${c.id}`;
    if (rows.length < 3) skipped.push({ path: slug, reason: 'Fewer than three checked entries' });
    else add({ kind: 'compared', slug, category: c.id, rows, title: titleWithName(c.name, 'Free ', ' compared: limits and catches', today.slice(0, 4)), description: describe(`${rows.length} free ${c.name} compared`, rows), intro: `Compare ${rows.length} checked offers in ${c.name}. Plans, credits, trials and eligibility vary by provider.`, lastmod: lastmod(rows) });
  }
  const names = new Map<string, number>();
  for (const e of entries) names.set(e.name.toLowerCase(), (names.get(e.name.toLowerCase()) ?? 0) + 1);
  for (const e of [...entries].sort((a, b) => a.id.localeCompare(b.id, 'en'))) {
    const slug = `alternatives/${e.id}`;
    const why = problem(e, today);
    if (why || !known.has(e.category)) { skipped.push({ path: slug, reason: why ?? 'Unknown category' }); continue; }
    const groups = GROUPS[e.category] ?? [];
    const relevant = groups.filter(g => g.includes(e.id));
    if (!relevant.length) { skipped.push({ path: slug, reason: 'No reviewed functional group' }); continue; }
    // A group represents a single function; never merge groups transitively.
    const candidates = relevant.map(g => entries.filter(o => o.id !== e.id && o.category === e.category && g.includes(o.id) && !problem(o, today)).sort(cmp));
    candidates.sort((a, b) => b.length - a.length);
    const peers = candidates[0].slice(0, 6);
    if (peers.length < 2) { skipped.push({ path: slug, reason: 'Fewer than two checked comparable alternatives' }); continue; }
    const label = (names.get(e.name.toLowerCase()) ?? 0) > 1 ? `${e.name} (${e.id})` : e.name;
    const rows = [e, ...peers];
    const titleLabel = shortNames[e.id] ?? label;
    const description = describe(`Compare ${titleLabel} with ${peers.length} free alternatives`, rows);
    add({ kind: 'alternatives', slug, category: e.category, subject: e, rows, title: titleWithName(titleLabel, 'Free alternatives to ', ': limits compared', today.slice(0, 4)), description, intro: `Compare ${label} with ${peers.length} related offers. Free plans, credits, trials and eligibility vary.`, lastmod: lastmod(rows) });
  }
  return { pages, skipped };
}
