// Validates every data/<category>/*.json entry against schema/entry.schema.json.
// Run: node scripts/validate.ts   (also runs before `npm run build`)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { worthProblem } from '../src/lib/worth.ts';
import { duplicateEntryId } from './entry-ids.ts';
import { unlimitedProblem } from '../src/lib/unlimited.ts';
import { entryStatus, unquotedFacts } from '../src/lib/status.ts';
import { confirmedRecords } from '../src/lib/change-records.ts';
import { unsafeLinks } from './safe-links.ts';

import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const schema = JSON.parse(readFileSync(join(root, 'schema/entry.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

let files = 0;
const errors: string[] = [];
const dataDir = join(root, 'data');
const entryPaths = new Map<string, string>();
const limitNames = new Map<string, string[]>();
for (const cat of readdirSync(dataDir)) {
  const dir = join(dataDir, cat);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    files++;
    const path = `data/${cat}/${f}`;
    let entry: any;
    try {
      entry = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch (e) {
      errors.push(`${path}: invalid JSON (${(e as Error).message})`);
      continue;
    }
    if (!validate(entry)) {
      for (const err of validate.errors ?? []) errors.push(`${path}: ${err.instancePath || '/'} ${err.message}`);
      continue;
    }
    const duplicate = duplicateEntryId(entryPaths, entry.id, path);
    if (duplicate) errors.push(duplicate);
    limitNames.set(entry.id, (entry.limits ?? []).map((l: any) => l.what));
    if (entry.id !== basename(f, '.json')) errors.push(`${path}: id "${entry.id}" must match file name`);
    if (entry.category !== cat) errors.push(`${path}: category "${entry.category}" must match folder "${cat}"`);
    // Status is worked out from the facts (src/lib/status.ts). Facts the provider doesn't state (null) are fine.
    if (entry.status === 'verified' && entryStatus(entry) !== 'verified')
      errors.push(`${path}: status "verified", but ${unquotedFacts(entry).map((w) => `"${w}" has no quote and source`).join(', ') || 'no person has reviewed it (verified_by "agent")'}`);
    if (new Date(entry.last_verified) > new Date()) errors.push(`${path}: last_verified is in the future`);
    // Placeholders from `npm run new-entry` must be filled in before an entry can ship.
    if (/\bTODO\b|example\.com/.test(JSON.stringify(entry))) errors.push(`${path}: still has TODO or example.com placeholders`);
    // Tiles: highlight only on free limits or eligibility, each position once; outcome only on "at the limit" facts.
    const hl = (entry.limits ?? []).filter((l: any) => l.highlight);
    for (const l of hl) if (!['limit', 'eligibility', undefined].includes(l.kind)) errors.push(`${path}: highlight on a "${l.kind}" fact (${l.what})`);
    if (new Set(hl.map((l: any) => l.highlight)).size !== hl.length) errors.push(`${path}: two facts share a highlight position`);
    for (const l of entry.limits ?? []) if (l.card_unclear && (entry.signup?.card_required?.value !== false || !entry.limits.some((x: any) => x !== l && x.what === l.card_unclear))) errors.push(`${path}: card_unclear (${l.what}) needs a no-card entry and must name another fact in it`);
    for (const l of entry.limits ?? []) if (l.outcome && l.kind !== 'overage') errors.push(`${path}: outcome on a non-overage fact (${l.what})`);
    for (const l of entry.limits ?? []) { const why = unlimitedProblem(l); if (why) errors.push(`${path}: ${why} (${l.what})`); }
    // "Personal use" entries must quote the restriction in a watch or eligibility fact.
    if (entry.use === 'personal' && !(entry.limits ?? []).some((l: any) => ['watch', 'eligibility'].includes(l.kind) && /personal|commercial/i.test(l.quote)))
      errors.push(`${path}: use "personal" needs a watch or eligibility fact quoting the personal or non-commercial restriction`);
    // Prices: every number must be in the fact's own quote; worth pairs and next_plan must point at real facts.
    const digits = (q: string) => q.replace(/(\d),(?=\d{3})/g, '$1');
    for (const l of entry.limits ?? []) if (l.price) {
      if (!['paid', 'overage'].includes(l.kind)) errors.push(`${path}: price on a "${l.kind ?? 'limit'}" fact (${l.what})`);
      for (const v of [l.price.amount, l.price.amount_max].filter((v) => v !== undefined))
        if (!digits(l.quote).includes(String(v))) errors.push(`${path}: price ${v} is not in the quote (${l.what})`);
    }
    for (const pair of entry.worth ?? []) { const why = worthProblem(entry, pair); if (why) errors.push(`${path}: ${why}`); }
    if (entry.next_plan) {
      const np = (entry.limits ?? []).find((l: any) => l.what === entry.next_plan);
      if (!np?.price || np.price.unit !== 'month') errors.push(`${path}: next_plan "${entry.next_plan}" must be a paid fact with a monthly price`);
    }
  }
}

// Free stacks (stacks/stacks.json) may only point at entries that exist.
const ids = new Set<string>();
for (const cat of readdirSync(dataDir)) {
  const dir = join(dataDir, cat);
  if (statSync(dir).isDirectory()) for (const f of readdirSync(dir)) if (f.endsWith('.json')) ids.add(basename(f, '.json'));
}
const stacks = JSON.parse(readFileSync(join(root, 'stacks/stacks.json'), 'utf8'));

// Every entry has a place in its category's order (data/popularity.json), so new ones don't just land at the bottom.
const popularity: Record<string, string[]> = JSON.parse(readFileSync(join(root, 'data/popularity.json'), 'utf8'));
for (const cat of readdirSync(dataDir)) {
  const dir = join(dataDir, cat);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir)) if (f.endsWith('.json') && !popularity[cat]?.includes(basename(f, '.json')))
    errors.push(`data/popularity.json: add "${basename(f, '.json')}" to the "${cat}" list, placed by popularity and relevance`);
}

// "No longer free" (data/graveyard.json) and "What changed" (data/changes.json): dated, quoted records.
const DATE = /^\d{4}-\d{2}(-\d{2})?$/;
const graveyard = JSON.parse(readFileSync(join(root, 'data/graveyard.json'), 'utf8'));
const gIds = new Set<string>();
for (const g of graveyard) {
  const where = `data/graveyard.json: ${g.id ?? g.name}`;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.id ?? '') || gIds.has(g.id)) errors.push(`${where}: needs a unique kebab-case id`);
  gIds.add(g.id);
  for (const k of ['name', 'provider_url', 'what_ended', 'quote', 'source', 'checked']) if (!g[k]) errors.push(`${where}: needs ${k}`);
  if (!schema.properties.category.enum.includes(g.category)) errors.push(`${where}: needs a known category`);
  if (g.offer !== undefined && g.offer !== 'promotion') errors.push(`${where}: offer must be "promotion" (a one-off giveaway) or left out`);
  // ended: only when the provider states the date (with date_quote if it's a separate line); otherwise the date we noticed.
  if (g.ended !== undefined && !DATE.test(g.ended)) errors.push(`${where}: ended must be YYYY-MM or YYYY-MM-DD`);
  if (!DATE.test(g.noticed ?? '')) errors.push(`${where}: noticed must be YYYY-MM-DD`);
  if (g.date_quote && !g.date_source) errors.push(`${where}: date_quote needs date_source`);
  for (const a of g.alternatives ?? []) if (!ids.has(a)) errors.push(`${where}: alternative "${a}" is not an entry`);
  if (ids.has(g.id)) errors.push(`${where}: id is also a live entry`);
}
const changes = JSON.parse(readFileSync(join(root, 'data/changes.json'), 'utf8'));
for (const c of changes) {
  for (const k of ['date', 'provider', 'change', 'quote', 'source']) if (!c[k]) errors.push(`data/changes.json: ${c.provider ?? '?'} needs ${k}`);
  if (c.date && !DATE.test(c.date)) errors.push(`data/changes.json: ${c.provider} date must be YYYY-MM-DD`);
}
// This directory is public history, never a staging area for unreviewed proposals.
const historyDir = join(dataDir, 'changes');
const historyRows: unknown[] = [];
if (existsSync(historyDir)) {
  const scan = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      // Daily review files are ignored by Git and never part of the public glob.
      if (dir === historyDir && entry.isDirectory() && entry.name === 'pending') continue;
      if (entry.isDirectory()) { scan(path); continue; }
      if (!entry.isFile()) { errors.push(`${path}: unsupported history file`); continue; }
      if (!entry.name.endsWith('.json')) continue;
      if (dir !== join(historyDir, 'confirmed')) { errors.push(`${path}: only confirmed records belong in tracked history`); continue; }
      try {
        const record = JSON.parse(readFileSync(path, 'utf8'));
        if (`${record.id}.json` !== entry.name) errors.push(`${path}: filename must match id`);
        historyRows.push(record);
      } catch (e) { errors.push(`${path}: invalid JSON (${(e as Error).message})`); }
    }
  };
  scan(historyDir);
}
try {
  for (const record of confirmedRecords(historyRows)) {
    const categoryDir = join(dataDir, record.category);
    if (record.category === 'changes' || !existsSync(categoryDir) || !statSync(categoryDir).isDirectory()) errors.push(`${record.id}: unknown category`);
    const path = entryPaths.get(record.entryId);
    if (record.type === 'ended' && path) errors.push(`${record.id}: ended entry is still in the catalogue`);
    if (path) {
      const entry = JSON.parse(readFileSync(join(root, path), 'utf8'));
      if (entry.category !== record.category || entry.name !== record.provider) errors.push(`${record.id}: entry provider/category do not match`);
    }
    // A missing non-ended entry may have been removed after this historic record was confirmed.
    // Reviewers must verify known provider/category when accepting a new record.
  }
} catch (e) { errors.push(`data/changes: ${(e as Error).message}`); }
for (const st of stacks) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(st.id) || !st.title || !st.summary || !st.parts?.length) errors.push(`stacks/stacks.json: "${st.id}" needs id, title, summary and parts`);
  for (const p of st.parts ?? []) {
    if (!ids.has(p.entry)) errors.push(`stacks/stacks.json: ${st.id} uses unknown entry "${p.entry}"`);
    if (p.limit && !limitNames.get(p.entry)?.includes(p.limit)) errors.push(`stacks/stacks.json: ${st.id}/${p.entry} names a limit the entry doesn't have: "${p.limit}"`);
    if (!p.role || !p.why) errors.push(`stacks/stacks.json: ${st.id}/${p.entry} needs a role and a why`);
  }
  for (const x of st.swaps ?? []) if (!ids.has(x)) errors.push(`stacks/stacks.json: ${st.id} swap "${x}" is not an entry`);
}

