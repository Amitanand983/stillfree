// llms.txt (llmstxt.org): a plain map of the site for AI assistants and agents.
import type { APIRoute } from 'astro';
import { OPEN_SOURCE, REPO, headline, ENTRIES, LIVE, LATEST, byCategory, limitShort } from '../lib/data';
import { STACKS } from '../lib/stacks';
import { SEO_PAGES } from '../lib/seo-pages';

export const GET: APIRoute = () => {
  const S = 'https://stillfree.dev';
  const L = [
    '# stillfree.dev',
    '',
    `> A directory of ${ENTRIES.length} free tiers, credits, open models and open-source tools for developers. Every limit is quoted word for word from the provider's own page, with a source link and the date it was checked (latest ${LATEST}). Data is CC BY 4.0.`,
    '',
    'Free tiers change. Treat these as checked facts with a date, and confirm on the provider page before relying on them. Each entry page has the full quotes and sources.',
    '',
    '## Data',
    `- [All entries as JSON](${S}/api/entries.json): limits, quotes, sources, sign-up facts, quickstarts`,
    `- [Free stacks as JSON](${S}/api/stacks.json): whole projects built on free tiers`,
    `- [No longer free as JSON](${S}/api/no-longer-free.json): offers that ended, with the provider's words and alternatives, and confirmed changes`,
    `- [Will it fit?](${S}/fit/): enter what a project needs (requests a day, GB, users, emails) and see which free tiers cover it. Shareable with query params, for example ${S}/fit/?llmreq=1000&users=2000`,
    `- [What changed (RSS)](${S}/changes.xml): free tiers that ended or shrank`,
    ...(OPEN_SOURCE ? [`- [MCP server](${REPO}/tree/main/mcp): search these entries from a coding agent`, `- [Agent skill](${REPO}/blob/main/skills/stillfree/SKILL.md): how to look up and cite entries`] : []),
    '',
  ];
  for (const c of LIVE) {
    L.push(`## ${c.title}`);
    for (const e of byCategory(c.id)) L.push(`- [${e.name}](${S}/${c.id}/${e.id}/): ${limitShort(headline(e))}. ${e.summary}`);
    L.push('');
  }
  L.push('## Free stacks');
  for (const s of STACKS) L.push(`- [${s.title}](${S}/stacks/${s.id}/): ${s.parts.map((p) => p.e.name).join(' + ')}`);
  L.push('', '## Alternatives and comparisons');
  for (const p of SEO_PAGES) L.push(`- [${p.title}](${S}/${p.slug}/): ${p.description}`);
  L.push('', '## Optional', `- [About and methodology](${S}/about/)`, `- [How to contribute](${S}/contribute/)`);
  return new Response(L.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
