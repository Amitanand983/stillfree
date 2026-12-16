// Gate for the daily check's own pull request, the one change that merges without Amit.
// Passes only if HEAD is a single commit on top of the base, and that commit changes nothing but the
// last_verified date in existing data/<category>/<id>.json files, each moved forward to the given day.
// Run: node scripts/dates-only.ts <base> <head> <YYYY-MM-DD>   (exit 1 and the reasons if anything else changed)
import { execFileSync } from 'node:child_process';

const LINE = /^([ \t]*"last_verified":[ \t]*")(\d{4}-\d{2}-\d{2})(".*)$/gm;
const ENTRY = /^data\/(?!changes\/)[a-z0-9-]+\/[a-z0-9-]+\.json$/;

// Why one file's change is more than a date bump, or null if that's all it is.
export function dateBumpProblem(before: string, after: string, day: string): string | null {
  const old = [...before.matchAll(LINE)], now = [...after.matchAll(LINE)];
  if (old.length !== 1 || now.length !== 1) return 'needs exactly one last_verified line';
  if (before.replace(LINE, '$1$3') !== after.replace(LINE, '$1$3')) return 'changes more than last_verified';
  if (now[0][2] !== day) return `last_verified is ${now[0][2]}, not ${day}`;
  if (old[0][2] >= day) return 'last_verified does not move forward';
  return null;
}

export function datesOnlyProblems(base: string, head: string, day: string, cwd = process.cwd()): string[] {
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return [`"${day}" is not a date`];
  const parents = git('rev-list', '--parents', '-n', '1', head).trim().split(' ').slice(1);
  if (parents.length !== 1 || parents[0] !== git('rev-parse', `${base}^{commit}`).trim()) return ['not a single commit on top of the base: main may have moved during the check'];
  // Raw records: ":oldmode newmode oldsha newsha status", then the path.
  const raw = git('diff', '--raw', '-z', '--no-renames', base, head).split('\0').filter(Boolean);
  if (!raw.length) return ['nothing changed'];
  const problems: string[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    const [oldMode, newMode, , , status] = raw[i].slice(1).split(' ');
    const path = raw[i + 1];
    if (!ENTRY.test(path)) problems.push(`${path}: not an entry file`);
    else if (status !== 'M' || oldMode !== newMode) problems.push(`${path}: added, removed or changed type`);
    else {
      const why = dateBumpProblem(git('show', `${base}:${path}`), git('show', `${head}:${path}`), day);
      if (why) problems.push(`${path}: ${why}`);
    }
  }
  return problems;
}

if (import.meta.main) {
  const [base, head, day] = process.argv.slice(2);
  if (!base || !head || !day) { console.error('Usage: node scripts/dates-only.ts <base> <head> <YYYY-MM-DD>'); process.exit(2); }
  const problems = datesOnlyProblems(base, head, day);
  if (problems.length) { console.error(`✗ Not a date-only change:\n${problems.map((p) => '  ' + p).join('\n')}`); process.exit(1); }
  console.log('✓ Only last_verified dates changed');
}
