import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
const hero = readFileSync(new URL('../src/components/Hero.astro', import.meta.url), 'utf8');
const billboard = readFileSync(new URL('../src/components/Spotlight.astro', import.meta.url), 'utf8');

test('homepage leads with the offer and discovery before supporting sections', () => {
  const order = ['<Spotlight />', '<Hero />', '<MacScene />', '<Categories />', '<StacksTeaser />', '<ShortlistWall />', '<FAQ />'];
  const positions = order.map((item) => home.indexOf(item));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('what changed and how we check live on their own pages, not the homepage', () => {
  assert.ok(!home.includes('<WhatChanged />') && !home.includes('<HowWeCheck />'));
  const nav = readFileSync(new URL('../src/components/Nav.astro', import.meta.url), 'utf8');
  const footer = readFileSync(new URL('../src/components/SiteFooter.astro', import.meta.url), 'utf8');
  for (const href of ['/how-we-check', '/changes/']) {
    assert.ok(nav.includes(`'${href}'`), `nav missing ${href}`);
    assert.ok(footer.includes(`'${href}'`), `footer missing ${href}`);
  }
});

test('hero explains the directory and links to fact-based shortlists', () => {
  assert.match(hero, /Find free developer tools, know their limits, and see the proof\./);
  for (const id of ['no-card', 'ongoing', 'self-host', 'students']) {
    assert.ok(hero.includes(`/shortlists#${id}`), `missing ${id} quick link`);
  }
  assert.match(hero, /id="hero-search"/);
  assert.match(hero, /ENTRIES\.length/);
  assert.match(hero, /LIVE\.length/);
});

test('mobile discovery keeps offer art out of copy and counts below search', () => {
  // Phone art is a small corner scene, taken out of flow so it cannot sit over the copy, and the value line leaves room for it.
  assert.match(billboard, /bb-art[^\"]*max-sm:pointer-events-none[^\"]*max-sm:absolute/);
  assert.match(billboard, /max-sm:pr-\[35%\]/);
  assert.doesNotMatch(billboard, /data-bb-pause/);
  assert.doesNotMatch(billboard, /max-sm:pr-28|(?<![\w:-])pr-24/);
  assert.ok(hero.indexOf('id="hero-search"') < hero.indexOf('{total} checked entries'));
  assert.match(hero, /placeholder="Search free tools…"/);
  assert.match(billboard, /max-sm:absolute[^\"]*" data-bb-controls/);
});
