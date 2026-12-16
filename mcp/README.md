# stillfree-mcp

An MCP (Model Context Protocol) server for [stillfree.dev](https://stillfree.dev), a directory of free developer tiers (LLM APIs, GPUs, hosting, databases, email and more). Every limit it returns comes with the provider's own quote, a source link and a last-checked date.

Zero dependencies. Needs Node 22 or newer.

## Tools

| Tool | What it does |
| --- | --- |
| `search_free_tiers` | Find entries by provider name or a few plain words. Exact names come first, then the kind of service you asked for. Each hit starts with what could rule it out and shows the limits that fit the question. Partial matches say what they don't mention. Offers that ended appear only when you search for their name. If nothing fits, it says "not listed" instead of guessing. Optional filters: `category`, `free_type`, `no_card_needed`, `limit` (default 10, max 30). |
| `check_offer_status` | Is a provider's free offer still there? Answers `active`, `ended`, `related_only` or `not_listed`, with the provider's words. If a name covers both active and ended offers, the answer is `mixed`. |
| `compare_free_tiers` | Rank one category by a number, for example emails a month or tokens a day. Needs `category` and `metric`. Optional: `period`, `sort`, `no_card_needed`, `renewal` (`recurring` or `one-off`), `limit`. |
| `get_free_tier` | Everything about one entry, by id or name (`groq`, `Google Gemini API`): limits with quotes and sources, card, phone and region facts, quickstart, snippet, last checked. |
| `list_categories` | Categories with entry counts, and the metrics `compare_free_tiers` can rank in each. |
| `get_free_stack` | Without `id`, lists curated free stacks. With `id` (for example `ai-chat-app`), shows each part with its most useful limit and quote. |

**Periods are never mixed.** `compare_free_tiers` ranks only limits the provider states for the same period. A daily limit isn't ranked against monthly ones. It's listed separately, and a monthly figure worked out from it is marked "computed".

**Structured data.** Each result also has `structuredContent` with the same facts as fields. A limit has `what`, `value`, `amount`, `unit`, `period`, `quote` and `source`. An entry has `status`, `card_required` and `last_verified`, and name or word matches have `match` (`exact`, `strong`, `close`, `words`, `related` or `partial`). `conditions` lists what could rule an offer out. `stillfree_note` is our own remark, never a provider quote. `null` means the provider doesn't say.

Every result ends with: "Source: stillfree.dev (CC BY 4.0). Limits change; confirm on the provider's page before relying on them."

## Setup

### Claude Code

Once published to npm:

```sh
claude mcp add stillfree -- npx -y stillfree-mcp
```

From a clone of the repo:

```sh
claude mcp add stillfree -- node /path/to/mcp/server.mjs
```

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "stillfree": { "command": "npx", "args": ["-y", "stillfree-mcp"] }
  }
}
```

### Cursor

Add to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "stillfree": { "command": "npx", "args": ["-y", "stillfree-mcp"] }
  }
}
```

To run from a clone instead, use `"command": "node", "args": ["/path/to/mcp/server.mjs"]`.

## Agent skill

[`skills/stillfree/SKILL.md`](https://github.com/Amitanand983/stillfree/blob/main/skills/stillfree/SKILL.md) teaches an agent when to look up free tiers and how to cite them. It works with this server, or without it through the public JSON files.

## Configuration

- `STILLFREE_BASE_URL`: override the data source (default `https://stillfree.dev`). Accepts `http(s)://` or `file://` URLs; the server reads `entries.json`, `stacks.json` and `no-longer-free.json` from `<base>/api/`. Useful for testing against a local build.

Data is fetched on first use and cached in memory for one hour.

## Data licence

The data is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit stillfree.dev with a link. The server code is MIT.

## Privacy

The server is read-only. It sends no user data: the only network traffic is an HTTP GET of the three public JSON files (with a `stillfree-mcp/<version>` User-Agent). Nothing is written to disk and nothing is logged except start-up and errors on stderr.

## Test

```sh
node test.mjs   # builds ../dist first if missing; run `npm run build` in the repo root after changing data
```
