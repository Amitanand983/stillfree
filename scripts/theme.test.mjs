import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('early initialization respects an explicit choice over the system', () => {
  const html = { dataset: {} };
  runInNewContext(read('src/scripts/theme-init.js'), { document: { documentElement: html }, localStorage: { getItem: () => 'light' }, matchMedia: () => ({ matches: true }) });
  assert.equal(html.dataset.theme, 'light');
});

test('a first visit is light even when the device is dark', () => {
  for (const [saved, want] of [[null, 'light'], ['junk', 'light'], ['dark', 'dark'], ['system', 'dark']]) {
    const html = { dataset: {} };
    runInNewContext(read('src/scripts/theme-init.js'), { document: { documentElement: html }, localStorage: { getItem: () => saved }, matchMedia: () => ({ matches: true }) });
    assert.equal(html.dataset.theme, want, String(saved));
  }
});

test('system choice follows system changes and explicit choices persist', async () => {
  const { setupTheme } = await import('../src/scripts/theme-control.js');
  const listeners = {};
  const media = { matches: false, addEventListener: (_, fn) => { listeners.system = fn; } };
  const inputs = ['system', 'light', 'dark'].map(value => ({ value, checked: false }));
  const select = { querySelectorAll: () => inputs, addEventListener: (_, fn) => { listeners.select = fn; } };
  const pick = value => listeners.select({ target: { value } });
  const checked = () => inputs.find(i => i.checked)?.value;
  const html = { dataset: {} }, saved = new Map();
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) };
  setupTheme(html, select, media, storage);
  assert.equal(checked(), 'light');
  pick('system'); assert.equal(saved.get('sf-theme'), 'system');
  media.matches = true; listeners.system(); assert.equal(html.dataset.theme, 'dark');
  pick('light'); assert.equal(saved.get('sf-theme'), 'light');
  listeners.system(); assert.equal(html.dataset.theme, 'light');
  pick('system'); assert.equal(saved.get('sf-theme'), 'system'); assert.equal(html.dataset.theme, 'dark');
});

test('actual light and dark semantic palettes provide readable contrast', () => {
  const css = read('src/styles/theme.css');
  const base = read('src/styles/global.css').match(/@theme\s*\{([^}]+)\}/s)[1];
  const vars = text => Object.fromEntries([...text.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6}|var\(--[\w-]+\))/gi)].map(m => [m[1], m[2]]));
  const luminance = hex => {
    assert.match(hex ?? '', /^#[0-9a-f]{6}$/i);
    const rgb = hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  };
  for (const theme of ['light', 'dark']) {
    const block = css.match(new RegExp(`html\\[data-theme=['"]${theme}['"]\\]\\s*\\{([^}]+)\\}`));
    assert.ok(block, `${theme} palette`);
    const palette = { ...vars(base), ...vars(block[1]) };
    const resolve = (name, seen = new Set()) => {
      assert.ok(!seen.has(name), `cyclic ${name}`); seen.add(name);
      const value = palette[`--color-${name}`]; assert.ok(value, `${theme}: ${name} missing`);
      const ref = value.match(/^var\(--color-([\w-]+)\)$/); return ref ? resolve(ref[1], seen) : value;
    };
    for (const [fg, bg] of [['ink','paper'], ['ink','sheet'], ['muted','paper'], ['muted','sheet'], ['free','paper'], ['free','sheet'], ['ink','free-soft'], ['sheet','free'], ['ink','warning-bg'], ['free','warning-bg'], ['warning-fg','warning-bg'], ['warning-muted','warning-bg'], ['ink','danger-bg'], ['danger-fg','danger-bg'], ['danger-muted','danger-bg'], ['danger-text','sheet'], ['expiry-fg','expiry-bg'], ['expiry-ended-fg','expiry-ended-bg'], ['spot-tab-fg','spot-tab-bg'], ['spot-tab-muted','spot-tab-bg']]) {
      const levels = [luminance(resolve(fg)), luminance(resolve(bg))].sort((a,b) => b-a);
      assert.ok((levels[0]+.05)/(levels[1]+.05) >= 4.5, `${theme}: ${fg} on ${bg}`);
    }
  }
});

