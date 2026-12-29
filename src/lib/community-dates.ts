// How long an entry stays in the homepage row "New from the community" (see community.ts).
// Kept apart from the data imports so tests can run it without the site build.
export const LIVE_DAYS = 14;
const day = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
// The last day an entry shows: `added` plus LIVE_DAYS, through the end of that day (UTC).
export const lastDay = (added: string) => ymd(Date.parse(added + 'T00:00:00Z') + LIVE_DAYS * day);
export const expired = (added: string, now = Date.now()) => now > Date.parse(lastDay(added) + 'T23:59:59Z');
export const started = (added: string, now = Date.now()) => Date.parse(added + 'T00:00:00Z') <= now + day;
