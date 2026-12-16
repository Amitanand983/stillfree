// Builds the daily issue; the report marker excludes the dated header and artifact URL.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { staleBrowser } from './evidence-rules.mjs';
import { pendingMarkdown } from './change-detection.ts';

import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const r = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const cell = (s: string) => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const repo = process.env.GITHUB_REPOSITORY;
const run = process.env.GITHUB_RUN_ID && repo ? `https://github.com/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}` : '';
const handCheck: string[] = [];
const fileOf = (id: string) => {
  for (const c of readdirSync(join(root, 'data'), { withFileTypes: true }))
    if (c.isDirectory() && existsSync(join(root, 'data', c.name, `${id}.json`))) return `data/${c.name}/${id}.json`;
  return '';
};
for (const pick of JSON.parse(readFileSync(join(root, 'data/spotlight.json'), 'utf8'))) {
  const f = fileOf(pick.id);
  if (!f || r.passed?.includes(f)) continue;
  const e = JSON.parse(readFileSync(join(root, f), 'utf8'));
  const by = new Date(Date.parse(e.last_verified + 'T00:00:00Z') + 14 * 86_400_000).toISOString().slice(0, 10);
  handCheck.push(`- **${cell(e.name)}** (\`${f}\`): last checked ${e.last_verified}; re-check by **${by}** or it leaves the billboard.`);
}
const out: string[] = [];
if (handCheck.length) out.push('### Billboard offers that need a hand check', '', 'The daily check could not confirm every quote for these (sign-in pages, posts on X, or pages that need a browser).', '', ...handCheck, '');
if (r.missing.length) {
  out.push('### Quotes not found on their source page', '', '| Entry | Limit | Source | Quote |', '| --- | --- | --- | --- |');
  for (const m of r.missing) out.push(`| \`${cell(m.file)}\` | ${cell(m.what)} | ${cell(m.source)} | ${cell(m.quote)} |`);
  out.push('');
}
if (r.fetchErrors.length) {
  out.push('### Fetch errors', '', 'These may be a site blocking automated requests rather than a real change. Check them in a browser.', '', '| Source | Error |', '| --- | --- |');
  for (const e of r.fetchErrors) out.push(`| ${cell(e.source)} | ${cell(e.error)} |`);
  out.push('');
}
const stale = staleBrowser(r.browser, (f: string) => JSON.parse(readFileSync(join(root, f), 'utf8')).last_verified, r.checkedAt.slice(0, 10));
if (stale.length) {
  out.push('### BROWSER entries overdue for a hand check', '', 'Marked `verified_by: manual`; these quotes were last checked more than 7 days ago.', '');
  for (const b of stale) out.push(`- \`${cell(b.file)}\`: ${cell(b.what)}`);
  out.push('');
}
const artifact = process.env.PENDING_ARTIFACT_URL || '';
const url = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+\/artifacts\/\d+$/.test(artifact) ? artifact : '';
const pending = pendingMarkdown(r.pending || [], url);
if (out.length || pending) {
  const alerts = out.join('\n');
  const hash = createHash('sha256').update(alerts + pendingMarkdown(r.pending || [])).digest('hex').slice(0, 12);
  const link = url ? ` [Download pending review artifact](${url}).` : '';
  const summary = alerts.length > 15000 ? alerts.slice(0, 15000).split('\n').slice(0, -1).join('\n') + '\n\nMore alerts in report.json in the artifact.' : alerts;
  console.log([`Daily check on ${r.checkedAt}${run ? ` ([run](${run}))` : ''}.${link}`, '', pending, summary, `<!-- report:${hash} -->`].join('\n'));
}