test('evidence and selection use readable green accents instead of marker highlights', () => {
  const global = read('src/styles/global.css');
  const theme = read('src/styles/theme.css');
  const spotlight = read('src/components/Spotlight.astro');
  const og = read('src/lib/og.ts');
  for (const text of [global, theme, spotlight]) assert.doesNotMatch(text, /--color-mark/);
  const evidence = global.match(/\.evidence\s*\{([^}]+)\}/)[1];
  assert.match(evidence, /display:\s*block/);
  assert.match(evidence, /color:\s*var\(--color-ink\)/);
  assert.match(evidence, /border-inline-start:\s*1px solid/);
  assert.match(evidence, /padding-inline-start:/);
  assert.match(evidence, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(evidence, /background/);
  assert.doesNotMatch(theme, /\.evidence\s*\{/);
  assert.match(global, /::selection\s*\{[^}]*background:\s*var\(--color-free-soft\)[^}]*color:\s*var\(--color-ink\)/);
  assert.doesNotMatch(og, /C\.mark|mark:\s*['"]/);
  assert.match(og, /borderLeft:\s*`2px solid \$\{C\.green\}`/);
});

test('semantic hooks replace matching Tailwind class names', () => {
  const css = read('src/styles/theme.css');
  assert.doesNotMatch(css, /\[class[~*^$|]?=|\.bg-sheet\b|\.text-muted\b/);
  for (const hook of ['warning-panel', 'danger-panel', 'expiry-badge', 'logo-tile', 'hero-wash']) assert.ok(css.includes(`.${hook}`), hook);
  for (const [selector, foreground, background] of [
    ['.danger-badge', 'danger-fg', 'danger-bg'],
    ['.expiry-badge', 'expiry-fg', 'expiry-bg'],
    ['.expiry-badge[data-ended]', 'expiry-ended-fg', 'expiry-ended-bg'],
  ]) {
    const rule = css.slice(css.indexOf(`${selector} {`)).split('}')[0];
    assert.ok(rule.includes(`color: var(--color-${foreground})`), selector);
    assert.ok(rule.includes(`background: var(--color-${background})`), selector);
  }
  for (const [path, hook] of [['src/components/Tiles.astro','warning-panel'], ['src/components/EntryDetail.astro','expiry-badge'], ['src/components/EntryCard.astro','expiry-badge'], ['src/pages/fit.astro','danger-badge'], ['src/pages/stacks/[id].astro','danger-panel'], ['src/components/Hero.astro','hero-wash'], ['src/components/Logo.astro','logo-tile']]) assert.ok(read(path).includes(hook), path);
  const spotlight = read('src/components/Spotlight.astro');
  for (const token of ['spot-tab-fg', 'spot-tab-bg', 'spot-tab-muted']) assert.ok(spotlight.includes(`var(--color-${token})`), token);
});

test('accessible selector lives in shared footer including inline homepage', () => {
  const layout = read('src/layouts/Layout.astro'), footer = read('src/components/SiteFooter.astro');
  assert.match(layout, /theme-init\.js\?raw/); assert.match(layout, /set:html=\{themeInit\}/);
  assert.doesNotMatch(layout, /<select[^>]*id="theme-choice"/);
  assert.match(footer, /id="theme-choice"[^>]*role="radiogroup"[^>]*aria-labelledby="theme-label"/); assert.match(footer, /type="radio" name="theme"/);
  for (const choice of ['system', 'light', 'dark']) assert.ok(footer.includes(`['${choice}',`));
  assert.ok(footer.indexOf('id="theme-choice"') < footer.indexOf('</footer>'));
  assert.match(read('src/components/GlobeFooter.astro'), /<SiteFooter[^>]*inline/);
});
