// Builds the stillfree logo kit in public/brand/: the check-mark tile (same mark as favicon.svg) and the
// "stillfree.dev" wordmark set in Host Grotesk, with the letters turned into vector shapes so no font is needed.
// Run: node scripts/build-brand.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const require = createRequire(import.meta.url);
const fontDir = path.join(path.dirname(require.resolve('@fontsource/host-grotesk/package.json')), 'files');
const font = fs.readFileSync(path.join(fontDir, 'host-grotesk-latin-600-normal.woff'));
const OUT = 'public/brand';
fs.mkdirSync(OUT, { recursive: true });

// Site colours (src/styles/global.css).
const C = { green: '#1f6f54', sheet: '#fffefb', ink: '#23211d', muted: '#6b675f', paper: '#f6f5f1', mutedDark: '#a9a498' };

// The mark, in a 32-unit box: rounded green tile, white check (favicon.svg).
const tile = (x, y, s, { round = true } = {}) =>
  `<g transform="translate(${x} ${y}) scale(${s / 32})"><rect width="32" height="32" rx="${round ? 9 : 0}" fill="${C.green}"/>` +
  `<path d="M9 16.5l4.5 4.5L23 11" fill="none" stroke="${C.sheet}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g>`;

// Wordmark as paths. Satori lays out the text; we keep its glyph paths and measure their extent.
const FS = 200;
async function wordmark(main, dev) {
  const svg = await satori(
    { type: 'div', props: { style: { display: 'flex', fontFamily: 'Host Grotesk', fontWeight: 600, fontSize: FS, letterSpacing: -0.02 * FS, lineHeight: 1 },
      children: [{ type: 'span', props: { style: { color: main }, children: 'stillfree' } }, { type: 'span', props: { style: { color: dev }, children: '.dev' } }] } },
    { width: 2000, height: 300, fonts: [{ name: 'Host Grotesk', data: font, weight: 600, style: 'normal' }] },
  );
  const paths = [...svg.matchAll(/<path[^>]*\/>/g)].map((m) => m[0]);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of paths) {
    const d = p.match(/ d="([^"]+)"/)[1];
    const n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) { minX = Math.min(minX, n[i]); maxX = Math.max(maxX, n[i]); minY = Math.min(minY, n[i + 1]); maxY = Math.max(maxY, n[i + 1]); }
  }
  // Cap height and baseline from the "l" and "t" letters' extent: use the whole bbox (no descenders in this word).
  return { body: paths.join(''), minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

const write = (name, svg) => fs.writeFileSync(path.join(OUT, name), svg);
const png = (name, svg, width) => fs.writeFileSync(path.join(OUT, name), new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng());

// 1. Icon: rounded tile (transparent corners) and a full-bleed square (for sites that crop to a circle).
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${tile(0, 0, 512)}</svg>`;
// Full bleed: green to the edges, check a little smaller so a circle crop keeps clear space around it.
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" fill="${C.green}"/>` +
  `<g transform="translate(256 256) scale(14) translate(-16 -16)"><path d="M9 16.5l4.5 4.5L23 11" fill="none" stroke="${C.sheet}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
write('stillfree-icon.svg', icon);
write('stillfree-icon-square.svg', square);
for (const s of [1024, 512, 256]) png(`stillfree-icon-${s}.png`, icon, s);
png('stillfree-icon-square-1024.png', square, 1024);
png('stillfree-icon-square-400.png', square, 400);

// 2. Horizontal logo: tile + wordmark, tile as tall as the wordmark's x-to-cap span plus a little.
async function lockup(name, textMain, textDev, bg) {
  const wm = await wordmark(textMain, textDev);
  const T = Math.round(wm.h * 1.08);          // tile size
  const gap = Math.round(T * 0.32);
  const pad = bg ? Math.round(T * 0.5) : 0;    // clear space only on the versions with a background
  const W = Math.ceil(pad * 2 + T + gap + wm.w), H = Math.ceil(pad * 2 + T);
  const ty = pad + (T - wm.h) / 2 - wm.minY;  // centre the word on the tile
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    (bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : '') +
    tile(pad, pad, T) + `<g transform="translate(${pad + T + gap - wm.minX} ${ty})">${wm.body}</g></svg>`;
  write(`${name}.svg`, svg);
  png(`${name}.png`, svg, 1600);
  return { W, H };
}
await lockup('stillfree-logo', C.ink, C.muted, null);              // for light backgrounds, transparent
await lockup('stillfree-logo-white', C.sheet, C.mutedDark, null);  // for dark backgrounds, transparent
await lockup('stillfree-logo-on-paper', C.ink, C.muted, C.paper);  // with the site's background and clear space

// 3. Wordmark alone.
const wm = await wordmark(C.ink, C.muted);
const wsvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(wm.w)} ${Math.ceil(wm.h)}" width="${Math.ceil(wm.w)}" height="${Math.ceil(wm.h)}"><g transform="translate(${-wm.minX} ${-wm.minY})">${wm.body}</g></svg>`;
write('stillfree-wordmark.svg', wsvg);
png('stillfree-wordmark.png', wsvg, 1600);

console.log(fs.readdirSync(OUT).map((f) => `${f} ${fs.statSync(path.join(OUT, f)).size}`).join('\n'));
