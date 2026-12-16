// Half-globe of connected nodes with provider markers.
// Land dots: Natural Earth 1:110m (public domain), see src/lib/land.ts.
import { LAND_DOT_ROWS } from '../lib/land';

const TAU = 2 * Math.PI;
const RAD = Math.PI / 180;
type Point = { x: number; y: number; z: number };
type ScreenPoint = { x: number; y: number; depth: number };
type Edge = [number, number];

const sphere = (lat: number, lon: number): Point => ({
  x: Math.cos(lat * RAD) * Math.sin(lon * RAD), y: Math.sin(lat * RAD), z: Math.cos(lat * RAD) * Math.cos(lon * RAD),
});
const surface = (x: number, y: number): Point => ({ x, y, z: Math.sqrt(Math.max(0, 1 - x * x - y * y)) });

const LAND = LAND_DOT_ROWS.flatMap(([lat, ...lons]) => lons.map((lon) => sphere(lat, lon)));
const NODE_COUNT = 300;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const NODES = Array.from({ length: NODE_COUNT }, (_, i) => {
  const y = 1 - ((i + 0.5) * 2) / NODE_COUNT;
  const r = Math.sqrt(1 - y * y);
  return { x: r * Math.sin(i * GOLDEN), y, z: r * Math.cos(i * GOLDEN) };
});
const EDGES: Edge[] = NODES.flatMap((a, i) =>
  NODES.flatMap((b, j): Edge[] => (j > i && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < 0.061 ? [[i, j]] : [])),
);
const SITES = [
  [0.11, 0.82], [-0.45, 0.68], [0.49, 0.69], [-0.69, 0.46], [-0.11, 0.92], [0.69, 0.45], [-0.19, 0.56], [0.26, 0.54],
  [-0.6, 0.72], [0.42, 0.86], [0.86, 0.35], [-0.86, 0.33], [0.07, 0.68], [0.56, 0.37], [-0.35, 0.39], [0.04, 0.37],
] as const;
const FRONT = SITES.map(([x, y]) => surface(x, y));
// Phones: markers sit on the sphere itself (golden-angle spread over the upper hemisphere), so they travel round with it.
// Equal-area spread: height rises evenly with k, longitude turns by the golden angle each step.
const M_COUNT = 26;
const MOBILE = Array.from({ length: M_COUNT }, (_, k) => {
  const y = 0.08 + 0.86 * ((k + 0.5) / M_COUNT), r = Math.sqrt(1 - y * y), lon = k * GOLDEN;
  return { x: r * Math.sin(lon), y, z: r * Math.cos(lon) };
});
// Each logo links to its 2 nearest neighbours on the sphere (fixed web, so lines glide with the logos instead of re-wiring).
const M_EDGES: Edge[] = (() => {
  const seen = new Set<number>(), out: Edge[] = [];
  MOBILE.forEach((a, i) => MOBILE.map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 }))
    .filter((o) => o.j !== i).sort((p, q) => p.d - q.d).slice(0, 2).forEach(({ j }) => {
      const k = Math.min(i, j) * 64 + Math.max(i, j);
      if (!seen.has(k)) { seen.add(k); out.push([Math.min(i, j), Math.max(i, j)]); }
    }));
  return out;
})();

// stillfree palette: ink lines, green signals for "checked recently".
// Canvas can't read CSS variables, so pick the palette from the page theme on every draw.
let INK = '35, 33, 29';
let FREE = '#1f6f54';
function pickPalette() {
  const dark = document.documentElement.dataset.theme === 'dark';
  INK = dark ? '241, 238, 229' : '35, 33, 29';
  FREE = dark ? '#83d8ad' : '#1f6f54';
}

