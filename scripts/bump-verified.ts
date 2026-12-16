// Daily check, step 2: entries whose every quote was found on its source page today get last_verified = today.
// Only that one line changes in each file. Entries with a missing quote, a fetch error or a page that needs a
// browser keep their date and are listed in the daily issue for a person to check.
// Run: node scripts/bump-verified.ts report.json   (prints how many entries moved)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const r = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const today = (r.checkedAt as string).slice(0, 10);
let moved = 0;
for (const f of r.passed as string[]) {
  const file = join(root, f);
  const text = readFileSync(file, 'utf8');
  const next = text.replace(/("last_verified":\s*")(\d{4}-\d{2}-\d{2})(")/, (m, a, d, b) => (d < today ? `${a}${today}${b}` : m));
  if (next !== text) { writeFileSync(file, next); moved++; }
}
console.log(`${moved} entr${moved === 1 ? 'y' : 'ies'} re-verified on ${today}`);
