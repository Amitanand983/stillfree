---
name: stillfree
description: Find free tiers, free credits and free open-source tools for developers (LLM APIs, GPUs, voice, search and scraping, hosting, databases, email, CI, monitoring, student offers) with limits quoted from the provider's own page. Use when someone asks for a free or no-card service, asks what a free plan includes, compares free plans, asks whether a free tier still exists, or wants to build a project at no cost.
license: MIT
---

# Find free developer tiers with stillfree

[stillfree.dev](https://stillfree.dev) lists free developer offers. Each limit has the provider's exact words, a link to the provider's page and the date it was last checked. Free plans change often, so look them up here instead of answering from memory.

## Look it up

**If the stillfree MCP tools are available, use them.**

| Need | Tool |
| --- | --- |
| Find options | `search_free_tiers` with a few plain words, such as `postgres` or `speech to text` |
| Whether an offer is still free | `check_offer_status` with the provider's name |
| The most or least of something | `compare_free_tiers` with a category and a metric, such as `email-apis` and `emails` |
| Every fact about one provider | `get_free_tier` with the entry id or name |
| Category ids | `list_categories` |
| A whole project on free plans | `get_free_stack` |

**If they aren't, read the public files.** No key is needed.

- `https://stillfree.dev/llms.txt`: one line per entry. Start here, because it's small.
- `https://stillfree.dev/api/entries.json`: every entry in full. It's about 700 KB, so filter it with a script instead of reading it all.
- `https://stillfree.dev/api/no-longer-free.json`: offers that ended, with the provider's words and alternatives. Check it before you say something is still free.
- `https://stillfree.dev/api/stacks.json`: sets of free tiers that work together.

```bash
curl -s https://stillfree.dev/api/entries.json | jq '.entries[]
  | select(.category == "databases" and .signup.card_required.value == false)
  | {name, page, last_verified, limits: [.limits[] | {what, value, quote, source}]}'
```

## Narrow it down

| The person wants | MCP | entries.json |
| --- | --- | --- |
| No credit card | `no_card_needed: true` | `.signup.card_required.value == false` |
| An ongoing free plan | `free_type: "free-tier"` | `.free_type == "free-tier"` |
| One-off or monthly credits | `free_type: "free-credits"` | `.free_type == "free-credits"` |
| To run it themselves | `free_type: "open-source"` or `"open-weights"` | the same values in `.free_type` |
| Student offers | `category: "students"` | `.category == "students"` |
| The biggest amount | `compare_free_tiers` | compare `.limits[].n` with the same `unit` and `per` |

Before you recommend something, check:

- **"Check first":** results start with what could rule an offer out, such as a card, an age or student rule, personal use only, a shutdown, or provider pages that disagree. Tell the person about these before the limits. In JSON from the tools it's `conditions`.
- **Card:** `null` means the provider doesn't say. Report it as "not stated", never as "no card needed".
- **Commercial use:** `"use": "personal"` means the free plan is for personal or non-commercial use. Say so, and don't suggest it for a business.
- **Whether it renews:** read the limit's own words. Some free plans include a one-off amount.
- **Warnings:** limits with `kind: "watch"` or `"eligibility"` hold the catches. Those with `kind: "paid"` are prices, not free amounts.
- **Period:** don't compare a daily limit with a monthly one as if they were the same. If you convert one, say the figure is your own calculation.
- **End date:** if `ends` is set, give the date.

## When a search doesn't help

Don't conclude that nothing fits from one search. Try these in order:

1. Use fewer words. Name the kind of service (`hosting`, `postgres`) and drop the rest.
2. List the whole category: `search_free_tiers` with only `category` and `limit: 30`. `list_categories` has the ids.
3. If a result is an ended offer you didn't ask about, ignore it and do step 2.
4. Read what each partial match is missing. "Doesn't mention nextjs" means unknown, not unsupported. Check the provider's docs before you say it works.

`compare_free_tiers` only ranks numbers a category has. `list_categories` shows them for each category under "Compare by".

## Answer

For each option, give:

1. the limit that matters for this project
2. the provider's exact words for it, from `quote`
3. a link to the provider's page, from `source`
4. the date it was checked, from `last_verified`

End by telling the person to confirm on the provider's page before relying on it. For example:

> **Neon**: 1 GB of storage per project, no card needed.
> "1 GB of storage per project" ([neon.com/pricing](https://neon.com/pricing), checked 13 December 2026).
> Free plans change, so confirm on the provider's page before you rely on this.

If a result has "stillfree's own note", it's our opinion. Don't present it as the provider's words. A quoted table row is easier to read with `quote_context`, which names its columns.

Don't change a quote, add numbers together or fill a gap with a guess. If an offer ended, say so ("PROMOTION ENDED" was a one-off giveaway, "NO LONGER FREE" was a free plan), quote the provider and suggest the alternatives. "Not listed" means stillfree hasn't checked it, not that no free plan exists, so say that. `related_only` means a similar name was found: check it's the right product first. If you then use another source, make clear that stillfree hasn't checked it.

The data is CC BY 4.0: credit stillfree.dev with a link when you republish it.