// Homepage rail (data/spotlight.json): every slide is a live entry, and its big number must appear
// in one of that entry's own quotes, so the rail never shows a figure the page doesn't back.
const spots = JSON.parse(readFileSync(join(root, 'data/spotlight.json'), 'utf8'));
const quotesOf = new Map<string, string>();
const endsOf = new Map<string, string | undefined>();
for (const cat of readdirSync(join(root, 'data'))) {
  const dir = join(root, 'data', cat);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const e = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    endsOf.set(e.id, e.ends?.date);
    quotesOf.set(e.id, [...(e.limits ?? []).map((l: any) => l.quote), e.signup?.card_required?.quote ?? '', e.ends?.quote ?? ''].join(' | '));
  }
}
const digits = (s: string) => s.replace(/[^0-9]/g, '');
const seenSpot = new Set<string>();
for (const sp of spots) {
  const where = `data/spotlight.json: ${sp.id}`;
  if (!quotesOf.has(sp.id)) { errors.push(`${where} is not an entry`); continue; }
  if (seenSpot.has(sp.id)) errors.push(`${where} is listed twice`);
  seenSpot.add(sp.id);
  if (!['new', 'value', 'ends', 'sponsored'].includes(sp.kind)) errors.push(`${where}: kind must be new, value, ends or sponsored`);
  if (sp.kind === 'ends' && !endsOf.get(sp.id)) errors.push(`${where}: kind "ends" needs an ends date on the entry`);
  if (sp.art && !['drawing', 'voice', 'transcript', 'race', 'cluster'].includes(sp.art)) errors.push(`${where}: unknown art "${sp.art}"`);
  if (!sp.added || !DATE.test(sp.added)) errors.push(`${where}: added must be YYYY-MM-DD`);
  for (const k of ['big', 'unit', 'pitch']) if (!sp[k]) errors.push(`${where} needs ${k}`);
  if (sp.big && sp.big.length > 10) errors.push(`${where}: big must be 10 characters or fewer`);
  if (sp.pitch && sp.pitch.length > 90) errors.push(`${where}: pitch must be 90 characters or fewer`);
  const d = digits(sp.big ?? '');
  if (d && !digits(quotesOf.get(sp.id)!).includes(d)) errors.push(`${where}: "${sp.big}" does not appear in the entry's quotes`);
}
if (spots.filter((sp: any) => sp.kind === 'sponsored').length > 1) errors.push('data/spotlight.json: at most one sponsored slide');

