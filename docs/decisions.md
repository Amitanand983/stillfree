# Decisions

> stillfree.dev · the product rules that shape the site and the data, and why. Add a line here when a pull request changes one.

## Evidence
- **No quote, no claim.** Every limit carries the provider's exact words, a link to the provider's own page and the date it was checked. Blogs, other lists, search snippets and API responses don't count as sources.
- **"Not stated" is an answer.** If the provider doesn't say whether a card, a phone number or a region applies, the fact is `null` and the page says so. We don't guess.
- **Verified** means every fact an entry states has a quote and a source link, and a person has reviewed it. Unstated facts don't count against it. The status is worked out at build (`src/lib/status.ts`), so it can't drift from the facts.
- **Table cells** are quoted as they are; `quote_context` names the table and columns in the page's own words.
- **Daily check:** `.github/workflows/daily-check.yml` looks for every quote on its page each day. Entries that pass get a new check date. Anything else goes into one open issue for a person. A missing quote is not proof that a free tier ended.
- **Date-only updates merge themselves.** It's the only change that does, behind `scripts/dates-only.ts` and the full set of checks. Never widen that gate.
- **Pages that need JavaScript** are read through TinyFetch, or checked by hand in a browser and marked `verified_by: manual`.

## What gets listed
- Free in a way the provider states on its own page, available to the public now. No affiliate links, no waitlists.
- Promotions with an end date use `ends`. Offers that ended move to "No longer free" with the provider's own words, and an end date only if the provider gives one.
- Plans limited to personal or non-commercial use are marked `"use": "personal"` with a quote, and shown in their own section.
- The maintainer approves every public "What changed" record (see `data/changes/README.md`).

## Independence
- Nobody pays for a listing, a ranking or a softer quote.
- The homepage billboard holds the maintainer's picks. A sponsored slide would be labelled, never first, and still needs quotes from the advertiser's own page.

## Numbers
- **Will it fit?** compares only numbers found in a quoted limit (`limits[].n`). Side products and variants are tagged with `scope` and left out of the comparison. The stricter limit wins. One-off credits are listed separately.
- **What the free plan is worth** multiplies a quoted free limit by the same provider's own quoted price. Never an estimate, never another provider's price.

## Site
- Astro, static, JSON in the repo, Cloudflare Pages. Running costs stay near zero, so no paid infrastructure.
- **Search:** words first, in the browser. Search by meaning is a small function on Workers AI, with a daily limit per network and for the whole site; past it, the site falls back to words.
- **Privacy:** no accounts, cookies or analytics. The visit counter and the daily limits store a salted hash that is deleted the next day, never an IP address (`src/lib/daily-guard.ts`).
- **Logos** come from simple-icons first, then the provider's own site icon, stored locally and used only to identify the provider.
- **Verification agents** never run through personal AI subscriptions.
