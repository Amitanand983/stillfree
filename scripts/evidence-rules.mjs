// Comparisons operate on complete fact/row values, not their position in a file.
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  return value;
};
const key = value => JSON.stringify(canonical(value));
export function changedRows(now, before) {
  const counts = new Map();
  for (const item of before) counts.set(key(item), (counts.get(key(item)) || 0) + 1);
  return now.filter(item => {
    const k = key(item), n = counts.get(k) || 0;
    if (n) { counts.set(k, n - 1); return false; }
    return true;
  });
}
export const changedFacts = changedRows;
export function entryFacts(e) {
  const facts = (e.limits || []).map(f => ({ what: f.what, quote: f.quote, source: f.source, value: f }));
  for (const [what, value] of Object.entries({ card: e.signup?.card_required, phone: e.signup?.phone_required, regions: e.regions?.restricted, ends: e.ends }))
    if (value?.quote) facts.push({ what, quote: value.quote, source: value.source, value });
  if (e.snippet?.base_url_quote) facts.push({ what: 'base url', quote: e.snippet.base_url_quote, source: e.snippet.base_url_source, value: { quote: e.snippet.base_url_quote, source: e.snippet.base_url_source, url: e.snippet.base_url } });
  return facts;
}
function day(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return NaN;
  const n = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === date ? n : NaN;
}
export function recent(date, today = new Date().toISOString().slice(0, 10)) {
  const age = day(today) - day(date);
  return age >= 0 && age <= 7 * 86400000;
}
export function staleBrowser(items, getDate, today = new Date().toISOString().slice(0, 10)) {
  return items.filter(b => day(today) - day(getDate(b.file)) > 7 * 86400000)
    .sort((a, b) => a.file.localeCompare(b.file) || a.what.localeCompare(b.what));
}
