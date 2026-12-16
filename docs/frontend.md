# Frontend

> stillfree.dev · see README.md for all docs

## Design direction (draft, 2026-12-08)
References: ether.dev, cluely.com (look) · jellykit.site (working part) · code.weekendsync.org, bermudescitadel.com/fr (demo)
- **Look:** light, warm off-white like Ether; soft gradient hero; Host Grotesk (free Google font) or similar; dark mode later.
- **Hero:** one line + big search bar. The demo is the product: a real, clickable directory panel in a Mac-style window ("click anything"), like weekendsync/Bermudes. No video.
- **Working part (Jellykit-style):** category grid with counts; entry cards with free limit, sign-up needs (card/phone), "verified Xh ago", copy-code button; Cmd+K search.
- **Globe:** Ether-footer-style half globe of connected nodes, with provider icons as nodes and a pulse when an entry is re-verified. Lazy-load it and respect reduced-motion.
- **Growth features:** each entry and list gets its own page (SEO); auto-generated share images per list for X posts; public changelog page.
- **Stack (proposal):** Astro + Tailwind, static, JSON data in repo, Cloudflare Pages.

## Built (v1, 2026-12-08)
- **Palette:** paper #f6f5f1, sheet #fffefb, ink #23211d, muted #6b675f, line #e2dfd6, free green #1f6f54 (+ soft #e3efe8). Tokens in `src/styles/global.css`.
- **Type:** Host Grotesk Variable everywhere (self-hosted via @fontsource); monospace only inside code snippets.
- **Signature:** provider quotes use normal ink with a thin green inline-start rule and indent; source links follow below.
- **Homepage:** hero "Is it still free?" + search that filters the live directory window (categories / entries / details with quotes, facts, copy-code); Browse grid with counts ("Soon" for empty categories); entry cards; dated "What changed" timeline from `data/changes.json`; Cmd+K jump-to-provider; globe footer.
- **Globe:** plain TypeScript (`src/scripts/globe.ts`), loaded only near view, still for reduced-motion. Markers are two-letter text marks linking to entry pages (no third-party logos). Green signals mark providers checked on the latest date.
- **Categories (2026-12-08):** the directory sidebar switches category (LLM APIs, GPUs and compute, Voice); search looks across all categories; Browse shows one card section per live category; the hero gives a count per category.
- **Entry pages:** `/<category>/<id>` (e.g. `/llm-apis/groq`) for SEO.
- Checked at 1440px, 800px and 375px; no horizontal overflow.

## Homepage v2 (2026-12-08)
- **Order:** hero (headline, search with a results dropdown, category chips with counts) → globe (moved to the top, markers mixed across categories) → live directory window, overlapping the globe → How we check (3 steps shown with a real entry) → Categories (cards with an in-house SVG drawing, count and top picks; "Next up"/"Soon" for empty ones) → Shortlists (no card needed, ongoing free tiers, run it yourself, credits to start; built from the data) → What changed → Questions → footer with a small globe (no markers).
- **Category pages:** `/<category>` (e.g. `/voice`) with filter chips (free type, no card needed) and entry cards: main limit in large type, the quote with its evidence rule, card/phone chips when known, "Checked N days ago".
- **Images:** category drawings are inline SVG in `src/components/Illustration.astro` (palette only, no third-party art). Provider logos: see "Logos, globe and share images" below.
- **Still to do:** compare view (2-3 providers side by side).

