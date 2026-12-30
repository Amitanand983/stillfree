// Builds the stillfree logo kit in public/brand/: the "SF" mark (favicon and app icons too) and the
// "stillfree.dev" wordmark set in Host Grotesk, with the letters turned into vector shapes so no font is needed.
// Run: node scripts/build-brand.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { markPaths, MARK_COLOURS, MARK_SQUARE, MARK_WIDE } from '../src/lib/brand-mark.ts';

const require = createRequire(import.meta.url);
const fontDir = path.join(path.dirname(require.resolve('@fontsource/host-grotesk/package.json')), 'files');
const font = fs.readFileSync(path.join(fontDir, 'host-grotesk-latin-600-normal.woff'));
const OUT = 'public/brand';
fs.mkdirSync(OUT, { recursive: true });

// Site colours (src/styles/global.css).
const C = { sheet: '#fffefb', ink: '#23211d', muted: '#6b675f', paper: '#f6f5f1', mutedDark: '#a9a498' };
const TILE = '#0f3d2e'; // behind the mark on app icons

// The mark as a nested svg: `box` picks the crop (square for icons, wide beside the wordmark).
const mark = (x, y, w, h, colours, box = MARK_SQUARE) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${box}">${markPaths((t) => colours[t])}</svg>`;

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

// 1. Tab icon (public/favicon.svg): the bare mark, lighter when the browser is in dark mode.
const vars = (c) => Object.entries(c).map(([k, v]) => `--${k}:${v}`).join(';');
fs.writeFileSync('public/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_SQUARE}"><style>:root{${vars(MARK_COLOURS.light)}}` +
  `@media (prefers-color-scheme:dark){:root{${vars(MARK_COLOURS.dark)}}}</style>${markPaths((t) => `var(--${t})`)}</svg>\n`);

// 2. App icons: the mark on the deep green tile, rounded (transparent corners) or full bleed for sites that crop it.
const appIcon = (size, radius, inset) => {
  const m = size - inset * size * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
    `<rect width="${size}" height="${size}" rx="${radius * size}" fill="${TILE}"/>${mark(inset * size, inset * size, m, m, MARK_COLOURS.dark)}</svg>`;
};
const icon = appIcon(512, 0.22, 0.12);
const square = appIcon(512, 0, 0.18);
write('stillfree-icon.svg', icon);
write('stillfree-icon-square.svg', square);
for (const s of [1024, 512, 256]) png(`stillfree-icon-${s}.png`, icon, s);
png('stillfree-icon-square-1024.png', square, 1024);
png('stillfree-icon-square-400.png', square, 400);
// iOS rounds the corners itself.
fs.writeFileSync('public/apple-touch-icon.png', new Resvg(appIcon(180, 0, 0.14)).render().asPng());

// favicon.ico, for browsers that skip SVG icons: the tile, which reads on light and dark tabs, as 16 and 32px PNGs.
const small = [16, 32].map((s) => ({ s, data: new Resvg(appIcon(512, 0.2, 0.06), { fitTo: { mode: 'width', value: s } }).render().asPng() }));
const head = Buffer.alloc(6 + 16 * small.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(small.length, 4);
let offset = head.length;
small.forEach(({ s, data }, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(s, at); head.writeUInt8(s, at + 1);
  head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(data.length, at + 8); head.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
fs.writeFileSync('public/favicon.ico', Buffer.concat([head, ...small.map((i) => i.data)]));

// 3. Horizontal logo: mark + wordmark, mark as tall as the wordmark's x-to-cap span plus a little.
async function lockup(name, textMain, textDev, bg, colours) {
  const wm = await wordmark(textMain, textDev);
  const T = Math.round(wm.h * 0.9);            // mark height
  const M = Math.round(T * (56 / 39));         // and its width
  const gap = Math.round(T * 0.4);
  const pad = bg ? Math.round(T * 0.6) : 0;    // clear space only on the versions with a background
  const W = Math.ceil(pad * 2 + M + gap + wm.w), H = Math.ceil(pad * 2 + wm.h);
  const ty = pad - wm.minY;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    (bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : '') +
    mark(pad, pad + (wm.h - T) / 2, M, T, colours, MARK_WIDE) + `<g transform="translate(${pad + M + gap - wm.minX} ${ty})">${wm.body}</g></svg>`;
  write(`${name}.svg`, svg);
  png(`${name}.png`, svg, 1600);
  return { W, H };
}
await lockup('stillfree-logo', C.ink, C.muted, null, MARK_COLOURS.light);   // for light backgrounds, transparent
await lockup('stillfree-logo-white', C.sheet, C.mutedDark, null, MARK_COLOURS.dark);  // for dark backgrounds, transparent
await lockup('stillfree-logo-on-paper', C.ink, C.muted, C.paper, MARK_COLOURS.light);  // with the site's background and clear space

// 4. Wordmark alone.
const wm = await wordmark(C.ink, C.muted);
const wsvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(wm.w)} ${Math.ceil(wm.h)}" width="${Math.ceil(wm.w)}" height="${Math.ceil(wm.h)}"><g transform="translate(${-wm.minX} ${-wm.minY})">${wm.body}</g></svg>`;
write('stillfree-wordmark.svg', wsvg);
png('stillfree-wordmark.png', wsvg, 1600);

console.log(fs.readdirSync(OUT).map((f) => `${f} ${fs.statSync(path.join(OUT, f)).size}`).join('\n'));
