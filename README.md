# stillfree.dev

**Is it still free?** A community directory of free developer resources (LLM APIs, GPUs, voice, search and scraping, hosting, databases, vector databases, email, AI image and video, CI/CD, monitoring, public APIs, startup credits, programs for open-source maintainers, open-source alternatives and templates) where every limit is quoted from the provider's own page, with the date it was checked.

Live at **[stillfree.dev](https://stillfree.dev)** · Updates on X: [@stillfreedev](https://x.com/stillfreedev) · Built in public by [@meowsbyamit](https://x.com/meowsbyamit)

## Why this exists

Lists of "free tools" go stale fast: free tiers shrink, credits end, models get retired. stillfree shows its working instead. Each entry links to the official page, quotes the exact line that states each limit, and records when it was checked. A script re-checks that every quote is still on its page.

## Add or fix an entry

Anyone can help, and the directory gets better with every contributor.

- **Know a free resource we're missing?** [Suggest it](https://github.com/Amitanand983/stillfree/issues/new?template=suggest-provider.yml) or open a pull request.
- **Spotted something outdated?** [Report it](https://github.com/Amitanand983/stillfree/issues/new?template=report-change.yml).
- **Want to add it yourself?** Read [CONTRIBUTING.md](CONTRIBUTING.md). In short:

```bash
npm install
npm run new-entry -- hosting my-provider   # creates data/hosting/my-provider.json
# fill it in: official source URL + exact quotes for every limit
npm run validate                            # schema and rules
npm run check-quotes -- data/hosting/my-provider.json   # quotes are on the page
```

The rule that matters: **no quote from the provider's own page, no claim.** If a page doesn't say something (for example whether a card is needed), leave it `null` and it shows as "not stated".

## Looking for a co-maintainer

stillfree has one maintainer with limited time. If you'd like to help review entries, answer issues and shape what comes next, contribute a pull request or two and message [@meowsbyamit](https://x.com/meowsbyamit). Open work is labelled [good first issue](https://github.com/Amitanand983/stillfree/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) and [help wanted](https://github.com/Amitanand983/stillfree/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).

## Contributors

Everyone who adds an entry is credited here and on the entry's own page.

<!-- contributors:start (npm run contributors) -->
<table>
<tr><td align="center"><a href="https://github.com/Amitanand983"><img src="https://github.com/Amitanand983.png?size=64" width="64" height="64" alt=""><br><sub><b>Amitanand983</b></sub></a><br><sub>maintainer</sub></td></tr>
</table>
<!-- contributors:end -->

## Develop

Requires Node 22.23 or later (CI uses Node 24).

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # validates data, then builds the static site into dist/
```

## How it's built

- [Astro](https://astro.build) static site with Tailwind CSS, hosted on Cloudflare Pages (every push to `main` deploys).
- Data: one JSON file per entry in `data/<category>/<id>.json`, checked against [`schema/entry.schema.json`](schema/entry.schema.json).
- `scripts/validate.ts` runs before every build; `scripts/check-quotes.ts` fetches each source page and confirms each quote is on it. Both run in CI on pull requests.
- Logos: [simple-icons](https://simpleicons.org) (CC0) where available, otherwise the provider's own site icon stored in `public/logos/`. Logos are trademarks of their owners and are used only to identify each provider.
- Share images for links and X are generated at build time (`src/lib/og.ts`).

```
data/<category>/  one JSON file per entry
schema/           JSON schema every entry must pass
scripts/          validate, check-quotes, new-entry, build-logos
src/              Astro pages, components, styles
public/logos/     provider logos
docs/             design notes and decisions
```

## Docs

- [AGENTS.md](AGENTS.md): working rules for coding agents (`CLAUDE.md` only points to it)
- [docs/architecture.md](docs/architecture.md): data model, checks, hosting
- [docs/frontend.md](docs/frontend.md): design decisions
- [docs/decisions.md](docs/decisions.md): the product rules and why they exist
- [data/changes/README.md](data/changes/README.md): how free tiers that ended or shrank are recorded

## Licence

- Code: [MIT](LICENSE)
- Data in `data/`: [CC BY 4.0](data/LICENSE.md). Use it anywhere, with a link back to stillfree.dev.
- Quotes are short excerpts from each provider's page, shown with a link to the source.

Not affiliated with any provider listed. Nothing here is an endorsement; always check the provider's page before you rely on a limit.

## Use it from a coding agent
The `mcp/` folder holds a zero-dependency MCP server (`search_free_tiers`, `check_offer_status`, `compare_free_tiers`, `get_free_tier`, `list_categories`, `get_free_stack`) that reads the open data at stillfree.dev/api. See [mcp/README.md](mcp/README.md). AI assistants can also read [stillfree.dev/llms.txt](https://stillfree.dev/llms.txt).

[`skills/stillfree/`](skills/stillfree/SKILL.md) is an [Agent Skill](https://agentskills.io) that teaches a coding agent to look up free tiers here and cite the provider's words. For Claude Code, copy the folder into `~/.claude/skills/`.
