// Daily limits for the Pages Functions, kept in the D1 database "stillfree-visits" (binding VISITS,
// tables in migrations/0001_daily_guard.sql). The site's DNS skips Cloudflare's proxy, so zone
// rate-limit rules don't apply and the functions count for themselves.
// An IP address is only ever used in memory. What's stored is a hash of it with a random salt that
// changes every day; hashes and salts from earlier days are deleted when a new day's first request arrives.
type Statement = { bind: (...values: unknown[]) => Statement; first: <T>() => Promise<T | null>; run: () => Promise<unknown> };
export type D1 = { prepare: (sql: string) => Statement };
export type Kind = 'search' | 'visit';

export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const secondsToMidnight = (now = Date.now()) => Math.ceil((86_400_000 - (now % 86_400_000)) / 1000);

// One household or phone usually holds a whole IPv6 /64, so count the /64, not each address in it.
export function network(ip: string): string {
  if (!ip.includes(':')) return ip;
  const mapped = ip.match(/:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  const [head, tail] = ip.toLowerCase().split('::');
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

async function saltFor(db: D1, day: string): Promise<string> {
  const read = () => db.prepare('SELECT salt FROM daily_salt WHERE day = ?').bind(day).first<{ salt: string }>();
  const known = await read();
  if (known) return known.salt;
  await db.prepare('INSERT INTO daily_salt (day, salt) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(day, crypto.randomUUID()).run();
  await db.prepare('DELETE FROM daily_use WHERE day < ?').bind(day).run();
  await db.prepare('DELETE FROM daily_salt WHERE day < ?').bind(day).run();
  return (await read())!.salt; // two first requests at once: both use the row that won
}

export async function clientId(db: D1, request: Request, kind: Kind, day: string): Promise<string> {
  const ip = network(request.headers.get('cf-connecting-ip') ?? 'unknown');
  // The kind is part of the hash, so a visit and a search by the same person don't share an id.
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${await saltFor(db, day)}|${kind}|${ip}`));
  return [...new Uint8Array(bytes)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Adds one unless the limit is reached. At the limit nothing is written, so a flood can't use up D1's free writes.
export async function take(db: D1, day: string, kind: Kind, who: string, limit: number): Promise<boolean> {
  const row = await db.prepare('INSERT INTO daily_use (day, kind, who, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, kind, who) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n')
    .bind(day, kind, who, limit).first<{ n: number }>();
  return row !== null;
}
