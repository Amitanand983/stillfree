// Every link in the data ends up in an href on the site, where a "javascript:" or "data:" address would run code.
// So any field named like a link (url, source, docs_url, date_source…) must be a plain https:// address.
const LINK_KEY = /(^|_)(url|source|href|link)$/;

export function unsafeLinks(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => unsafeLinks(v, `${path}/${i}`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) => {
    const at = `${path}/${key}`;
    if (typeof v === 'string' && LINK_KEY.test(key)) return v.startsWith('https://') ? [] : [`${at} must be an https:// link`];
    return unsafeLinks(v, at);
  });
}
