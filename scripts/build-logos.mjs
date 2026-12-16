// Writes brand logos to public/logos, then shrinks them and rewrites the id -> URL map (src/lib/logos.json).
// Source 1: simple-icons (CC0 set of brand marks), coloured with the brand hex.
// Source 2: files already in public/logos (site icons fetched once from each provider's own site).
import fs from 'node:fs';
import * as si from 'simple-icons';

const SLUGS = JSON.parse(fs.readFileSync('scripts/logo-slugs.json', 'utf8'));
const bySlug = Object.fromEntries(Object.values(si).filter((i) => i && i.slug).map((i) => [i.slug, i]));
const lum = (hex) => { const n = parseInt(hex, 16); const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255]; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
for (const [id, slug] of Object.entries(SLUGS)) {
  const icon = bySlug[slug];
  if (!icon) { console.warn('no icon', slug); continue; }
  const fill = lum(icon.hex) > 0.82 ? '23211d' : icon.hex;
  fs.writeFileSync(`public/logos/${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>${icon.title}</title><path fill="#${fill}" d="${icon.path}"/></svg>\n`);
}
await import('./optimize-logos.mjs');
await import('./logo-map.mjs');
