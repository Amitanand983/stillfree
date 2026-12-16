# Architecture

> stillfree.dev · see README.md for all docs

## Cost rule: keep it near zero
- Hosting: free tier (Cloudflare Pages, see the comparison below).
- Data: JSON in the GitHub repo; a database only if it's ever needed.
- Verification agent: GitHub Actions free minutes plus free API tiers. Never automate through personal Claude/ChatGPT subscriptions.

## Entry schema (v1, 2026-12-08)
Source of truth: `schema/entry.schema.json`. One file per entry: `data/<category>/<id>.json`.
- id, name, category, url, summary, free_type (free-tier / free-credits / trial / free-models / open-weights / open-source / application, e.g. Google TRC where access is granted on request), models
- limits[]: what, value (as written), **quote** (verbatim), **source** (official URL)
- signup.card_required / phone_required, regions.restricted: `{value, quote, source}`; `value: null` = not stated on any official page
- snippet (OpenAI-compatible example, with base_url quote + source), sources[], history[]
- status: worked out at build by src/lib/status.ts, not read from the file (except `unverified`): verified (every stated fact has a quote and source, reviewed by a person; null facts are fine) / partial / unverified; verified_by: manual / agent+review / agent; last_verified

## Checks
- `npm run validate`: schema + id/folder match; runs before every build.
- `npm run check-quotes`: fetches every source URL and confirms each quote appears on it. A miss means check by hand; never publish a miss. Entries with `verified_by: manual` (pages that render with JavaScript, e.g. Kaggle) are listed as BROWSER instead of failing: re-check those in a browser on every pass.


## System overview (proposal)
```
data/*.json  (one file per entry, in Git)
   |  verification agent (GitHub Actions, daily cron, free API tiers)
   |  -> checks provider pages/limits -> opens a PR with changes + changelog entry
   v
static site build (Astro + Tailwind) -> Cloudflare Pages (stillfree.pages.dev, stillfree.dev)
   |-> category pages, entry pages, changelog page, share images for X
```

## Hosting comparison (checked 2026-12-08 against official pages)
| | Cloudflare Pages (Free) | Vercel (Hobby) | Render (Hobby) |
|---|---|---|---|
| Static traffic | "requests to static assets are free and unlimited" ([pricing](https://developers.cloudflare.com/pages/functions/pricing/)) | "Fast Data Transfer 100 GB / month included" ([pricing](https://vercel.com/pricing)) | "5 GB of bandwidth included" ([pricing](https://render.com/pricing)) |
| Builds | "Builds per month 500", 1 at a time ([limits](https://developers.cloudflare.com/pages/platform/limits/)) | "Deployments Created per Day 100" ([limits](https://vercel.com/docs/limits)) | Pipeline minutes, amount shown in dashboard ([free](https://render.com/docs/free)) |
| Site size | "up to 20,000 files on the Free plan"; 25 MiB per file | n/a for our size | n/a |
| Custom domains | 100 per project | yes | yes |
| Commercial use | not restricted on the pages checked | "You shall only use the Services under a Hobby plan for your personal or non-commercial use." ([terms](https://vercel.com/legal/terms)) | not restricted on the pages checked |
| Other | | Hobby content may be used to train Vercel's AI models (terms) | Free web services spin down after 15 min idle (not relevant for static) |

**Recommendation:** Cloudflare Pages. Unlimited static traffic, no commercial restriction, and the site is static. Vercel Hobby is for personal or non-commercial use only; Render's 5 GB would run out with modest traffic.

## Data options (to decide)
- Start: JSON files in the repo, reviewed via PRs; Git history doubles as change history.
- Later, only if needed (accounts, alerts): Supabase (Postgres).

## Verification agent rules
- Runs on free tiers only; never automates through personal Claude/ChatGPT subscriptions.
- A change is published only after human review of the PR.
- Every entry stores its source link and last-verified date.

## Deployment (live 2026-12-08)
- Cloudflare Pages project `stillfree`, connected to GitHub `Amitanand983/stillfree` (Cloudflare app limited to this repo). Push to `main` → production; other branches → preview URLs.
- Build: `npm run build` (validates every entry, then builds), output `dist`, env `NODE_VERSION=24`.
- DNS: zone `stillfree.dev` on Cloudflare Free. `stillfree.dev` and `www` are DNS-only CNAMEs to `stillfree.pages.dev`, so zone rules (redirects, cache, rate limits) don't apply.

## Contributions and CI (2026-12-08)
- `npm run new-entry -- <category> <id>` writes a template; `validate.ts` rejects leftover `TODO` or `example.com` placeholders, so a half-filled entry can't ship.
- `.github/workflows/ci.yml`: on every PR and push to main it runs validate, tests, the embedding check, build and the MCP tests; on PRs it also checks numbers and quotes in the entry files the PR changed. It is one job because GitHub bills each job rounded up to a whole minute. A change to `docs/` or root Markdown files only doesn't run CI, so such a PR shows no CI check. A newer push to a PR stops the older run; pushes to main always finish.
- Issue forms: suggest a resource, report an outdated entry, site bug. PR template has the evidence checklist.
- Category ids live in three places: `schema/entry.schema.json` (enum), `src/lib/data.ts` (CATEGORIES) and `src/components/Illustration.astro` (drawing). The issue form's category list is a fourth.
