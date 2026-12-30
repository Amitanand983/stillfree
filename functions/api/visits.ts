// Visitor counter: GET /api/visits → { n }, POST /api/visits → adds one, then { n }.
// Runs as a Cloudflare Pages Function with the D1 binding "VISITS" (database stillfree-visits,
// one row: counter(id = 1, n)). Each network adds at most one visit a day, so posting again and again
// doesn't move the number; it just gets the current one back. See src/lib/daily-guard.ts for what is
// stored to do that: a salted hash for the day, never an IP address.
// A browser also posts only once, ever (src/scripts/visits.ts). Automated clients never add.
// Without the binding, or past D1's free daily limits, it answers 503 and the footer hides the count.
import { automated } from '../../src/lib/automated.ts';
import { clientId, take, utcDay, type D1 } from '../../src/lib/daily-guard.ts';

type Env = { VISITS?: D1 };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const run = async (env: Env, sql: string) => {
  if (!env.VISITS) return json({ error: 'visit counter is not set up' }, 503);
  try {
    const row = await env.VISITS.prepare(sql).first<{ n: number }>();
    return row ? json({ n: row.n }) : json({ error: 'visit counter is empty' }, 503);
  } catch {
    return json({ error: 'visit counter is unavailable right now' }, 503);
  }
};

const READ = 'SELECT n FROM counter WHERE id = 1';
export const onRequestGet = ({ env }: { env: Env }) => run(env, READ);
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  let fresh = false;
  // If the daily tables can't be used, show the number without adding to it.
  if (env.VISITS && !automated(request.headers.get('user-agent') ?? '')) try {
    const day = utcDay();
    fresh = await take(env.VISITS, day, 'visit', await clientId(env.VISITS, request, 'visit', day), 1);
  } catch { /* counted as not fresh */ }
  return run(env, fresh ? 'UPDATE counter SET n = n + 1 WHERE id = 1 RETURNING n' : READ);
};
