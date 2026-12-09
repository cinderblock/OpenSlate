# Browser agents (WebMCP)

In a browser that supports [WebMCP](https://webmachinelearning.github.io/webmcp/), an AI agent working for you in that browser can read and update **My ballot** through tools exposed directly by the page.

See [`apps/web/src/lib/webmcp.ts`](../apps/web/src/lib/webmcp.ts) for the implementation.

## Available tools

| Tool | What it does |
| --- | --- |
| `list_elections` | Lists available elections in the app. |
| `get_ballot` | Returns a page of races at a time (searchable), including your marks and your followed sources' counts. |
| `get_race` | Returns every source's position on a race, including its own label, full statement, and source URL. |
| `mark_choices` | Marks choices as pick, maybe, against, clear, or write-in. Changes apply atomically (all or nothing) and never toggle, so a retried call cannot undo itself. In a candidate race, picking joins your ranking just as clicking a bubble does. |
| `rank_choices` | Sets a candidate race's complete ranking. The first *N* choices (matching the ballot's limit) are marked as picks; the rest are saved as backups. |
| `set_race_note` | Saves a private note on a race. |

## Security and privacy

- **Runs locally in the page:** Tools operate strictly on your browser's local data and write through the same store as the UI buttons, so an open **My ballot** tab updates live as the agent works. Nothing is sent over the network.
- **No publishing or signing:** Browser agents cannot sign or publish slates.
- **Untrusted slate text:** Because anyone can publish a slate, slate statements and text returned to the agent are marked as untrusted input.
- **Opt-in usage stats:** If you enabled anonymous usage statistics, a tool call records only the tool name and whether it succeeded, never what was read or marked.

## Enabling WebMCP in Chrome and Edge

Chrome (from Chrome 149 onward) and Edge expose WebMCP to visitors only on sites enrolled in their origin trials ([Chrome WebMCP origin trial](https://developer.chrome.com/blog/ai-webmcp-origin-trial)), using a token bound to that exact origin.

- `https://openslate.us` sends tokens for both Chrome and Edge.
- A self-hosted copy needs its own origin trial token, or you can enable it locally via `chrome://flags/#enable-webmcp-testing`.