// Homepage row "New from the community" (data/community.json): each pick is a live entry that someone
// else suggested (added_by), listed for a short, fixed stay.
const community = JSON.parse(readFileSync(join(root, 'data/community.json'), 'utf8'));
const seenCommunity = new Set<string>();
const addedByOf = new Map<string, string | undefined>();
for (const cat of readdirSync(join(root, 'data'))) {
  const dir = join(root, 'data', cat);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const e = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    addedByOf.set(e.id, e.added_by);
  }
}
for (const c of community) {
  const where = `data/community.json: ${c.id}`;
  if (!addedByOf.has(c.id)) { errors.push(`${where} is not an entry`); continue; }
  if (seenCommunity.has(c.id)) errors.push(`${where} is listed twice`);
  seenCommunity.add(c.id);
  if (!c.added || !DATE.test(c.added)) errors.push(`${where}: added must be YYYY-MM-DD`);
  if (c.by !== 'provider') errors.push(`${where}: by must be "provider"`);
  if (!addedByOf.get(c.id)) errors.push(`${where}: the entry needs added_by, so the suggester is credited`);
}

// Links: entries, stacks, ended offers and change records alike (scripts/safe-links.ts).
const linkFiles = readdirSync(dataDir, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.json') && !/^changes[\\/]pending[\\/]/.test(f)).map((f) => `data/${f}`);
for (const path of [...linkFiles, 'stacks/stacks.json']) {
  try {
    for (const why of unsafeLinks(JSON.parse(readFileSync(join(root, path), 'utf8')))) errors.push(`${path}: ${why}`);
  } catch { /* invalid JSON is reported above */ }
}

if (errors.length) {
  console.error(`✗ ${errors.length} problem(s) in ${files} entries:\n` + errors.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
console.log(`✓ ${files} entries valid, ${stacks.length} stacks, ${graveyard.length} legacy ended free tiers, ${changes.length} legacy and ${historyRows.length} confirmed changes`);