function seg(ctx: CanvasRenderingContext2D, a: ScreenPoint, b: ScreenPoint) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
function signal(ctx: CanvasRenderingContext2D, a: ScreenPoint, b: ScreenPoint, phase: number, bright: boolean) {
  const tail = Math.max(0, phase - 0.18);
  const x = a.x + (b.x - a.x) * phase, y = a.y + (b.y - a.y) * phase;
  const tx = a.x + (b.x - a.x) * tail, ty = a.y + (b.y - a.y) * tail;
  if (Math.hypot(x - tx, y - ty) < 0.1) return;
  const g = ctx.createLinearGradient(tx, ty, x, y);
  g.addColorStop(0, 'rgba(31, 111, 84, 0)');
  g.addColorStop(1, bright ? FREE : `rgba(${INK}, 0.45)`);
  ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
  ctx.strokeStyle = g; ctx.lineWidth = bright ? 2 : 1.1; ctx.stroke();
  ctx.beginPath(); ctx.fillStyle = bright ? FREE : `rgba(${INK}, 0.5)`;
  ctx.arc(x, y, bright ? 2.5 : 1.4, 0, TAU); ctx.fill();
}

export function mountGlobe(stage: HTMLElement) {
  const canvas = stage.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  const markers = [...stage.querySelectorAll<HTMLElement>('[data-marker]')];
  if (!ctx) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0, height = 0, frame = 0, inView = false, last = 0;
  let yaw = 0, target = 0, signalT = 0, driftT = 0, paused = false;
  let drag: { id: number; x: number; yaw: number } | null = null;

  function draw() {
    if (!ctx || !width || !height) return;
    pickPalette();
    const mobile = width < 640;
    const radius = mobile ? Math.min(width * 0.47, height - 34) : Math.max(height * 0.91, Math.min(width * 0.455, 890));
    // The canvas can be measured while its box is still tiny; nothing sensible fits, and a rim gradient needs radius > 19.
    if (radius < 40) return;
    const cx = width / 2, cy = mobile ? height - 4 : radius + 21;
    const angle = yaw + Math.sin(driftT * 0.00042) * 0.21;
    const s = Math.sin(angle), c = Math.cos(angle);
    const project = (p: Point): ScreenPoint => ({ x: cx + radius * (p.x * c - p.z * s), y: cy - radius * p.y, depth: p.x * s + p.z * c });
    const onScreen = (p: ScreenPoint) => p.depth > 0 && p.y < height + 20 && p.x > -30 && p.x < width + 30;

    ctx.clearRect(0, 0, width, height);
    const rim = ctx.createRadialGradient(cx, cy, radius - 19, cx, cy, radius + 5);
    rim.addColorStop(0, `rgba(${INK}, 0)`); rim.addColorStop(0.55, `rgba(${INK}, 0.05)`);
    rim.addColorStop(0.8, `rgba(${INK}, 0.16)`); rim.addColorStop(1, `rgba(${INK}, 0)`);
    ctx.beginPath(); ctx.arc(cx, cy, radius + 5, 0, TAU); ctx.fillStyle = rim; ctx.fill();

    const shade = ctx.createLinearGradient(0, cy - radius, 0, height);
    shade.addColorStop(0, `rgba(${INK}, 0.28)`); shade.addColorStop(0.65, `rgba(${INK}, 0.17)`); shade.addColorStop(1, `rgba(${INK}, 0.03)`);
    const tilt = Math.PI / 3.8, ct = Math.cos(tilt), st = Math.sin(tilt);
    ctx.beginPath();
    for (const p of LAND) {
      const q = project({ x: p.x, y: p.y * ct + p.z * st, z: p.z * ct - p.y * st });
      if (!onScreen(q)) continue;
      const r = 0.65 + q.depth * 0.65;
      ctx.moveTo(q.x + r, q.y); ctx.arc(q.x, q.y, r, 0, TAU);
    }
    ctx.fillStyle = shade; ctx.fill();

    const pts = NODES.map(project);
    const edges = EDGES.filter(([a, b]) => onScreen(pts[a]) && onScreen(pts[b]));
    ctx.beginPath(); for (const [a, b] of edges) seg(ctx, pts[a], pts[b]);
    ctx.strokeStyle = `rgba(${INK}, 0.14)`; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.beginPath();
    for (const p of pts) { if (!onScreen(p)) continue; ctx.moveTo(p.x + 1.4, p.y); ctx.arc(p.x, p.y, 1.4, 0, TAU); }
    ctx.fillStyle = `rgba(${INK}, 0.32)`; ctx.fill();

    const placed: { el: HTMLElement; p: ScreenPoint; i: number }[] = [];
    const sites = (mobile ? MOBILE : FRONT).slice(0, markers.length);
    // Nearest-to-front first, so the markers facing you win when two would overlap.
    const order = sites.map((site, i) => ({ i, p: project(site) }));
    if (mobile) order.sort((a, b) => b.p.depth - a.p.depth);
    for (let i = sites.length; i < markers.length; i++) markers[i].hidden = true;
    order.forEach(({ i, p }) => {
      const el = markers[i];
      const r = mobile ? 19 : 23;
      const ok = p.depth > 0.12 && p.x >= r && p.x <= width - r && p.y >= r && p.y <= height - r &&
        placed.every((o) => Math.hypot(p.x - o.p.x, p.y - o.p.y) > r * 2.1);
      el.hidden = !ok;
      if (!ok) return;
      el.style.translate = `${p.x}px ${p.y}px`;
      el.style.setProperty('--marker-scale', (0.78 + p.depth * 0.22).toFixed(3));
      if (mobile) el.style.opacity = Math.min(1, (p.depth - 0.12) / 0.3).toFixed(2); // fade in and out round the horizon
      else el.style.opacity = '';
      placed.push({ el, p, i });
    });

    const links: { a: ScreenPoint; b: ScreenPoint; fresh: boolean; key: number }[] = [];
    const seen = new Set<number>();
    const byIdx = new Map(placed.map((o) => [o.i, o]));
    if (mobile) for (const [a, b] of M_EDGES) {
      const A = byIdx.get(a), B = byIdx.get(b);
      if (A && B) links.push({ a: A.p, b: B.p, fresh: A.el.dataset.fresh === 'true' || B.el.dataset.fresh === 'true', key: a * 64 + b });
    }
    else placed.forEach(({ el, p }, i) => {
      placed.map((o, j) => ({ ...o, j, d: Math.hypot(o.p.x - p.x, o.p.y - p.y) }))
        .filter((o) => o.j !== i).sort((x, y) => x.d - y.d).slice(0, 2)
        .forEach((o) => {
          const key = Math.min(i, o.j) * 64 + Math.max(i, o.j);
          if (seen.has(key)) return;
          seen.add(key);
          links.push({ a: p, b: o.p, fresh: el.dataset.fresh === 'true' || o.el.dataset.fresh === 'true', key });
        });
    });
    ctx.beginPath(); for (const l of links) seg(ctx, l.a, l.b);
    ctx.strokeStyle = `rgba(${INK}, 0.3)`; ctx.lineWidth = 1; ctx.stroke();

    if (reduce.matches) return;
    for (const l of links) {
      const ph = (signalT / (1950 + (l.key % 7) * 140) + l.key * 0.193) % 1.7;
      if (ph < 1) signal(ctx, l.a, l.b, ph, l.fresh && l.key % 2 === 0);
    }
    edges.forEach(([a, b], i) => {
      if ((a * 13 + b * 7) % 23 !== 0) return;
      const ph = (signalT / 1600 + i * 0.27) % 2.8;
      if (ph < 1) signal(ctx, pts[a], pts[b], ph, false);
    });
  }

  function tick(t: number) {
    const dt = last ? Math.min(40, t - last) : 0;
    last = t; signalT += dt;
    if (!paused && !drag) driftT += dt;
    if (width < 640 && !paused && !drag) target += dt * 0.00018; // phones: a full turn in about 35 s
    if (!drag) yaw += (target - yaw) * 0.095;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame); last = 0; draw();
    if (inView && !reduce.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    width = r.width; height = r.height;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * d); canvas.height = Math.round(height * d);
    ctx!.setTransform(d, 0, 0, d, 0, 0);
    draw();
  }
  new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }).observe(canvas);
  reduce.addEventListener('change', sync);

  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const t = drag.yaw - (e.clientX - drag.x) * 0.0032;
    target = width < 640 ? t : Math.max(-0.88, Math.min(0.88, t));
    yaw = target; draw();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  for (const m of markers) {
    m.addEventListener('pointerenter', () => (paused = true));
    m.addEventListener('pointerleave', () => (paused = false));
    m.addEventListener('focus', () => (paused = true));
    m.addEventListener('blur', () => (paused = false));
  }
  resize();
}
