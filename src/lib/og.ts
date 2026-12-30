// Share images (Open Graph / X cards), 1200x630, drawn at build time by src/pages/og/[...slug].png.ts.
// Layout: the message on the left, a tinted panel on the right that carries the site's own visuals
// (the category drawing, or a field of provider logos). On X the card shows only the image and the
// domain, so the image itself has to say what the page is.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import Illustration from '../components/Illustration.astro';
import { headline, ENTRIES, LIVE, LATEST, CHANGE_RECORDS, byCategory, formatDate, host, logoFaces, FREE_TYPE, cardLabel, type Entry } from './data';
import logos from './logos.json';
import { markPaths, MARK_COLOURS, MARK_WIDE } from './brand-mark';
import { STACKS } from './stacks';
import { spotlight } from './spotlight';
import { SEO_PAGES } from './seo-pages';

const require = createRequire(import.meta.url);
const fontDir = path.join(path.dirname(require.resolve('@fontsource/host-grotesk/package.json')), 'files');
const font = (w: number) => fs.readFileSync(path.join(fontDir, `host-grotesk-latin-${w}-normal.woff`));
const FONTS = [
  { name: 'Host Grotesk', data: font(400), weight: 400 as const, style: 'normal' as const },
  { name: 'Host Grotesk', data: font(600), weight: 600 as const, style: 'normal' as const },
  { name: 'Host Grotesk', data: font(700), weight: 700 as const, style: 'normal' as const },
];

const C = { paper: '#f6f5f1', sheet: '#fffefb', ink: '#23211d', muted: '#6b675f', line: '#e2dfd6', green: '#1f6f54', soft: '#e3efe8' };
// Same rotation as the homepage category panels (src/components/Categories.astro).
const TINTS = ['#e3efe8', '#f5eecb', '#e2eaf1', '#f3e3dc', '#e9e4f1'];
const tintFor = (cat: string) => TINTS[Math.max(0, LIVE.findIndex((c) => c.id === cat)) % TINTS.length];

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): Node => ({
  type,
  props: { style: { display: 'flex', ...style }, children, ...extra },
});
const img = (src: string, w: number, hgt = w) => ({ type: 'img', props: { src, width: w, height: hgt, style: { width: w, height: hgt, objectFit: 'contain' } } }) as Node;

// Cut at a word boundary, so values never end mid-word.
export const trunc = (s: string, n: number) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const at = cut.lastIndexOf(' ');
  return (at > n * 0.5 ? cut.slice(0, at) : cut).replace(/[\s,;:.(]+$/, '') + '…';
};

const mime: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png' };
function logoUri(id: string): string | null {
  const rel = (logos as Record<string, string>)[id];
  if (!rel) return null;
  const file = path.join(process.cwd(), 'public', rel.split('?')[0]);
  if (!fs.existsSync(file)) return null;
  const type = mime[path.extname(file).toLowerCase()];
  return type ? `data:${type};base64,${fs.readFileSync(file).toString('base64')}` : null;
}
const tile = (uri: string, size: number) =>
  h('div', { width: size, height: size, alignItems: 'center', justifyContent: 'center', background: '#fff', border: `2px solid ${C.line}`, borderRadius: size * 0.28, boxShadow: '0 10px 24px -14px rgba(35,33,29,0.45)' }, [img(uri, Math.round(size * 0.6))]);

