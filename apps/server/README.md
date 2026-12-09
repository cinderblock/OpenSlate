# @openslate/server

A minimal, **stateless** backend built with [Hono](https://hono.dev) (runs on Bun, Node, or Cloudflare Workers). It stores **no user data**.

Because OpenSlate is decentralized-first, running this server is completely optional: the web and desktop apps work without it. The server exists only to cache public election data and relay requests that browsers cannot safely make directly.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check (`storesUserData: false`), plus `civic` and `forecasts` booleans indicating which optional relays are enabled. |
| `POST` | `/api/verify` | Verifies `{ token }` for thin clients. Nothing is stored or logged. |
| `POST` | `/api/geocode/census` | Relays `{ address }` to the US Census geocoder (opt-in in the app; never stored or logged). |
| `GET` | `/api/civic/elections` | Optional: lists Google Civic Information elections. Returns `501` without `GOOGLE_API_KEY`. |
| `POST` | `/api/civic/voterinfo` | Optional: `{ address, electionId? }` → ballot contests via Google Civic Information. Returns `501` without `GOOGLE_API_KEY`. |
| `GET` | `/api/polls/*` | Cached proxy for [VoteHub](https://votehub.com) polls (also mounts `/api/pollsters`, `/api/subjects`, and `/api/poll-types`). |
| `GET` | `/api/results/v2/*` | Cached proxy mirroring [civicAPI](https://civicapi.org)'s `/api/v2/*` paths (30 s TTL mid-count, 15 min once settled). |
| `GET` | `/api/sos-ca/returns/*` | Cached relay for California Secretary of State election returns. |
| `GET` | `/api/county-ca/*` | Cached relay for California county election feeds listed in `@openslate/core`'s `CA_COUNTY_FEEDS`. |
| `GET` | `/api/state/*` | Cached relay for state election-office feeds listed in `@openslate/core`'s `STATE_FEEDS`. |
| `GET` | `/api/forecasts/v2/*` | Opt-in (`KALSHI_FORECASTS=true`): relays [Kalshi](https://kalshi.com) public market data. |
| `GET` | `/.well-known/openslate.json` | Example domain identity attestation document (SPEC §7). |

## Optional Google Civic relay

Set `GOOGLE_API_KEY` (a Google Cloud API key for the Google Civic Information API, which serves Voting Information Project data) to enable the app's **Google (via OpenSlate)** lookups. Addresses arrive in a `POST` body, are forwarded to Google, and are **never stored, cached, or logged**.

The route handlers are shared with the Cloudflare Worker ([`apps/poll-cache/src/civic.ts`](../poll-cache/src/civic.ts)), and the adapter is shared with the browser ([`packages/core/src/civic.ts`](../../packages/core/src/civic.ts)). Because Civic contests lack stable IDs, the adapter synthesizes deterministic `Subject.id` values (`vip:<election>:<district>:<office-slug>`) so endorsements from different people align on the same race.

Because these routes use your API key, they do not inherit open CORS: only same-origin pages, `localhost`, and origins listed in `CIVIC_ALLOWED_ORIGINS` can call them from a browser.

Notes:

- Without a server key, users can still use Google directly from the browser with their own key (**Settings → Your Google API key**), and the rest of the app needs no server at all.
- This relay is not the client-side Voting Information Tool widget, which is a separate integration option.

## Optional Kalshi forecasts

Kalshi forecasts are off by default. Set `KALSHI_FORECASTS=true` to relay Kalshi's public market data at `/api/forecasts/v2/*` and advertise `forecasts: true` in `/api/health`. Errors are never cached, and if Kalshi refuses a request, the server serves its last good answer marked stale. Review [Kalshi's terms](https://kalshi.com/legal) before enabling this for anyone other than yourself.

## Run

```sh
cp .env.example .env   # optional: set GOOGLE_API_KEY or KALSHI_FORECASTS=true
bun run dev            # http://localhost:8787 (hot reload)
```

## Self-hosting the web app

Build the web app from the repository root (`bun run build` → `apps/web/dist`) and serve it from any static host, or add Hono's `serveStatic` middleware here to serve both from one process.
