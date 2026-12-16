import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { confirmedRecords, type ChangeRecord } from '../src/lib/change-records.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const marker = '<!-- stillfree change-tracker generated; do not edit -->\n';
export function makeDrafts(input: ChangeRecord[], now = new Date()): Record<string, string> {
  const rows = confirmedRecords(input);
  const end = now.toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${end}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  const recent = rows.filter((r) => r.date >= start && r.date <= end).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  // Each block is a copyable X post; avoid paraphrasing facts beyond the quotes.
  const line = (r: ChangeRecord) => `${r.provider}: ${r.old.value} → ${r.new.value}\nhttps://stillfree.dev/changes/${r.id}/`;
  if (!recent.length) return {};
  const posts = recent.map(line);
  const intro = `What’s still free: changes checked ${start} to ${end} (UTC).\nhttps://stillfree.dev/changes/`;
  // Non-ASCII code points count as two: conservative for X's weighted text rules.
  for (const post of [intro, ...posts]) if (Array.from(post).reduce((n, c) => n + (c.codePointAt(0)! > 127 ? 2 : 1), 0) > 280) throw new Error('Draft exceeds 280 characters; shorten reviewed values or provider');
  const result: Record<string, string> = { 'weekly.md': `${marker}${[intro, ...posts].join('\n\n---\n\n')}\n` };
  for (const r of recent) if (r.big || ['ended', 'reduced', 'new-card-requirement'].includes(r.type)) result[`big-${r.id}.md`] = `${marker}${line(r)}\n`;
  return result;
}
export function main(base = root) {
  const directory = join(base, 'data/changes/confirmed');
  const draftsDir = join(base, 'docs/drafts');
  // Fail closed: remove our old output before reading or validating potentially bad input.
  if (existsSync(draftsDir)) for (const name of readdirSync(draftsDir)) {
    if (!/^change-(?:weekly|[a-z0-9]+(?:-[a-z0-9]+)*)\.md$/.test(name)) continue;
    const path = join(draftsDir, name);
    if (readFileSync(path, 'utf8').startsWith(marker)) rmSync(path);
  }
  const rows = existsSync(directory) ? readdirSync(directory).filter((f) => f.endsWith('.json')).map((f) => {
    const row = JSON.parse(readFileSync(join(directory, f), 'utf8'));
    if (`${row.id}.json` !== f) throw new Error(`${f}: filename must match id`);
    return row;
  }) : [];
  const drafts = makeDrafts(rows);
  mkdirSync(draftsDir, { recursive: true });
  // Do not overwrite any hand-written document.
  for (const name of Object.keys(drafts)) if (existsSync(join(draftsDir, `change-${name}`))) throw new Error(`Draft already exists: change-${name}`);
  for (const [name, body] of Object.entries(drafts)) writeFileSync(join(draftsDir, `change-${name}`), body, { flag: 'wx' });
  console.log(`Wrote ${Object.keys(drafts).length} change drafts`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
