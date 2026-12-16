import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('navigation exposes an Explore disclosure alongside primary destinations', () => {
  const nav = source('src/components/Nav.astro');
  assert.match(nav, /<summary[^>]*>Explore<\/summary>/);
  for (const label of ['Free stacks', 'Will it fit?', 'Compare', 'Search', 'Menu']) assert.ok(nav.includes(label));
});

test('My Free Stack is a primary destination shared with the mobile menu', () => {
  const nav = source('src/components/Nav.astro');
  assert.match(nav, /const primary = .*\['\/my-stack', 'My Free Stack'\]/);
  assert.match(nav, /const links = \[\.\.\.primary, \.\.\.secondary\]/);
  assert.match(nav, /primary\.map/);
  assert.match(nav, /links\.map/);
  assert.match(nav, /\['\/stacks', 'Free stacks'\]/);
});

test('category share actions are behind a mobile disclosure', () => {
  const category = source('src/pages/[category]/index.astro');
  const share = source('src/components/ShareRow.astro');
  assert.match(category, /<ShareRow[^>]*compact/);
  assert.match(share, /<details[^>]*data-share-disclosure/);
  assert.match(share, /<summary[^>]*>Share<\/summary>/);
});

test('category keeps compact filter controls and removable active selections', () => {
  const category = source('src/pages/[category]/index.astro');
  assert.match(category, /data-filter-controls/);
  assert.match(category, /data-remove-filter/);
  assert.match(category, /data-remove-sort/);
  assert.match(category, /sticky/);
});

test('filter disclosure keeps overflow scrolling on the open content, not the closed summary', () => {
  const category = source('src/pages/[category]/index.astro');
  assert.match(category, /<details data-filter-controls>/);
  assert.match(category, /<summary class="filter [^"]*max-sm:w-fit/, 'phone disclosure should not run to the right edge');
  assert.match(category, /<div class="[^"]*max-h-\[60vh\][^"]*overflow-y-auto[^"]*sm:overflow-visible/);
});

test('provider tile statements remain fully visible and can wrap long words', () => {
  const tiles = source('src/components/Tiles.astro');
  for (const value of ['s.text', 's.rest', 'atLimit.value']) {
    const span = tiles.match(new RegExp(`<span[^>]*>\\{${value.replace('.', '\\.')}\\}</span>`))?.[0];
    assert.ok(span, `missing ${value}`);
    assert.doesNotMatch(span, /line-clamp-/);
    assert.match(span, /\[overflow-wrap:anywhere\]/);
  }
});

test('fit groups disclose inputs and presets reflect current values', () => {
  const fit = source('src/pages/fit.astro');
  assert.match(fit, /data-need-group/);
  assert.match(fit, /aria-pressed/);
  assert.match(fit, /matchesPreset/);
  assert.match(fit, /data-clear/);
  assert.match(fit, /id="fit-jump"/);
});

test('category share URLs follow the validated filter and sort state for every action', () => {
  const category = source('src/pages/[category]/index.astro');
  const share = source('src/components/ShareRow.astro');
  assert.match(category, /document\.querySelectorAll<HTMLElement>\('\[data-share\]'\)/);
  assert.match(category, /row\.dataset\.url = shareUrl\.href/);
  assert.match(category, /apply\(okF, okS, false\)/);
  assert.match(share, /u\.searchParams\.set\('url', urlOf\(row\)\)/);
});

test('fit jump is shown only when results are below the viewport', () => {
  const fit = source('src/pages/fit.astro');
  assert.match(fit, /results\.getBoundingClientRect\(\)\.top >= window\.innerHeight/);
  assert.match(fit, /new IntersectionObserver\(updateJump\)/);
  assert.match(fit, /addEventListener\('scroll', updateJump/);
  assert.match(fit, /updateJump\(\);/);
});

test('category controls adapt when crossing the responsive breakpoint', () => {
  const category = source('src/pages/[category]/index.astro');
  assert.match(category, /breakpoint\.addEventListener\('change'/);
  assert.match(category, /controls\.open = breakpoint\.matches/);
});
