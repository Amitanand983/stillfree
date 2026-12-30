# Contributing to stillfree

Thanks for helping. stillfree is only useful if it is right, so the rules below are about evidence. They are short.

## Ways to help

1. **Suggest a resource:** [open a suggestion](https://github.com/Amitanand983/stillfree/issues/new?template=suggest-provider.yml) with the official page and the exact sentence that states the free offer. A maintainer or another contributor turns it into an entry.
2. **Report an outdated entry:** [open a report](https://github.com/Amitanand983/stillfree/issues/new?template=report-change.yml) with the official page that shows the change.
3. **Add or update an entry yourself:** open a pull request (steps below). New here? Look for issues labelled [good first issue](https://github.com/Amitanand983/stillfree/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22): one provider each, with the page to quote.
4. **Improve the site:** bugs, accessibility and design fixes are welcome. Open an issue first for anything large.

## What qualifies

- It is useful to developers and **free in a way the provider states on its own page**: an ongoing free tier, free credits, a free trial, free models, open weights, open-source software you can self-host, or free access by application.
- It is available to the public now (not a waitlist, not a private beta).
- Open-source entries use an OSI-approved licence (or, for templates and models, a licence that allows free use; say so plainly when commercial use is restricted).

Not accepted: affiliate or referral links, promo codes that only some people get, "contact sales for a free trial", and claims sourced from blogs, social posts or other lists.

## Add an entry

```bash
npm install
npm run new-entry -- <category> <id>
```

Categories are the folder names in `data/`. The id is lowercase with dashes (`deno-deploy`) and must be unique across the whole directory.

Fill in the file:

| Field | What to put |
|---|---|
| `name`, `url`, `summary` | Provider name, its homepage, one or two plain sentences. The summary may only say things the quotes below support. |
| `free_type` | `free-tier`, `free-credits`, `trial`, `free-models`, `open-weights`, `open-source` or `application` |
| `limits[]` | Each limit: `what` (e.g. "Requests (Free)"), `value` (e.g. "100,000 a day"), `quote` (the exact words copied from the page), `source` (the page URL) |
| `signup.card_required`, `signup.phone_required`, `regions.restricted` | `{ "value": true/false, "quote": "...", "source": "..." }` only if the page says so; otherwise `{ "value": null }` |
| `sources[]` | Every page you quoted, with a short title |
| `status` | Delete the line once you have checked every fact. The site works it out: `verified` when every fact you state has a quote and source and a person has reviewed it, otherwise `partial`. Facts the provider doesn't state (`null`) are fine; the page shows them as "not stated". Keep `unverified` only while an entry is unchecked. |
| `verified_by` | `manual` if you checked by hand (including pages that only load in a browser) |
| `last_verified` | Today's date, `YYYY-MM-DD` |
| `card_unclear` (on a limit) | Optional: use it when the entry says no card is needed, but that doesn't cover this one offer, for example a trial tied to a paid plan. Give the `what` of the quoted fact that shows why. |
| `conflict` | Optional: one short sentence when the provider's own pages disagree about something that matters, such as whether a card is needed. |
| `added_by` | Optional: your GitHub username, without the @. The entry page credits you with a link to your profile, and so does the README. |
| `quickstart` | Optional: `docs_url`, plus `signup_url` and `key_env` if a key is needed (`key_optional: true` if the example also works without one). Links must be on the provider's own domain. |
| `ends` | Optional, for limited-time offers: `date` (YYYY-MM-DD, the last day), `quote` and `source` from the provider's own page. The site shows "Ends …" and switches to "Ended" by itself after that day. |
| `snippet` | Optional: a minimal request you have run yourself, with `label`, and the endpoint quoted from the docs in `base_url_quote` / `base_url_source`. |

### Where it appears

Add the entry's id to its category's list in `data/popularity.json`. The list is the order on the category page, so place it by how widely it is used and how useful it is to developers, not at the end by default. `npm run validate` fails if an entry is missing.

### Quote rules

- Copy the words **exactly** from the provider's own page (pricing, docs, licence or README). Keep quotes short, one sentence or a table cell.
- Don't add or fix punctuation. Leave off a trailing full stop if it makes matching fail.
- If a page shows a limit only in a table, quote the cell text (for example `100,000 per day`).
- If the page only renders in a browser, see [Pages that need JavaScript](#pages-that-need-javascript).

### Check your work

```bash
npm run validate
npm run check-quotes -- data/<category>/<id>.json
node scripts/evidence-numbers.mjs --strict   # numbers in facts you added or changed
npm run dev        # look at it on http://localhost:4321/<category>/<id>
```

CI runs the same checks on every pull request. For each fact you add or change, the number in `n.amount` / `price.amount` and the price currency must appear in the quote, value or `quote_context`. If the page states it in a way the check can't read, add a reviewed exception with the exact value and the reason to `scripts/evidence-number-exceptions.json`.

### Pages that need JavaScript

Some pricing pages are empty until a browser runs their JavaScript. Our own checks read those with a key that GitHub doesn't share with pull requests from forks, so your pull request can fail with `MISSING` even though the quote is right. If that happens:

1. Open the page in a browser and search it for your quote. If it isn't there word for word, fix the quote.
2. Set `"verified_by": "manual"` and `last_verified` to the day you looked. The check then lists the quote as "manual review required" and passes, as long as the date is within the last 7 days.
3. Say in the pull request which quotes you checked by hand, and add a screenshot that shows them. Crop out anything personal.

A maintainer adds the `needs-manual-check` label, opens the page and confirms each quote before merging. Don't use `manual` for a page the script can read.

## Update an entry

Change only what the page now says, update `last_verified`, and quote the new wording. For changes, follow the owner-confirmed history procedure in [data/changes/README.md](data/changes/README.md). The legacy `data/changes.json` remains intact; do not add unreviewed proposals to public history.

## Logos

Add the provider's slug to `scripts/logo-slugs.json` if [simple-icons](https://simpleicons.org) has it, then run `node scripts/build-logos.mjs`. Otherwise you may add the provider's own site icon as `public/logos/<id>.svg` or `.png` (small, no scripts) and run the same command; it shrinks the files and updates the logo map. If unsure, skip it: a two-letter mark is shown instead.

## Pull requests

- One entry per PR where possible; it makes review fast.
- Disclose if you work for, or are paid by, the provider. You're welcome to contribute; we just need to know.
- Be kind and patient. See the [code of conduct](CODE_OF_CONDUCT.md).

By contributing you agree that your code is released under MIT and your data under CC BY 4.0, as described in the [README](README.md#licence).
