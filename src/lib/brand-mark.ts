// The stillfree mark: "SF" built from blocks, in a 64-unit box. One copy of the shapes for the header and
// footer (components/BrandMark.astro), share cards (og.ts) and the icon files (scripts/build-brand.mjs).
export type Tone = 'a' | 'b' | 'c'; // a: main blocks, b: middle blocks, c: the f's bar

export const MARK: [Tone, string][] = [
  ['a', 'M4 25.5A13 13 0 0 1 17 12.5V25.5Z'],
  ['a', 'M17 12.5h13v13h-13Z'],
  ['b', 'M4 25.5H17V38.5A13 13 0 0 1 4 25.5Z'],
  ['b', 'M17 25.5A13 13 0 0 1 30 38.5H17Z'],
  ['a', 'M4 38.5h13v13h-13Z'],
  ['a', 'M17 38.5H30A13 13 0 0 1 17 51.5Z'],
  ['a', 'M34 25.5A13 13 0 0 1 47 12.5V25.5Z'],
  ['a', 'M47 12.5h13v13h-13Z'],
  ['b', 'M34 25.5h13v13h-13Z'],
  ['c', 'M47 27.5h6.5a4.5 4.5 0 0 1 0 9h-6.5z'],
  ['a', 'M34 38.5h13v13h-13Z'],
];

export const MARK_COLOURS = {
  light: { a: '#1d6b4f', b: '#0f3d2e', c: '#35a878' },
  dark: { a: '#6fdca8', b: '#35a878', c: '#c9f5df' },
};

// The letters fill x 4-60 and y 12.5-51.5 of the box: a tight crop, and a square one for icons.
export const MARK_WIDE = '4 12.5 56 39';
export const MARK_SQUARE = '4 4 56 56';

// Blocks share edges, so each is stroked in its own colour to hide hairline seams. The bar stands alone.
export const markPaths = (fill: (tone: Tone) => string) =>
  MARK.map(([t, d]) => `<path d="${d}" fill="${fill(t)}"` + (t === 'c' ? '/>' : ` stroke="${fill(t)}" stroke-width=".25"/>`)).join('');
