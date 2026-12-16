import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const files = [
  'src/components/WhatChanged.astro', 'src/components/Fact.astro', 'src/components/EntryCard.astro',
  'src/components/EntryDetail.astro', 'src/components/HowWeCheck.astro', 'src/components/WallCard.astro',
  'src/components/Tiles.astro', 'src/pages/no-longer-free.astro', 'src/pages/compare.astro',
  'src/pages/fit.astro', 'src/pages/stacks/[id].astro', 'src/scripts/my-stack.ts',
];

test('quote renderings use unwrapped evidence with an adjacent source', () => {
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, /“<span class="evidence"/, file);
    assert.doesNotMatch(text, /<\/span>”\s*(?:<a|<\/p>|<\/span>|\$\{source\})/, file);
  }
  assert.doesNotMatch(read('src/pages/compare.astro'), /p\.append\('“'\)/);
  assert.match(read('src/components/HowWeCheck.astro'), /class="evidence"[^>]*>\{lim\.quote\}<\/span>\s*<a href=\{lim\.source\}/);
  assert.match(read('src/components/WallCard.astro'), /<a href=\{`\/\$\{e\.category\}\/\$\{e\.id\}`\} class="evidence"[^>]*>\{l\.quote\}<\/a>\s*<a href=\{l\.source\}/);
  assert.match(read('src/components/EntryCard.astro'), /data-lim-quote>\{lim\.quote\}<\/span><a data-lim-source/);
});

test('wall keeps separate card and source links without truncating evidence', () => {
  const wall = read('src/components/WallCard.astro');
  assert.match(wall, /<article\b/);
  assert.match(wall, /<a href=\{`\/\$\{e\.category\}\/\$\{e\.id\}`\}/);
  assert.doesNotMatch(wall, /line-clamp/);
  assert.match(wall, /href=\{l\.source\}/);
});

test('other visible quote renderings are evidence with sources', () => {
  assert.match(read('src/components/Tiles.astro'), /class="evidence"[^>]*>\{l\.quote\}<\/span>\}\s*<a href=\{l\.source\}/);
  assert.match(read('src/pages/stacks/[id].astro'), /class="evidence"[^>]*>\{r\.quote\}<\/span>\s*<a href=\{r\.source\}/);
  assert.match(read('src/pages/fit.astro'), /class="evidence">\$\{esc\(l\.quote\)\}<\/span>\s*<a/);
});