## Logos, globe and share images (2026-12-08)
- **Logos:** 124 of 126 entries have a logo (2026-12-08). Most come from simple-icons (CC0 set of brand marks, coloured with each brand's hex); the rest are the provider's own site icon, fetched once and stored in `public/logos/` (nothing is hot-linked). Microsoft's four-square mark is drawn as SVG because its favicon converted badly. ScrapingBee and Piper keep text marks. Run `node scripts/build-logos.mjs` after adding a slug to `scripts/logo-slugs.json`. That script also shrinks the files (`npm run optimize-logos`: PNGs at most 128px, SVGs through SVGO) and rewrites `src/lib/logos.json`. Logo URLs carry a content hash (`?v=…`, written by `scripts/logo-map.mjs` before every build and dev run), and `public/_headers` lets browsers cache `/logos/*` for a year, so repeat visits make no logo requests. In the hero field only the first six logos of each row load at once. Logos show in the hero logo field, the directory list and details, entry cards, category cards, shortlists, the footer globe and share images.
- **Globe:** back in the footer only, with logo markers. A smaller top-right globe is parked for later (Amit's call).
- **Hero visual:** a two-row field of provider logos under the category chips (static; faded at the edges).
- **Share images:** 1200×630 PNGs generated at build time with satori + resvg (`src/lib/og.ts`, `src/pages/og/[...slug].png.ts`) for the homepage, each category and each entry; wired as og:image and twitter:image. Built by a Sonnet helper, reviewed by the main model.

## Responsive pass and richer panels (2026-12-08)
- Breakpoints: below 1024px the nav collapses into a Menu button, and the directory window becomes a category strip plus a list whose rows open the entry page (no details pane). Hero category chips scroll sideways on phones.
- Checked with no sideways scroll at 320, 375, 768 and 1024px on the home, category, entry, compare, contribute and 404 pages.
- Hero logos: two rows that loop endlessly in opposite directions (each row holds its logos twice and slides by half). Paused on hover; still under reduced motion.
- Category panels: soft tints rotate across five colours; drawings have a halo, ground shadow and solid card fills; three of the category's provider logos float around each drawing. No generated images, so nothing to license or pay for.

## Get started block (2026-12-08)
- Each entry ends with "Get started": numbered steps (only when `quickstart` exists), the code example, and a "Copy as AI prompt" box. Entry pages show the prompt text under "See the prompt"; the homepage directory keeps only the button to keep the page small.
- The prompt is built in src/lib/prompt.ts from checked fields only, with a task line per category (or per free type for open source, open weights and applications).

## Free stacks (2026-12-08)
- /stacks lists the stacks; /stacks/<id> shows the parts as one joined column (logo, role, our note, the entry's first limit with its quote, card status) plus swaps and a whole-stack AI prompt.
- Data: stacks/stacks.json (outside data/ so it is not read as entries); loaded by src/lib/stacks.ts. Card wording leaves out open-source parts.

## Will it fit? (2026-12-08)
- Page: `src/pages/fit.astro`; needs, presets and the embedded data live in `src/lib/fit.ts`. To add a need, add a row to `NEEDS` (units must match `limits[].n.unit` in the schema).
- All work happens in the browser from data baked in at build time; nothing is sent anywhere. Values go into the URL so a result can be shared.
- Data strings are escaped before they go into the results HTML.
- Below 1024px the results sit under the form, so a floating "See results" button appears until the results are on screen.
- Providers that publish no limit in the needed unit are left out of that category and counted in "N more don't publish a number we can compare".

## Directory window polish (2026-12-08)
Inspired by code.weekendsync.org's live window, kept to one moment:
- Title bar: traffic lights show their ×, − and + glyphs on hover, and a centred address bar shows the path you're on (`stillfree.dev/voice/azure-speech/`). It updates as you click or search.
- A thin status bar at the bottom (entry count, last checked date, ⌘K hint), on wide screens only.
- Entrance: the window settles in once, the first time it scrolls into view. It doesn't animate if it was already on screen at load.
- Demo pointer: once per visit (sessionStorage `sf-demo`), on screens 1024px and wider. It clicks a category, opens an entry, scrolls to "Copy as AI prompt" and points at it (no click, so nothing is copied), then fades out. Any real click, scroll, keypress or search stops it at once.
- Details pane eases in (220 ms) when you pick an entry; list rows ease their selection colour.
- `prefers-reduced-motion`: no entrance, no pointer, no easing; everything else works the same.

## Shortlists wall (2026-12-08)
Modelled on ether.dev's card cylinder (checked on their site: 3 rows of cards on the inside of a curved wall, perspective 2000px, slow rotation, drag to spin, flat scroll on narrow screens).
- `src/components/ShortlistWall.astro` + `WallCard.astro`; lists in `src/lib/shortlists.ts` (No card needed, Ongoing free tiers, Run it yourself, Credits to start, Student offers). Tabs switch the wall.
- 1024px and wider: 26 columns × 3 rows on a cylinder (radius from card width), turns about 2.4°/s, pauses on hover, drag to spin with a capped fling. Only runs while on screen and the tab is visible. Cards past ±72° are hidden. A drag doesn't count as a click. Tabbing to a card turns it to the front.
- Phones and tablets: two rows scrolling sideways in opposite directions, paused on touch or hover. Duplicates are hidden from screen readers.
- Reduced motion or no JavaScript: a still grid of 9 cards.
- Unlike Ether, every card is a real entry and opens its page.
- Skipped Ether's fly-in from the section above (too much motion next to the logo scroll, globe and window demo). The hero logo scroll is slower now (95 s and 110 s).
- The full lists moved to /shortlists (in the sitemap).

## Polish pass (branch `polish`, 2026-12-08)
House rules, so new parts stay consistent:
- **Type scale:** xs 12, code 13 (monospace only, `text-code`), sm 14, base 16, lg 18, xl 20, 2xl 24, 3xl 30, and `clamp()` display sizes for page titles. No one-off sizes.
- **Digits:** `tabular-nums` only where numbers line up (limits, counts, results), not on all text.
- **Corners:** pills (`rounded-full`) for filters, tabs, chips and badges; 8px (`rounded-lg`) for buttons, inputs, selects and menu rows; 12px (`rounded-xl`) for panels inside a card (code, prompt, try-it); 16px (`rounded-2xl`) for cards and windows; tiny inline tags 6px.
- **Motion:** one timing for every hover (180 ms, `--ease-ui`), set once in `global.css`; buttons, tabs and `.chip` links press to 97%. Cards lift with the same shadow on hover. Reduced motion turns the press off.
- **Copy buttons:** icon, then a tick and "Copied" for 1.8 s, the same everywhere.
- **Code:** highlighted at build time with Astro's `<Code>` and our own light theme (`src/lib/code-theme.ts`), with a language badge.
- **Entry pages:** large title, two columns from 1024px (limits left, a sticky "Get started" panel right).
- **Homepage:** hero shows 4 category chips plus "All 16 categories" (phones still scroll all of them); Categories are denser (2 columns on phones); What changed and Questions share one heading-left grid; the footer is grouped into Directory, Project and Open data.
