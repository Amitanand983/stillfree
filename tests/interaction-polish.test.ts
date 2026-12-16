import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const command = readFileSync(new URL('../src/components/CommandK.astro', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

test('copy feedback clears stale state and announces failure', () => {
  assert.match(command, /delete btn\.dataset\.copied;\s*delete btn\.dataset\.failed;/);
  assert.match(command, /announce\('Copy failed[^']*'\)/);
});

test('search input has an accessible name and visible keyboard focus', () => {
  assert.match(command, /<input[^>]*aria-label="Search the directory"/);
  assert.match(command, /data-k-input[^}]*:focus-visible/);
});

test('reduced motion disables global interactive easing', () => {
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*?transition-duration:\s*0/);
});

test('reduced motion covers descendants and pseudo-elements without hiding content', () => {
  assert.match(css, /\*,\s*\*::before,\s*\*::after\s*\{[^}]*animation-duration:\s*0\.01ms\s*!important;[^}]*animation-iteration-count:\s*1\s*!important;[^}]*transition-duration:\s*0ms\s*!important;[^}]*transition-delay:\s*0ms\s*!important;/);
  assert.match(css, /\.cat-panel\s+\.ill[^}]*translate:\s*none\s*!important/);
  assert.match(css, /\.cat-panel\s+\.float-tile[^}]*transform:\s*rotate\(var\(--r\)\)\s*!important/);
});

test('filter hover and selected counts use legible token-based styling', () => {
  assert.match(css, /@media\s*\(hover:\s*hover\)[\s\S]*?button\.filter\[data-filter\]\[aria-pressed="false"\]:hover[^}]*background:\s*var\(--color-free-soft\)/);
  assert.match(css, /button\.filter\[data-filter\]\[aria-pressed="true"\]\s+span[^}]*color:\s*var\(--color-sheet\)/);
});
