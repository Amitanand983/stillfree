# Change history and review

`data/changes.json` is the legacy history; leave it intact. New public history consists only of individual reviewed `data/changes/confirmed/<id>.json` files. The daily check runs `npm run check-quotes -- --json report.json` and stores each candidate in `data/changes/pending/<id>.json` in the Actions workspace. Download the `pending-changes` artifact linked from the issue and open the named file. The artifact also contains the full report if the issue is abbreviated. Never commit pending records or treat a fetch failure, missing quote or changed layout as proof. The scheduled check does not approve changes or post drafts.

## Review and approval

1. Download a candidate artifact and compare against the existing catalogue and prior provider evidence. Check the identity, entry ID, category, fact, direction and date. Read the provider's actual page, not an AI summary; copy exact short provider text for both old and new facts. Use the previous checked evidence for the old fact and current official evidence for the new fact. Record the source URL for the current official page. If either side is missing, keep it pending; absence is not proof of an ended plan. A browser-only page needs manual review. No personal AI subscription automation.
2. Check every number, unit, currency, period and qualification against its own quote, and make sure the values convey only what the quotations prove. Check that the source is genuinely provider-controlled. Each value must occur as an exact fragment of its own quote (whitespace normalized, token boundaries enforced). This cannot establish context, semantics, direction, authenticity or owner approval; it cannot replace review.
3. The owner Amit must explicitly approve each record and its evidence. `confirmedBy` is an assertion, not an authorization mechanism: never set it based on automation or an assumed approval. If an offer ended, remove its live catalogue entry in the same reviewed change before confirming; retain historical records even if a provider is later removed. Record the reason for review in `reviewReason`.
4. On a separate branch/PR, add the reviewed JSON under `confirmed/`, filename exactly its unique kebab-case `id` plus `.json`. Use a known provider/entry and category at confirmation time; for an ended entry, check its identity against the removed catalogue entry and evidence. CI/build validation checks live identity when present and blocks ended records for still-live IDs. Once an entry is gone, validation cannot distinguish a legitimate historic record from a newly introduced unknown provider; PR reviewers must enforce that distinction. Preserve previously confirmed history when an entry is removed.
5. Run `npm run validate` and relevant tests, and manually check evidence. Only after review and approval may the PR be merged; never automatically post or merge. No synthetic examples belong in the confirmed directory.

## Format

`source` is also the original URL unless `oldSource` is supplied. Include `oldSource` whenever the previous page differs (required for `moved`); prefer an archived first-party URL. For browser-only evidence, explicitly set `verified_by: "manual"` only after checking in a browser. The record date must be within seven days for the CI manual-review exception. Automated checks cannot verify a browser-only quote.

A pending candidate has `status: "pending"` and no `confirmedBy`. `new` contains a candidate `{value, quote}` or is null if no single matching excerpt is available. Values can be null and the type can be `unverifiable`. Never infer a move from a failed fetch; confirm the destination yourself. A confirmed record requires both `{value, quote}` objects, `status: "confirmed"`, `confirmedBy: "Amit"`, and type `ended`, `reduced`, `increased`, `new-card-requirement`, or `moved`. `big` is optional boolean. All IDs/category are safe kebab-case; date is a real non-future `YYYY-MM-DD` UTC date; source is a safe HTTPS URL. Do not use the sample below as real data:

```json
{
  "id": "sample-change-2026-01-01",
  "entryId": "sample-provider",
  "category": "hosting",
  "provider": "Sample Provider",
  "fact": "Requests per day",
  "date": "2026-01-01",
  "type": "reduced",
  "old": { "value": "100 requests per day", "quote": "100 requests per day" },
  "new": { "value": "50 requests per day", "quote": "50 requests per day" },
  "source": "https://provider.test/pricing",
  "status": "confirmed",
  "reviewReason": "Owner reviewed the old and new provider evidence",
  "confirmedBy": "Amit",
  "big": true
}
```

## Drafts

`npm run draft-posts` reads confirmed files only. It writes a weekly draft and individual drafts for `ended`, `reduced`, `new-card-requirement`, or `big: true` records dated within today and the previous six UTC dates, inclusive. Output is in `docs/drafts/change-*.md`, with canonical `https://stillfree.dev/changes/<id>/` links. The weekly draft is a thread: copy each block separated by `---` as a separate post, excluding the generated marker. Each block has a conservative 280-character bound including its URL (non-ASCII code points count as two); oversized records fail rather than being truncated. Before generation the script removes its marked previous drafts, including stale ones; it refuses to overwrite unmarked files. No recent records means no generated drafts. Drafts are not posts: verify content, links and current provider pages again before separately deciding to publish. Generation does not verify that provider text is authentic or that a real owner approved it.