// The category drawing from the site, rendered once per category and inlined as an SVG image.
let container: AstroContainer | undefined;
const drawings = new Map<string, string>();
async function drawing(cat: string): Promise<string> {
  if (drawings.has(cat)) return drawings.get(cat)!;
  container ??= await AstroContainer.create();
  const html = await container.renderToString(Illustration, { props: { id: cat } });
  const svg = (html.match(/<svg[\s\S]*<\/svg>/)?.[0] ?? '<svg viewBox="0 0 160 100"></svg>')
    .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"')
    .replace(/<!--[\s\S]*?-->/g, '')
    // Astro's data-astro-* attributes have no values, which is not valid SVG.
    .replace(/\s+data-astro-[\w-]+(="[^"]*")?/g, '')
    .replace(/<\/svg>$/, `<style>
      .s { stroke: ${C.ink}; stroke-opacity: 0.7; stroke-width: 1.6; }
      rect.s, circle.s, ellipse.s { fill: ${C.sheet}; }
      .ground { fill: ${C.ink}; fill-opacity: 0.08; }
      .halo { fill: ${C.sheet}; fill-opacity: 0.6; }
      .sg { stroke: ${C.green}; stroke-width: 2.4; }
      .g { fill: ${C.soft}; stroke: ${C.green}; stroke-width: 1.6; }
      .w { stroke: ${C.green}; stroke-width: 2.4; }
      .fi { fill: ${C.ink}; fill-opacity: 0.55; }
      .gf, .wf { fill: ${C.green}; }
    </style></svg>`);
  const uri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  drawings.set(cat, uri);
  return uri;
}

// The site's wordmark, as in the header: "stillfree" with a quieter ".dev".
const MARK_URI = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_WIDE}" width="560" height="390">${markPaths((t) => MARK_COLOURS.light[t])}</svg>`).toString('base64')}`;
const wordmark = () =>
  h('div', { alignItems: 'center', gap: 12, fontSize: 30, fontWeight: 600, letterSpacing: -0.6 }, [
    img(MARK_URI, 40, 28),
    h('div', {}, ['stillfree', h('span', { color: C.muted }, '.dev')]),
  ]);

const pill = (text: string, dark = false) =>
  h('div', { alignItems: 'center', padding: '8px 18px', borderRadius: 999, fontSize: 22, fontWeight: 600, background: dark ? C.ink : C.sheet, color: dark ? C.sheet : C.ink, border: dark ? 'none' : `2px solid ${C.line}` }, text);

// Left column + right panel. The panel gets a soft tint, the site's dot grid and a light centre.
function layout(left: Node[], panel: Node[], tint: string, panelWidth = 470): Node {
  return h('div', { width: 1200, height: 630, background: C.paper, fontFamily: 'Host Grotesk', color: C.ink }, [
    h('div', { flex: 1, flexDirection: 'column', padding: '56px 56px 52px 64px', minWidth: 0 }, left),
    h('div', {
      width: panelWidth, height: 630, position: 'relative', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      borderLeft: `2px solid ${C.line}`,
      backgroundColor: tint,
      backgroundImage: `radial-gradient(circle at 50% 46%, ${C.sheet} 0%, rgba(255,254,251,0) 62%), radial-gradient(circle, rgba(35,33,29,0.10) 1.6px, rgba(0,0,0,0) 1.8px)`,
      backgroundSize: `${panelWidth}px 630px, 22px 22px`,
    }, panel),
  ]);
}

// Names lose a trailing note in brackets on the card, e.g. "Firebase Authentication (incl. …)".
const short = (name: string) => name.replace(/\s*\([^)]*\)$/, '');

const spacer = () => h('div', { flex: 1 }, '');

// The billboard's offers as a fanned hand of mini banners: what's free right now, from checked data.
const KIND_TINT: Record<string, string> = { ends: '#f3dccf', new: '#d7eadf', value: '#f3e7b3', sponsored: '#e6e2d8' };
const TILT = [-4, 3, 2.5, -3];
// The card font has no ₹, so draw it: two bars, the bowl and the leg, in the value's colour and weight.
const rupee = (height: number) => img(`data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 48" width="${Math.round(height * 34 / 48)}" height="${height}"><path d="M3 4.5H31M3 15H31M3 4.5H12C21 4.5 25.5 9 25.5 15.5S21 26.5 12 26.5H5L27 45" fill="none" stroke="${C.green}" stroke-width="6.2" stroke-linejoin="round"/></svg>`,
).toString('base64')}`, Math.round(height * 34 / 48), height);
const money = (v: string, size: number) =>
  v.startsWith('₹')
    ? h('div', { alignItems: 'flex-end', gap: 2 }, [h('div', { paddingBottom: Math.round(size * 0.1) }, [rupee(Math.round(size * 0.72))]), h('div', {}, v.slice(1))])
    : h('div', {}, v);
function offerHand(): Node | null {
  const spots = spotlight().slice(0, 4);
  if (spots.length < 2) return null;
  const cards = spots.map((s, i) => {
    const uri = logoUri(s.e.id);
    return h('div', {
      width: 248, height: 252, boxSizing: 'border-box', transform: `rotate(${TILT[i]}deg)`,
      flexDirection: 'column', padding: '20px 20px 18px', borderRadius: 24,
      backgroundColor: C.sheet, border: `2px solid ${C.line}`,
      backgroundImage: `radial-gradient(circle at 100% 0%, ${KIND_TINT[s.kind]} 0%, rgba(255,254,251,0) 75%)`,
      boxShadow: '0 22px 40px -22px rgba(35,33,29,0.55)',
    }, [
      h('div', { alignItems: 'center', gap: 10 }, [
        uri ? tile(uri, 40) : h('div', {}, ''),
        h('div', { fontSize: 21, fontWeight: 600 }, short(s.e.name)),
      ]),
      spacer(),
      h('div', { fontSize: 56, fontWeight: 700, letterSpacing: -2, color: C.green, lineHeight: 1 }, [money(s.big, 56)]),
      h('div', { marginTop: 8, fontSize: 18, color: C.muted, lineHeight: 1.25 }, trunc(s.unit.replace(/^in /, ''), 40)),
    ]);
  });
  return h('div', {
    width: 560, height: 630, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28,
    borderLeft: `2px solid ${C.line}`,
    backgroundColor: '#eef3ec',
    backgroundImage: `radial-gradient(circle at 50% 50%, ${C.sheet} 0%, rgba(255,254,251,0) 62%), radial-gradient(circle, rgba(35,33,29,0.10) 1.6px, rgba(0,0,0,0) 1.8px)`,
    backgroundSize: '560px 630px, 22px 22px',
  }, [0, 2].filter((r) => cards[r]).map((r) => h('div', { gap: 28 }, cards.slice(r, r + 2))));
}

function homeTree(title = 'Is it still free?', sub = `${ENTRIES.length} free tiers, credits and open tools for developers. Every limit quoted from the provider’s own page.`, offers = false): Node {
  const hand = offers ? offerHand() : null;
  // Otherwise: a field of real provider logos, offset like the hero on the homepage, fading at the edges.
  const faces = logoFaces(40).map((e) => logoUri(e.id)).filter((u): u is string => !!u);
  const rows = [0, 1, 2, 3, 4].map((r) => faces.slice(r * 5, r * 5 + 5));
  const field = h('div', { position: 'absolute', top: -24, left: -40, flexDirection: 'column', gap: 22 },
    rows.map((row, r) => h('div', { gap: 22, marginLeft: r % 2 ? 58 : 0 }, row.map((u) => tile(u, 96)))));
  const fade = h('div', { position: 'absolute', top: 0, left: 0, width: 520, height: 630, backgroundImage: `linear-gradient(90deg, ${C.paper} 0%, rgba(246,245,241,0) 30%, rgba(246,245,241,0) 80%, ${C.paper} 100%)` }, '');
  const fadeV = h('div', { position: 'absolute', top: 0, left: 0, width: 520, height: 630, backgroundImage: `linear-gradient(180deg, ${C.paper} 0%, rgba(246,245,241,0) 18%, rgba(246,245,241,0) 82%, ${C.paper} 100%)` }, '');
  return h('div', { width: 1200, height: 630, background: C.paper, fontFamily: 'Host Grotesk', color: C.ink }, [
    h('div', { width: hand ? 640 : 680, flexDirection: 'column', padding: '56px 0 52px 64px' }, [
      wordmark(),
      spacer(),
      h('div', { fontSize: title.length > 22 ? 76 : 96, fontWeight: 700, letterSpacing: -4, lineHeight: 1.0 }, title),
      h('div', { marginTop: 26, fontSize: 31, lineHeight: 1.35, color: C.muted, maxWidth: hand ? 540 : 580 }, sub),
      spacer(),
      h('div', { gap: 12 }, [pill(`${LIVE.length} categories`), pill(`Checked ${formatDate(LATEST)}`)]),
    ]),
    hand ?? h('div', { width: 520, height: 630, position: 'relative', overflow: 'hidden' }, [field, fade, fadeV]),
  ]);
}

async function categoryTree(id: string): Promise<Node> {
  const cat = LIVE.find((c) => c.id === id)!;
  const list = byCategory(id);
  const uris = list.map((e) => logoUri(e.id)).filter((u): u is string => !!u).slice(0, 6);
  const last = list.map((e) => e.last_verified).sort().at(-1)!;
  return layout([
    wordmark(),
    spacer(),
    h('div', { fontSize: 24, fontWeight: 600, color: C.green, marginBottom: 12 }, `${list.length} ${list.length === 1 ? 'entry' : 'entries'}`),
    h('div', { fontSize: cat.title.length > 20 ? 68 : 84, fontWeight: 700, letterSpacing: -3, lineHeight: 1.02 }, trunc(cat.title, 40)),
    h('div', { marginTop: 22, fontSize: 28, lineHeight: 1.35, color: C.muted }, trunc(`${cat.blurb}. Every limit quoted from the provider’s own page.`, 120)),
    spacer(),
    h('div', { gap: 14 }, uris.map((u) => tile(u, 72))),
  ], [
    img(await drawing(id), 430, 269),
    h('div', { position: 'absolute', bottom: 44 }, [pill(`Checked ${formatDate(last)}`, true)]),
  ], tintFor(id));
}

async function entryTree(e: Entry): Promise<Node> {
  const h0 = headline(e);
  // A long value keeps its first clause on the card ("0 to 50,000 MAU at $0.00 (Free); Tier 1 …").
  const lim = h0 && h0.value.length > 30 && h0.value.includes(';') ? { ...h0, value: h0.value.split(';')[0] } : h0;
  const uri = logoUri(e.id);
  const cat = LIVE.find((c) => c.id === e.category)!;
  return layout([
    wordmark(),
    spacer(),
    h('div', { alignItems: 'center', gap: 22 }, [
      ...(uri ? [tile(uri, 92)] : []),
      h('div', { flexDirection: 'column', minWidth: 0 }, [
        h('div', { fontSize: short(e.name).length > 20 ? 50 : 62, fontWeight: 700, letterSpacing: -2, lineHeight: 1.04 }, trunc(short(e.name), 34)),
        h('div', { marginTop: 6, fontSize: 24, color: C.muted }, cat.title),
      ]),
    ]),
    ...(lim
      ? [
          h('div', { marginTop: 40, fontSize: 25, color: C.muted }, trunc(lim.what, 56)),
          h('div', { marginTop: 2, fontSize: lim.value.length > 30 ? 42 : lim.value.length > 20 ? 52 : 66, fontWeight: 700, letterSpacing: -2, color: C.green, lineHeight: 1.08 }, trunc(lim.value, 60)),
          h('div', { marginTop: 18 }, [
            h('div', { borderLeft: `2px solid ${C.green}`, paddingLeft: 14, fontSize: 23, lineHeight: 1.35, color: C.ink }, `“${trunc(lim.quote, 90)}”`),
          ]),
        ]
      : [h('div', { marginTop: 32, fontSize: 32, lineHeight: 1.35, color: C.muted }, trunc(e.summary, 120))]),
    spacer(),
    h('div', { fontSize: 22, color: C.muted }, `Quoted from ${host(e.url)}, checked ${formatDate(e.last_verified)}`),
  ], [
    img(await drawing(e.category), 400, 250),
    h('div', { position: 'absolute', bottom: 44, gap: 10 }, [pill(FREE_TYPE[e.free_type], true), ...(e.signup.card_required.value === false ? [pill(cardLabel(e))] : [])]),
  ], tintFor(e.category));
}

function stackTree(id: string): Node {
  const st = STACKS.find((x) => x.id === id)!;
  const rows = st.parts.slice(0, 5);
  return layout([
    wordmark(),
    spacer(),
    h('div', { fontSize: 24, fontWeight: 600, color: C.green, marginBottom: 12 }, 'Free stack'),
    h('div', { fontSize: st.title.length > 22 ? 64 : 80, fontWeight: 700, letterSpacing: -3, lineHeight: 1.02 }, trunc(st.title, 40)),
    h('div', { marginTop: 22, fontSize: 28, lineHeight: 1.35, color: C.muted }, trunc(st.summary, 110)),
    spacer(),
    h('div', { fontSize: 22, color: C.muted }, `Every part checked since ${formatDate(st.checked)}`),
  ], [
    h('div', { flexDirection: 'column', gap: 14, width: 380 }, rows.map((p) => {
      const u = logoUri(p.e.id);
      return h('div', { alignItems: 'center', gap: 16, background: C.sheet, border: `2px solid ${C.line}`, borderRadius: 18, padding: '12px 16px', boxShadow: '0 10px 24px -16px rgba(35,33,29,0.45)' }, [
        u ? img(u, 40) : h('div', { width: 40, height: 40 }, ''),
        h('div', { flexDirection: 'column', minWidth: 0 }, [
          h('div', { fontSize: 18, color: C.muted }, trunc(p.role, 34)),
          h('div', { fontSize: 25, fontWeight: 600 }, trunc(p.e.name, 24)),
        ]),
      ]);
    })),
  ], TINTS[0]);
}

// Pages without their own data: same layout as the homepage card, their own headline.
export const PAGES: Record<string, { title: string; sub: string }> = {
  compare: { title: 'Compare free tiers', sub: 'Pick up to three free developer tools and compare their limits, sign-up rules and sources side by side.' },
  about: { title: 'About stillfree', sub: 'Who runs it, how entries are checked, and why nothing is paid placement.' },
  contribute: { title: 'Help keep it true', sub: 'Suggest a free developer resource or report one that changed.' },
  'no-longer-free': { title: 'No longer free', sub: 'Free tiers that were shut down or cut, with the provider’s own words, the date, and checked free alternatives.' },
  stacks: { title: 'Free stacks', sub: 'Whole apps built on free tiers: which services to combine, with every limit quoted.' },
  fit: { title: 'Will it fit?', sub: 'Enter what your project needs and see which free tiers cover it, and the first limit you would hit.' },
  shortlists: { title: 'Shortlists', sub: 'No card needed, ongoing free tiers, run it yourself, credits and student offers.' },
  changes: { title: 'What changed', sub: 'Confirmed changes to free developer tools, with the provider’s own words.' },
};

// SEO cards deliberately contain only text and simple shapes, not logos or illustrations.
function seoTree(key: string): Node {
  const page = SEO_PAGES.find((p) => p.slug === key)!;
  return h('div', { width: 1200, height: 630, padding: '64px 72px', flexDirection: 'column', background: C.paper, fontFamily: 'Host Grotesk', color: C.ink }, [
    wordmark(),
    spacer(),
    h('div', { fontSize: 24, color: C.green, fontWeight: 600, marginBottom: 18 }, page.kind === 'alternatives' ? 'Free alternatives' : 'Compare free tiers'),
    h('div', { fontSize: page.title.length > 45 ? 58 : 72, fontWeight: 700, letterSpacing: -2, lineHeight: 1.08 }, trunc(page.title, 90)),
    h('div', { marginTop: 24, fontSize: 29, lineHeight: 1.35, color: C.muted, maxWidth: 980 }, trunc(page.description, 160)),
    spacer(),
    h('div', { fontSize: 22, color: C.muted }, `Latest check: ${formatDate(page.lastmod)}`),
  ]);
}

export async function renderOg(kind: 'home' | 'page' | 'category' | 'entry' | 'stack' | 'change' | 'seo', key?: string): Promise<Uint8Array> {
  const change = kind === 'change' ? CHANGE_RECORDS.find(c => c.id === key)! : undefined;
  const tree =
    kind === 'home' ? homeTree(undefined, undefined, true)
    : kind === 'page' ? homeTree(PAGES[key!].title, PAGES[key!].sub)
    : kind === 'category' ? await categoryTree(key!)
    : kind === 'stack' ? stackTree(key!)
    : kind === 'change' ? homeTree(trunc(`${change!.provider}: ${change!.fact}`, 40), trunc(`${change!.new.value} · Recorded ${formatDate(change!.date)}`, 120))
    : kind === 'seo' ? seoTree(key!)
    : await entryTree(ENTRIES.find((e) => `${e.category}/${e.id}` === key)!);
  const svg = await satori(tree as never, { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

export function ogPaths() {
  return [
    { slug: 'index', kind: 'home' as const, key: undefined as string | undefined },
    ...Object.keys(PAGES).map((p) => ({ slug: `pages/${p}`, kind: 'page' as const, key: p })),
    ...LIVE.map((c) => ({ slug: c.id, kind: 'category' as const, key: c.id })),
    ...ENTRIES.map((e) => ({ slug: `${e.category}/${e.id}`, kind: 'entry' as const, key: `${e.category}/${e.id}` })),
    ...STACKS.map((st) => ({ slug: `stacks/${st.id}`, kind: 'stack' as const, key: st.id })),
    ...CHANGE_RECORDS.map((c) => ({ slug: `changes/${c.id}`, kind: 'change' as const, key: c.id })),
    ...SEO_PAGES.map((p) => ({ slug: p.slug, kind: 'seo' as const, key: p.slug })),
  ];
}
